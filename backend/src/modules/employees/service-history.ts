// The post an employee held over time. Each row is their full position from
// its date onwards. Everything here runs inside the caller's transaction, with
// the employee row already locked by an update or by the repository.
import { campusDay } from '../../common/campus-time.js';
import { HttpError } from '../../common/http-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { EmployeeRecord } from './employee.repository.js';
import type { PastPostInput } from './employee.schema.js';

type Tx = Prisma.TransactionClient;

export const serviceEventSelect = {
  id: true,
  kind: true,
  effectiveDate: true,
  employmentType: true,
  orderRef: true,
  department: { select: { id: true, code: true, name: true } },
  designation: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeServiceEventSelect;

export type ServiceEventRecord = Prisma.EmployeeServiceEventGetPayload<{
  select: typeof serviceEventSelect;
}>;

type Position = Pick<
  Prisma.EmployeeServiceEventUncheckedCreateInput,
  'departmentId' | 'designationId' | 'employmentType'
>;

/** How HR described a change of post. */
export interface PostingDetails {
  effectiveDate?: Date;
  orderRef?: string | null;
  /** Fixes the latest row instead of adding one. */
  correction?: boolean;
}

const DAY_MS = 86_400_000;
const later = (a: Date, b: Date) => (a > b ? a : b);
const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
/** A date for a sentence, e.g. 1 Aug 2026. */
export const show = (date: Date) => dateFormat.format(date);

const invalid = (message: string) =>
  new HttpError(400, 'VALIDATION_ERROR', message);
const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);

const positionOf = (employee: EmployeeRecord): Position => ({
  departmentId: employee.department.id,
  designationId: employee.designation.id,
  employmentType: employee.employmentType,
});

const samePosition = (a: EmployeeRecord, b: EmployeeRecord) =>
  a.department.id === b.department.id &&
  a.designation.id === b.designation.id &&
  a.employmentType === b.employmentType;

/** The first row of a new employee, for a nested create. */
export const joinedEvent = (
  { departmentId, designationId, employmentType }: Position,
  joiningDate: Date | string,
  recordedById: string | null,
) => ({
  create: {
    kind: 'JOINED' as const,
    effectiveDate: joiningDate,
    departmentId,
    designationId,
    employmentType,
    recordedById,
  },
});

export function listServiceEvents(tx: Tx, employeeId: string) {
  return tx.employeeServiceEvent.findMany({
    where: { employeeId },
    select: serviceEventSelect,
    // PostgreSQL sorts same-day rows by the order of the enum.
    orderBy: [{ effectiveDate: 'asc' }, { kind: 'asc' }],
  });
}

/** The rows, after adding the current post if the employee has none yet. */
async function ensureHistory(tx: Tx, employee: EmployeeRecord, on: Date) {
  const events = await listServiceEvents(tx, employee.id);
  if (events.length > 0) return events;
  await tx.employeeServiceEvent.create({
    data: {
      employeeId: employee.id,
      kind: 'OPENING',
      effectiveDate: later(on, employee.joiningDate),
      ...positionOf(employee),
    },
  });
  return listServiceEvents(tx, employee.id);
}

async function moveJoiningDate(
  tx: Tx,
  events: ServiceEventRecord[],
  from: Date,
  to: Date,
) {
  const first = events.find(
    (event) =>
      ['JOINED', 'OPENING'].includes(event.kind) &&
      sameDay(event.effectiveDate, from),
  );
  const passed = events.find(
    (event) =>
      event !== first &&
      (event.effectiveDate < to ||
        // An earlier post sorts before the first row on the same day.
        (first && event.kind === 'PAST' && sameDay(event.effectiveDate, to))),
  );
  if (passed) {
    throw conflict(
      `The joining date can’t be after the service history entry of ${show(passed.effectiveDate)}.`,
    );
  }
  if (first) {
    await tx.employeeServiceEvent.update({
      where: { id: first.id },
      data: { effectiveDate: to },
    });
  }
}

async function addPosting(
  tx: Tx,
  employee: EmployeeRecord,
  events: ServiceEventRecord[],
  { effectiveDate, orderRef }: PostingDetails,
  recordedById: string | null,
) {
  const today = campusDay();
  const date = effectiveDate ?? today;
  const latest = events.at(-1)!;
  if (latest.effectiveDate > today) {
    throw invalid(
      `Their current post starts on ${show(latest.effectiveDate)}. Save this as a correction instead.`,
    );
  }
  if (date > today) {
    throw invalid('A new posting can’t start in the future.');
  }
  if (date < latest.effectiveDate) {
    if (latest.kind !== 'OPENING') {
      throw invalid(
        `The new posting can’t start before the latest entry, ${show(latest.effectiveDate)}.`,
      );
    }
    // The opening row only marks when records began, so it can move back.
    const floor = later(
      employee.joiningDate,
      events.at(-2)?.effectiveDate ?? employee.joiningDate,
    );
    if (date <= floor) {
      throw invalid(`The new posting must start after ${show(floor)}.`);
    }
    await tx.employeeServiceEvent.update({
      where: { id: latest.id },
      data: { effectiveDate: new Date(date.getTime() - DAY_MS) },
    });
  }
  const data = { ...positionOf(employee), orderRef, recordedById };
  const key = {
    employeeId: employee.id,
    effectiveDate: date,
    kind: 'CHANGED' as const,
  };
  await tx.employeeServiceEvent.upsert({
    where: { employeeId_effectiveDate_kind: key },
    create: { ...key, ...data },
    update: data,
  });
}

async function correctLatest(
  tx: Tx,
  employee: EmployeeRecord,
  events: ServiceEventRecord[],
  { effectiveDate, orderRef }: PostingDetails,
  recordedById: string | null,
) {
  const latest = events.at(-1)!;
  if (effectiveDate && !sameDay(effectiveDate, latest.effectiveDate)) {
    if (latest.kind !== 'CHANGED') {
      throw invalid(
        'Only the date of a later posting can be corrected here. To fix the first day, change the joining date.',
      );
    }
    const previous = events.at(-2);
    if (effectiveDate > campusDay()) {
      throw invalid('A posting can’t start in the future.');
    }
    if (
      previous &&
      (effectiveDate < previous.effectiveDate ||
        (sameDay(effectiveDate, previous.effectiveDate) &&
          ['PAST', 'CHANGED'].includes(previous.kind)))
    ) {
      throw invalid(
        `The posting must start after the entry before it, ${show(previous.effectiveDate)}.`,
      );
    }
  }
  await tx.employeeServiceEvent.update({
    where: { id: latest.id },
    data: { ...positionOf(employee), effectiveDate, orderRef, recordedById },
  });
}

/**
 * Brings history in line with an edited employee. Returns the rows before and
 * after for the audit log, or null if nothing about the post changed.
 */
export async function recordEmployeeChange(
  tx: Tx,
  before: EmployeeRecord,
  updated: EmployeeRecord,
  details: PostingDetails,
  recordedById: string | null,
) {
  const hasNewPost = !samePosition(before, updated);
  const hasNewJoiningDate = !sameDay(before.joiningDate, updated.joiningDate);
  const { correction } = details;
  if (
    !hasNewPost &&
    !correction &&
    (details.effectiveDate || details.orderRef)
  ) {
    throw invalid(
      'A start date or order number needs a new department, designation or employment type.',
    );
  }
  if (!hasNewPost && !hasNewJoiningDate && !correction) return null;

  const original = await listServiceEvents(tx, before.id);
  let events =
    hasNewPost || correction
      ? await ensureHistory(tx, before, campusDay())
      : original;
  if (hasNewJoiningDate) {
    await moveJoiningDate(tx, events, before.joiningDate, updated.joiningDate);
    events = await listServiceEvents(tx, before.id);
  }
  if (correction) {
    await correctLatest(tx, updated, events, details, recordedById);
  } else if (hasNewPost) {
    await addPosting(tx, updated, events, details, recordedById);
  }
  return {
    before: original,
    after: await listServiceEvents(tx, before.id),
  };
}

/**
 * The first day the employee can have left, given their other entries. The
 * opening row only marks when records began, so it doesn't count.
 */
function earliestLeaving(
  employee: EmployeeRecord,
  posts: ServiceEventRecord[],
) {
  const last = posts.at(posts.at(-1)?.kind === 'OPENING' ? -2 : -1);
  return later(
    employee.joiningDate,
    last?.effectiveDate ?? employee.joiningDate,
  );
}

/**
 * Keeps the opening row on or before the leaving date. If the old leaving date
 * had pulled it back, it follows a later one, up to the day records began.
 */
async function moveOpening(
  tx: Tx,
  employee: EmployeeRecord,
  opening: ServiceEventRecord,
  left: ServiceEventRecord | undefined,
  leftOn: Date,
) {
  const isPulledBack =
    left !== undefined && sameDay(opening.effectiveDate, left.effectiveDate);
  if (!isPulledBack && leftOn >= opening.effectiveDate) return;
  const { createdAt } = await tx.employeeServiceEvent.findUniqueOrThrow({
    where: { id: opening.id },
    select: { createdAt: true },
  });
  const began = later(campusDay(createdAt), employee.joiningDate);
  await tx.employeeServiceEvent.update({
    where: { id: opening.id },
    data: { effectiveDate: leftOn < began ? leftOn : began },
  });
}

/** Adds or corrects the leaving row and returns its date. */
export async function recordLeaving(
  tx: Tx,
  employee: EmployeeRecord,
  leftOn: Date,
  recordedById: string | null,
  orderRef?: string | null,
) {
  const events = await ensureHistory(tx, employee, leftOn);
  const left = events.find((event) => event.kind === 'LEFT');
  const posts = events.filter((event) => event !== left);
  const effectiveDate = later(leftOn, earliestLeaving(employee, posts));
  const latest = posts.at(-1);
  if (latest?.kind === 'OPENING') {
    await moveOpening(tx, employee, latest, left, effectiveDate);
  }
  const data = { effectiveDate, orderRef, recordedById };
  if (left) {
    await tx.employeeServiceEvent.update({ where: { id: left.id }, data });
  } else {
    await tx.employeeServiceEvent.create({
      data: {
        ...data,
        employeeId: employee.id,
        kind: 'LEFT',
        ...positionOf(employee),
      },
    });
  }
  return effectiveDate;
}

/** Whether the leaving date came from an exit, whose letters state it. */
export async function leftByExit(tx: Tx, employeeId: string) {
  const exit = await tx.exitRequest.findFirst({
    where: { employeeId, status: 'COMPLETED' },
    select: { id: true },
  });
  return exit !== null;
}

/**
 * HR adds the leaving date of someone archived before history was kept, or
 * corrects one. Returns the rows before a correction, for the audit log.
 */
export async function saveLeavingDate(
  tx: Tx,
  employee: EmployeeRecord,
  leftOn: Date,
  orderRef: string | null | undefined,
  recordedById: string | null,
) {
  if (employee.status !== 'ARCHIVED') {
    throw conflict('Archive this employee to record that they left.');
  }
  const events = await listServiceEvents(tx, employee.id);
  if (await leftByExit(tx, employee.id)) {
    throw conflict(
      'This date comes from their completed exit and is in their letters, so it can’t be changed.',
    );
  }
  const posts = events.filter((event) => event.kind !== 'LEFT');
  const earliest = earliestLeaving(employee, posts);
  if (leftOn < earliest) {
    throw invalid(`The leaving date can’t be before ${show(earliest)}.`);
  }
  if (leftOn > later(campusDay(), earliest)) {
    throw invalid('The leaving date can’t be in the future.');
  }
  await recordLeaving(tx, employee, leftOn, recordedById, orderRef);
  return posts.length < events.length ? events : undefined;
}

/** A post held before the latest one, such as an order found late. */
export async function addPastPost(
  tx: Tx,
  employee: EmployeeRecord,
  { effectiveDate, ...post }: PastPostInput,
  recordedById: string | null,
) {
  if (
    employee.status === 'ARCHIVED' &&
    (await listServiceEvents(tx, employee.id)).length === 0
  ) {
    throw conflict('Add their leaving date first.');
  }
  const events = await ensureHistory(tx, employee, campusDay());
  const latest = events.at(-1)!.effectiveDate;
  const date = new Date(`${effectiveDate}T00:00:00Z`);
  if (date < employee.joiningDate || date >= latest) {
    throw invalid(
      `An earlier post must start on or after the joining date, ${show(employee.joiningDate)}, and before the latest entry, ${show(latest)}.`,
    );
  }
  if (events.some((event) => sameDay(event.effectiveDate, date))) {
    throw conflict(`There is already an entry for ${show(date)}.`);
  }
  await tx.employeeServiceEvent.create({
    data: {
      ...post,
      employeeId: employee.id,
      effectiveDate: date,
      recordedById,
    },
  });
}

/** Removes an earlier post and returns it. */
export async function removePastPost(
  tx: Tx,
  employee: EmployeeRecord,
  eventId: number,
) {
  const event = (await listServiceEvents(tx, employee.id)).find(
    ({ id }) => id === eventId,
  );
  if (!event) {
    throw new HttpError(404, 'NOT_FOUND', 'Service history entry not found.');
  }
  if (event.kind !== 'PAST') {
    throw conflict('Only an earlier post added by hand can be removed.');
  }
  await tx.employeeServiceEvent.delete({ where: { id: eventId } });
  return event;
}

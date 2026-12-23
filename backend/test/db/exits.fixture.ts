// Shared by the exit DB test files. Each uses its own prefix, so its staff are its own.
import assert from 'node:assert/strict';
import { campusDay } from '../../src/common/campus-time.js';
import { EXIT_SECTIONS } from '../../src/modules/exits/exits.schema.js';
import { startTestApp } from './helpers.js';

const DAY_MS = 86_400_000;
export const fromToday = (days: number) =>
  new Date(campusDay().getTime() + days * DAY_MS).toISOString().slice(0, 10);
export const REASON = 'Zebra quartz reason';
export const NOTE = 'Walrus velvet note';

export type Person = { id: string; token: string };
export type Result = {
  status: number;
  data?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  error?: { code: string; message: string };
};

export async function startExits(prefix: string) {
  const t = await startTestApp();
  let counter = 0;
  const staff = { employeeCode: { startsWith: `${prefix}-` } };

  const add = (
    role: Parameters<typeof t.person>[0]['role'],
    department = 'CSE',
  ) => {
    counter += 1;
    const number = String(counter).padStart(3, '0');
    return t.person({
      key: `${prefix.toLowerCase()}${number}`,
      role,
      code: `${prefix}-${number}`,
      department,
    });
  };
  const superAdmin = await add('Super Admin', 'ADMIN');
  const hr = await add('HR Admin', 'ADMIN');
  const hr2 = await add('HR Admin', 'ADMIN');
  const principal = await add('Principal', 'ADMIN');
  const hod = await add('HOD');
  const otherHod = await add('HOD', 'ME');

  const call = (
    person: Person,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<Result> => t.request(method, `/exits${path}`, person.token, body);
  const expect = async (result: Promise<Result>, status: number) => {
    const answer = await result;
    assert.equal(answer.status, status, JSON.stringify(answer.error));
    return answer;
  };
  const resign = (person: Person, lastWorkingDay = fromToday(30)) =>
    call(person, 'POST', '', { lastWorkingDay, reason: REASON });
  const record = (person: Person, employeeId: string, changes = {}) =>
    call(person, 'POST', '/record', {
      employeeId,
      type: 'RETIREMENT',
      reason: REASON,
      noticeDate: fromToday(-40),
      lastWorkingDay: fromToday(-1),
      ...changes,
    });
  const view = async (person: Person, id: string) =>
    (await expect(call(person, 'GET', `/${id}`), 200)).data;
  const decide = async (
    person: Person,
    id: string,
    decision = 'APPROVED',
    note: string | undefined = NOTE,
  ) =>
    call(person, 'POST', `/${id}/decision`, {
      decision,
      note,
      updatedAt: (await stored(id)).updatedAt.toISOString(),
    });
  const stored = (id: string) =>
    t.prisma.exitRequest.findUniqueOrThrow({ where: { id } });
  const edit = async (person: Person, id: string, changes: object) =>
    call(person, 'PATCH', `/${id}`, {
      updatedAt: (await stored(id)).updatedAt.toISOString(),
      ...changes,
    });
  const tick = (person: Person, id: string, section: string, changes = {}) =>
    call(person, 'PUT', `/${id}/clearances/${section}`, {
      cleared: true,
      clearedByName: 'R. Kulkarni',
      ...changes,
    });
  const tickAll = async (id: string, sections = EXIT_SECTIONS.slice()) => {
    for (const section of sections) await expect(tick(hr, id, section), 204);
  };
  const approver = async (id: string) => (await stored(id)).approver;
  const audits = async (id: string) =>
    t.prisma.auditLog.findMany({
      where: { resource: 'exit_request', resourceId: id },
      orderBy: { createdAt: 'asc' },
    });
  const inbox = async (person: Person) =>
    t.prisma.notification.findMany({
      where: { user: { employeeId: person.id }, kind: 'exit' },
      orderBy: { createdAt: 'asc' },
    });
  /** An approved retirement whose last day has passed. */
  const approved = async (person: Person, changes = {}) => {
    const { id } = (await expect(record(hr, person.id, changes), 201)).data;
    const by = (await approver(id)) === 'SUPER_ADMIN' ? superAdmin : principal;
    await expect(decide(by, id), 204);
    return id as string;
  };

  const clearInbox = () =>
    t.prisma.notification.deleteMany({ where: { user: { employee: staff } } });
  const stop = async () => {
    await t.prisma.notification.deleteMany({
      where: { user: { employee: staff } },
    });
    await t.prisma.exitRequest.deleteMany({ where: { employee: staff } });
    await t.prisma.examSession.deleteMany({
      where: { name: { startsWith: 'EXT ' } },
    });
    await t.prisma.timetableEntry.deleteMany({ where: { faculty: staff } });
    await t.prisma.subject.deleteMany({ where: { code: 'EXT101' } });
    await t.prisma.room.deleteMany({ where: { name: 'EXT-ROOM' } });
    await t.prisma.workAssignment.deleteMany({ where: { assignedTo: staff } });
    await t.prisma.user.deleteMany({ where: { employee: staff } });
    await t.prisma.employee.deleteMany({ where: staff });
    await t.stop();
  };
  return {
    t,
    superAdmin,
    hr,
    hr2,
    principal,
    hod,
    otherHod,
    add,
    call,
    expect,
    resign,
    record,
    view,
    decide,
    stored,
    edit,
    tick,
    tickAll,
    approver,
    audits,
    inbox,
    approved,
    clearInbox,
    stop,
  };
}

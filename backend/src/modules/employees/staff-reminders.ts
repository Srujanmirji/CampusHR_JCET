import { campusDay } from '../../common/campus-time.js';
import type {
  Prisma,
  PrismaClient,
  StaffReminderKind,
} from '../../generated/prisma/client.js';
import { readNotificationPrefs } from '../settings/settings.routes.js';
import { show } from './service-history.js';

const DAY_MS = 86_400_000;

/** How many days before each date HR is told. */
const UPCOMING = [
  {
    kind: 'PROBATION_END',
    field: 'probationEndDate',
    days: 30,
    title: 'Probation ends soon',
    label: 'probation ends',
  },
  {
    kind: 'CONTRACT_END',
    field: 'contractEndDate',
    days: 60,
    title: 'Contract ends soon',
    label: 'contract ends',
  },
  {
    kind: 'RETIREMENT',
    field: 'retirementDate',
    days: 180,
    title: 'Retirement is coming up',
    label: 'retires',
  },
] as const;

const personSelect = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  probationEndDate: true,
  contractEndDate: true,
  retirementDate: true,
  staffReminders: { select: { kind: true, dueDate: true } },
} satisfies Prisma.EmployeeSelect;
type Person = Prisma.EmployeeGetPayload<{ select: typeof personSelect }>;

interface Reminder {
  person: Person;
  kind: StaffReminderKind;
  dueDate: Date;
  title: string;
  body: string;
  link: string;
}

const describe = (person: Person) =>
  `${person.firstName} ${person.lastName} (${person.employeeCode})`;

async function findDue(prisma: PrismaClient, today: Date) {
  const due: Reminder[] = [];
  for (const { kind, field, days, title, label } of UPCOMING) {
    const people = await prisma.employee.findMany({
      where: {
        status: 'ACTIVE',
        [field]: {
          gte: today,
          lte: new Date(today.getTime() + days * DAY_MS),
        },
      },
      select: personSelect,
    });
    for (const person of people) {
      const dueDate = person[field]!;
      due.push({
        person,
        kind,
        dueDate,
        title,
        body: `${describe(person)}: ${label} on ${show(dueDate)}.`,
        link: `/employees?employee=${person.id}`,
      });
    }
  }
  const exits = await prisma.exitRequest.findMany({
    where: {
      status: 'APPROVED',
      lastWorkingDay: { lt: today },
      employee: { status: 'ACTIVE' },
    },
    select: {
      id: true,
      lastWorkingDay: true,
      employee: { select: personSelect },
    },
  });
  for (const { id, lastWorkingDay, employee: person } of exits) {
    due.push({
      person,
      kind: 'EXIT_OVERDUE',
      dueDate: lastWorkingDay,
      title: 'Last working day has passed',
      body: `${describe(person)}: the last working day was ${show(lastWorkingDay)}. Complete the exit and check that their login is off.`,
      link: `/exits?exit=${id}`,
    });
  }
  return due.filter(
    ({ person, kind, dueDate }) =>
      !person.staffReminders.some(
        (sent) =>
          sent.kind === kind && sent.dueDate.getTime() === dueDate.getTime(),
      ),
  );
}

/**
 * Tells every HR Admin in the app about staff dates that are close and exits
 * that are overdue, once for each date. Returns how many reminders were sent.
 *
 * It writes the notices itself: the shared notifier hides failures, and a
 * hidden failure here would mark the reminder as sent for good.
 */
export async function sendStaffReminders(
  prisma: PrismaClient,
  now: Date,
): Promise<number> {
  const hrAdmins = await prisma.user.findMany({
    where: { status: 'ACTIVE', role: { name: 'HR Admin' } },
    select: { id: true },
  });
  if (hrAdmins.length === 0) return 0;
  if (!(await readNotificationPrefs(prisma)).inAppNotifications) return 0;

  let sent = 0;
  for (const reminder of await findDue(prisma, campusDay(now))) {
    const { person, kind, dueDate, title, body, link } = reminder;
    const isNew = await prisma.$transaction(async (tx) => {
      // Two runs at once: the second waits here, then adds no row.
      const { count } = await tx.staffReminder.createMany({
        data: [{ employeeId: person.id, kind, dueDate }],
        skipDuplicates: true,
      });
      if (count === 0) return false;
      await tx.notification.createMany({
        data: hrAdmins.map(({ id }) => ({
          userId: id,
          kind: 'staff.reminder',
          title,
          body,
          link,
        })),
      });
      return true;
    });
    if (isNew) sent += 1;
  }
  return sent;
}

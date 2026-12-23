import { writeAudit, type AuditEntry } from '../../common/audit.js';
import { campusDay } from '../../common/campus-time.js';
import { HttpError } from '../../common/http-error.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import {
  archiveEmployeeTx,
  assertNoOpenExit,
  employeeSelect,
  OPEN_EXIT,
} from '../employees/employee.repository.js';
import type { ExitListQuery, ExitSection } from './exits.schema.js';

type Tx = Prisma.TransactionClient;
type Actor = { actorUserId: string; ip?: string };

const leaverSelect = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  joiningDate: true,
  status: true,
  departmentId: true,
  department: { select: { id: true, code: true, name: true } },
  designation: { select: { name: true } },
  headOf: { select: { name: true } },
  user: {
    select: { id: true, status: true, role: { select: { name: true } } },
  },
} satisfies Prisma.EmployeeSelect;

// No reason or decision note: the list never returns them.
const listSelect = {
  id: true,
  type: true,
  status: true,
  approver: true,
  raisedById: true,
  noticeDate: true,
  noticePeriodMonths: true,
  lastWorkingDay: true,
  decidedAt: true,
  completedAt: true,
  letterRefNo: true,
  createdAt: true,
  updatedAt: true,
  employee: { select: leaverSelect },
  clearances: {
    select: { section: true, clearedAt: true, clearedByName: true, note: true },
  },
} satisfies Prisma.ExitRequestSelect;

const exitSelect = {
  ...listSelect,
  reason: true,
  decisionNote: true,
  decidedBy: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.ExitRequestSelect;

const newLeaverSelect = {
  ...leaverSelect,
  onboardingRecord: { select: { noticePeriodMonths: true } },
} satisfies Prisma.EmployeeSelect;

export type ExitListRecord = Prisma.ExitRequestGetPayload<{
  select: typeof listSelect;
}>;
export type ExitRecord = Prisma.ExitRequestGetPayload<{
  select: typeof exitSelect;
}>;
export type NewLeaver = Prisma.EmployeeGetPayload<{
  select: typeof newLeaverSelect;
}>;

export const exitNotFound = () =>
  new HttpError(404, 'NOT_FOUND', 'Exit not found.');

/**
 * What the audit log keeps. The Principal can read it, so the reason and notes
 * are never in it, only whether they changed.
 */
const auditView = (exit: ExitRecord) => ({
  employeeId: exit.employee.id,
  type: exit.type,
  status: exit.status,
  noticeDate: exit.noticeDate,
  noticePeriodMonths: exit.noticePeriodMonths,
  lastWorkingDay: exit.lastWorkingDay,
  letterRefNo: exit.letterRefNo,
});

const auditExit = (
  tx: Tx,
  id: string,
  entry: Pick<AuditEntry, 'actorUserId' | 'ip' | 'action' | 'before' | 'after'>,
) => writeAudit(tx, { ...entry, resource: 'exit_request', resourceId: id });

// Every write takes this lock first, so writes about one person can't overlap.
const lockEmployee = (tx: Tx, id: string) =>
  tx.$queryRaw`SELECT id FROM employees WHERE id = ${id}::uuid FOR UPDATE`;

/** JCET/EXIT/<year>/<NNN>, after the highest one used this year. */
async function nextLetterRefNo(tx: Tx) {
  const prefix = `JCET/EXIT/${campusDay().getUTCFullYear()}/`;
  const used = await tx.exitRequest.findMany({
    where: { letterRefNo: { startsWith: prefix } },
    select: { letterRefNo: true },
  });
  const highest = Math.max(
    0,
    ...used.map((row) => Number(row.letterRefNo!.slice(prefix.length)) || 0),
  );
  return `${prefix}${String(highest + 1).padStart(3, '0')}`;
}

export function createExitRepository(prisma: PrismaClient) {
  /** Runs `work` on the latest copy of the exit, with its employee locked. */
  function locked<T>(
    id: string,
    work: (tx: Tx, exit: ExitRecord) => Promise<T>,
  ) {
    return prisma.$transaction(async (tx) => {
      const found = await tx.exitRequest.findUnique({
        where: { id },
        select: { employeeId: true },
      });
      if (!found) throw exitNotFound();
      await lockEmployee(tx, found.employeeId);
      const exit = await tx.exitRequest.findUniqueOrThrow({
        where: { id },
        select: exitSelect,
      });
      return work(tx, exit);
    });
  }

  return {
    async list(
      scope: Prisma.EmployeeWhereInput,
      { view, page, pageSize }: ExitListQuery,
    ) {
      const isOpen = view === 'open';
      const where: Prisma.ExitRequestWhereInput = {
        employee: scope,
        status: isOpen ? OPEN_EXIT : { notIn: OPEN_EXIT.in },
      };
      const [rows, total] = await prisma.$transaction([
        prisma.exitRequest.findMany({
          where,
          select: listSelect,
          orderBy: [
            isOpen ? { lastWorkingDay: 'asc' } : { updatedAt: 'desc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.exitRequest.count({ where }),
      ]);
      return { rows, total };
    },

    findOne(id: string, scope: Prisma.EmployeeWhereInput) {
      return prisma.exitRequest.findFirst({
        where: { id, employee: scope },
        select: exitSelect,
      });
    },

    /** What the leaver still holds that someone else must take over. */
    async handover({ employee, lastWorkingDay }: ExitRecord) {
      const [classes, examDuties, work, otherHods] = await Promise.all([
        prisma.timetableEntry.findMany({
          where: { facultyId: employee.id },
          select: {
            id: true,
            day: true,
            startPeriod: true,
            endPeriod: true,
            semester: true,
            section: true,
            batch: true,
            subject: { select: { code: true, name: true } },
          },
          orderBy: [{ day: 'asc' }, { startPeriod: 'asc' }],
        }),
        // Any status: SWAPPED marks the person who took the duty over.
        prisma.examDuty.findMany({
          where: { facultyId: employee.id, date: { gt: lastWorkingDay } },
          select: {
            id: true,
            date: true,
            sessionTime: true,
            session: { select: { name: true } },
          },
          orderBy: [{ date: 'asc' }, { sessionTime: 'asc' }],
        }),
        prisma.workAssignment.findMany({
          where: {
            assignedToId: employee.id,
            status: { notIn: ['COMPLETED', 'CANCELLED'] },
          },
          select: { id: true, title: true, dueDate: true },
          orderBy: { dueDate: 'asc' },
        }),
        // The HOD step of a leave request goes by login role, not HOD post.
        prisma.user.count({
          where: {
            status: 'ACTIVE',
            role: { name: 'HOD' },
            employee: {
              departmentId: employee.departmentId,
              id: { not: employee.id },
            },
          },
        }),
      ]);
      return {
        classes,
        examDuties,
        work,
        hodOf: employee.headOf?.name ?? null,
        isOnlyLeaveApprover:
          employee.user?.role.name === 'HOD' && otherHods === 0,
      };
    },

    /** Adds an exit unless the person already has one open. */
    create(
      employeeId: string,
      actor: Actor,
      build: (
        employee: NewLeaver,
      ) => Omit<
        Prisma.ExitRequestUncheckedCreateInput,
        'employeeId' | 'raisedById'
      >,
    ) {
      return prisma.$transaction(async (tx) => {
        await lockEmployee(tx, employeeId);
        const employee = await tx.employee.findUnique({
          where: { id: employeeId },
          select: newLeaverSelect,
        });
        if (!employee) {
          throw new HttpError(404, 'NOT_FOUND', 'Employee not found.');
        }
        const data = build(employee);
        await assertNoOpenExit(tx, employeeId);
        const exit = await tx.exitRequest.create({
          data: { ...data, employeeId, raisedById: actor.actorUserId },
          select: exitSelect,
        });
        await auditExit(tx, exit.id, {
          ...actor,
          action: 'exit.create',
          after: { ...auditView(exit), reasonChanged: true },
        });
        return exit;
      });
    },

    /** `plan` checks the latest copy and returns the change, or null for none. */
    update(
      id: string,
      actor: Actor,
      action: string,
      plan: (exit: ExitRecord) => Prisma.ExitRequestUncheckedUpdateInput | null,
    ) {
      return locked(id, async (tx, before) => {
        const data = plan(before);
        if (!data) return { before, after: before };
        const after = await tx.exitRequest.update({
          where: { id },
          data,
          select: exitSelect,
        });
        await auditExit(tx, id, {
          ...actor,
          action,
          before: auditView(before),
          after: {
            ...auditView(after),
            noteChanged: after.decisionNote !== before.decisionNote,
          },
        });
        return { before, after };
      });
    },

    setClearance(
      id: string,
      section: ExitSection,
      actor: Actor,
      input: {
        cleared: boolean;
        clearedByName: string | null;
        note?: string | null;
      },
      check: (exit: ExitRecord) => void,
    ) {
      return locked(id, async (tx, exit) => {
        check(exit);
        const before = exit.clearances.find((row) => row.section === section);
        const data = {
          clearedAt: input.cleared ? new Date() : null,
          clearedByName: input.clearedByName,
          recordedById: actor.actorUserId,
          note: input.note,
        };
        const after = await tx.exitClearance.upsert({
          where: { exitId_section: { exitId: id, section } },
          create: { exitId: id, section, ...data },
          update: data,
        });
        await auditExit(tx, id, {
          ...actor,
          action: input.cleared ? 'exit.clear' : 'exit.unclear',
          before: { section, cleared: Boolean(before?.clearedAt) },
          after: {
            employeeId: exit.employee.id,
            section,
            cleared: input.cleared,
            noteChanged: after.note !== (before?.note ?? null),
          },
        });
      });
    },

    /** Archives the person and numbers their letters, all or nothing. */
    async complete(
      id: string,
      actor: Actor,
      check: (exit: ExitRecord) => void,
    ) {
      try {
        return await locked(id, async (tx, before) => {
          check(before);
          const employee = await tx.employee.findUniqueOrThrow({
            where: { id: before.employee.id },
            select: employeeSelect,
          });
          await archiveEmployeeTx(tx, employee, before.lastWorkingDay, {
            ...actor,
            action: 'employee.archive',
          });
          const after = await tx.exitRequest.update({
            where: { id },
            data: {
              status: 'COMPLETED',
              completedAt: new Date(),
              letterRefNo: await nextLetterRefNo(tx),
            },
            select: exitSelect,
          });
          await auditExit(tx, id, {
            ...actor,
            action: 'exit.complete',
            before: auditView(before),
            after: auditView(after),
          });
          return after;
        });
      } catch (error) {
        // Two exits completed at the same moment took the same letter number.
        if ((error as { code?: string }).code === 'P2002') {
          throw new HttpError(
            409,
            'CONFLICT',
            'Another exit was completed at the same moment. Try again.',
          );
        }
        throw error;
      }
    },
  };
}

export type ExitRepository = ReturnType<typeof createExitRepository>;

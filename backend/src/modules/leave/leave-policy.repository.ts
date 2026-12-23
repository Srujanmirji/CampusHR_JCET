import { writeAudit, type AuditEntry } from '../../common/audit.js';
import { HttpError } from '../../common/http-error.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import type { StaffCategoryType } from './leave-policy.schema.js';

export interface LeavePolicySnapshot {
  [key: string]: unknown;
  policyId: string;
  version: number;
  code: string;
  name: string;
  policyYear: string;
  employeeCategory: StaffCategoryType;
  annualEntitlement: number | null;
  entitlementUnit: string;
  carryForwardAllowed: boolean;
  carryForwardLimit: number | null;
  lapseAtYearEnd: boolean;
  halfDayAllowed: boolean;
  minimumNoticeDays: number;
  maximumConsecutiveDays: number | null;
  attachmentRequired: boolean;
  attachmentRequiredAfterDays: number | null;
  attendanceStatus: string;
  affectsTimetable: boolean;
  requiresAcademicCoverage: boolean;
  requiresOperationalCoverage: boolean;
  reservePendingBalance: boolean;
  approvalPolicyKey: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface LeavePolicyRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  policyYear: string;
  employeeCategory: StaffCategoryType;
  appliesToAllCategories: boolean;
  employmentType: string | null;
  departmentId: number | null;
  department?: { id: number; code: string; name: string } | null;
  leaveTypeId: number | null;
  leaveType?: { id: number; code: string; name: string } | null;
  annualEntitlement: number | null;
  entitlementUnit: string;
  carryForwardAllowed: boolean;
  carryForwardLimit: number | null;
  carryForwardExpiryMonths: number | null;
  lapseAtYearEnd: boolean;
  halfDayAllowed: boolean;
  minimumNoticeDays: number;
  maximumConsecutiveDays: number | null;
  minimumServiceDays: number | null;
  attachmentRequired: boolean;
  attachmentRequiredAfterDays: number | null;
  reasonRequired: boolean;
  attendanceStatus: string;
  affectsTimetable: boolean;
  requiresAcademicCoverage: boolean;
  requiresOperationalCoverage: boolean;
  reservePendingBalance: boolean;
  approvalPolicyKey: string | null;
  approvalStatus: string;
  policyGroupId: string | null;
  policyGroup?: { id: string; name: string } | null;
  calendarPolicyKey: string | null;
  version: number;
  active: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toPolicySnapshot(
  policy: LeavePolicyRecord,
): LeavePolicySnapshot {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return {
    policyId: policy.id,
    version: policy.version ?? 1,
    code: policy.code,
    name: policy.name,
    policyYear: policy.policyYear,
    employeeCategory: policy.employeeCategory,
    annualEntitlement: policy.annualEntitlement,
    entitlementUnit: policy.entitlementUnit,
    carryForwardAllowed: policy.carryForwardAllowed,
    carryForwardLimit: policy.carryForwardLimit,
    lapseAtYearEnd: policy.lapseAtYearEnd,
    halfDayAllowed: policy.halfDayAllowed,
    minimumNoticeDays: policy.minimumNoticeDays,
    maximumConsecutiveDays: policy.maximumConsecutiveDays,
    attachmentRequired: policy.attachmentRequired,
    attachmentRequiredAfterDays: policy.attachmentRequiredAfterDays,
    attendanceStatus: policy.attendanceStatus,
    affectsTimetable: policy.affectsTimetable,
    requiresAcademicCoverage: policy.requiresAcademicCoverage,
    requiresOperationalCoverage: policy.requiresOperationalCoverage,
    reservePendingBalance: policy.reservePendingBalance,
    approvalPolicyKey: policy.approvalPolicyKey,
    effectiveFrom: iso(policy.effectiveFrom),
    effectiveTo: policy.effectiveTo ? iso(policy.effectiveTo) : null,
  };
}

export interface LeaveBalanceAdjustmentRecord {
  id: string;
  employeeId: string;
  employee?: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
  };
  leaveTypeId: number | null;
  policyId: string | null;
  leaveCode: string;
  policyYear: string;
  rolloverFromYear: number | null;
  adjustmentType: string;
  days: number;
  reason: string;
  actorUserId: string;
  actorUser?: { id: string; email: string };
  createdAt: Date;
}

export interface OnDutyDutyMappingRecord {
  id: string;
  dutyCategory: string;
  targetLeaveCode: string;
  title: string;
  description: string | null;
  active: boolean;
  updatedAt: Date;
}

export interface EmployeeWithCategoryRecord {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  departmentId: number;
  employmentType: string;
  joiningDate: Date;
  status: string;
  designation: {
    id: number;
    name: string;
    category: StaffCategoryType;
  };
  department: {
    id: number;
    code: string;
    name: string;
  };
  policyGroupId: string | null;
  policyGroup?: {
    id: string;
    name: string;
  } | null;
}

export interface LeavePolicyRepository {
  findPolicies(
    where: Prisma.LeavePolicyWhereInput,
  ): Promise<LeavePolicyRecord[]>;
  findPolicyById(id: string): Promise<LeavePolicyRecord | null>;
  writePolicy<T>(
    write: (repository: LeavePolicyWrites) => Promise<T>,
  ): Promise<T>;
  findPolicyByCodeAndContext(
    code: string,
    policyYear: string,
    employeeCategory: StaffCategoryType,
    departmentId?: number | null,
    policyGroupId?: string | null,
    referenceDate?: Date,
  ): Promise<LeavePolicyRecord | null>;
  findPolicyGroups(category?: StaffCategoryType): Promise<
    Array<{
      id: string;
      name: string;
      description: string | null;
      employeeCategory: StaffCategoryType;
      active: boolean;
    }>
  >;
  createPolicy(
    data: Prisma.LeavePolicyUncheckedCreateInput,
  ): Promise<LeavePolicyRecord>;
  updatePolicy(
    id: string,
    data: Prisma.LeavePolicyUncheckedUpdateInput,
  ): Promise<LeavePolicyRecord>;
  deletePolicy(id: string): Promise<LeavePolicyRecord>;
  findEmployee(id: string): Promise<EmployeeWithCategoryRecord | null>;
  findActiveEmployees(
    departmentId?: number,
  ): Promise<EmployeeWithCategoryRecord[]>;
  /** Saves the adjustment and its audit row together. */
  createAdjustment(
    data: Prisma.LeaveBalanceAdjustmentUncheckedCreateInput,
    ip?: string,
  ): Promise<LeaveBalanceAdjustmentRecord>;
  /** Returns how many rows it saved. */
  executeRolloverAdjustments(
    fromYear: number,
    toYear: number,
    entries: Prisma.LeaveBalanceAdjustmentUncheckedCreateInput[],
  ): Promise<number>;
  findAdjustments(
    where: Prisma.LeaveBalanceAdjustmentWhereInput,
  ): Promise<LeaveBalanceAdjustmentRecord[]>;
  findDutyMappings(): Promise<OnDutyDutyMappingRecord[]>;
  findDutyMappingByCategory(
    dutyCategory: string,
  ): Promise<OnDutyDutyMappingRecord | null>;
  upsertDutyMapping(data: {
    dutyCategory: string;
    targetLeaveCode: string;
    title: string;
    description?: string | null;
    active?: boolean;
  }): Promise<OnDutyDutyMappingRecord>;
}

type LeavePolicyWrites = Pick<
  LeavePolicyRepository,
  | 'findPolicies'
  | 'findPolicyById'
  | 'createPolicy'
  | 'updatePolicy'
  | 'deletePolicy'
> & {
  findLeaveTypeId(code: string): Promise<number | null>;
  audit(entry: Omit<AuditEntry, 'resource'>): Promise<void>;
};

const policyInclude = {
  department: { select: { id: true, code: true, name: true } },
  leaveType: { select: { id: true, code: true, name: true } },
  policyGroup: { select: { id: true, name: true } },
} as const;

function policyWrites(prisma: Prisma.TransactionClient): LeavePolicyWrites {
  return {
    async findLeaveTypeId(code) {
      const type = await prisma.leaveType.findUnique({
        where: { code },
        select: { id: true },
      });
      return type?.id ?? null;
    },

    audit(entry) {
      return writeAudit(prisma, { ...entry, resource: 'leave_policy' });
    },

    async findPolicies(where: Prisma.LeavePolicyWhereInput) {
      return (await prisma.leavePolicy.findMany({
        where,
        include: policyInclude,
        orderBy: [{ policyYear: 'desc' }, { code: 'asc' }],
      })) as unknown as LeavePolicyRecord[];
    },

    async findPolicyById(id: string) {
      return (await prisma.leavePolicy.findUnique({
        where: { id },
        include: policyInclude,
      })) as unknown as LeavePolicyRecord | null;
    },

    async createPolicy(data: Prisma.LeavePolicyUncheckedCreateInput) {
      return (await prisma.leavePolicy.create({
        data,
        include: policyInclude,
      })) as unknown as LeavePolicyRecord;
    },

    async updatePolicy(
      id: string,
      data: Prisma.LeavePolicyUncheckedUpdateInput,
    ) {
      return (await prisma.leavePolicy.update({
        where: { id },
        data,
        include: policyInclude,
      })) as unknown as LeavePolicyRecord;
    },

    async deletePolicy(id: string) {
      return (await prisma.leavePolicy.delete({
        where: { id },
        include: policyInclude,
      })) as unknown as LeavePolicyRecord;
    },
  };
}

export function createLeavePolicyRepository(
  prisma: PrismaClient,
): LeavePolicyRepository {
  return {
    ...policyWrites(prisma),
    async writePolicy(write) {
      try {
        return await prisma.$transaction((tx) => write(policyWrites(tx)), {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        const prismaConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2034' || error.code === 'P2002');
        // The PostgreSQL adapter can expose a serialization failure directly
        // when it occurs at commit, after the callback has returned.
        const commitConflict =
          error instanceof Error &&
          error.name === 'DriverAdapterError' &&
          typeof error.cause === 'object' &&
          error.cause !== null &&
          'kind' in error.cause &&
          error.cause.kind === 'TransactionWriteConflict';
        if (prismaConflict || commitConflict) {
          throw new HttpError(
            409,
            'DUPLICATE_POLICY',
            'Leave policies changed during this save. Refresh and try again.',
          );
        }
        throw error;
      }
    },

    async findPolicyByCodeAndContext(
      code: string,
      policyYear: string,
      employeeCategory: StaffCategoryType,
      departmentId?: number | null,
      policyGroupId?: string | null,
      referenceDate?: Date,
    ) {
      const dateFilter: Prisma.LeavePolicyWhereInput = referenceDate
        ? {
            effectiveFrom: { lte: referenceDate },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: referenceDate } },
            ],
          }
        : {};

      // 1. Check group-specific policy first (with department if available)
      if (policyGroupId) {
        if (departmentId) {
          const groupDeptPolicy = await prisma.leavePolicy.findFirst({
            where: {
              code,
              policyYear,
              employeeCategory,
              policyGroupId,
              departmentId,
              active: true,
              ...dateFilter,
            },
            include: policyInclude,
            orderBy: { version: 'desc' },
          });
          if (groupDeptPolicy)
            return groupDeptPolicy as unknown as LeavePolicyRecord;
        }

        const groupPolicy = await prisma.leavePolicy.findFirst({
          where: {
            code,
            policyYear,
            employeeCategory,
            policyGroupId,
            departmentId: null,
            active: true,
            ...dateFilter,
          },
          include: policyInclude,
          orderBy: { version: 'desc' },
        });
        if (groupPolicy) return groupPolicy as unknown as LeavePolicyRecord;
      }

      // 2. Check department-specific policy (without specific group)
      if (departmentId) {
        const deptPolicy = await prisma.leavePolicy.findFirst({
          where: {
            code,
            policyYear,
            employeeCategory,
            departmentId,
            policyGroupId: null,
            active: true,
            ...dateFilter,
          },
          include: policyInclude,
          orderBy: { version: 'desc' },
        });
        if (deptPolicy) return deptPolicy as unknown as LeavePolicyRecord;
      }

      // 3. Fall back to institution-wide category policy
      const instPolicy = await prisma.leavePolicy.findFirst({
        where: {
          code,
          policyYear,
          employeeCategory,
          departmentId: null,
          policyGroupId: null,
          active: true,
          ...dateFilter,
        },
        include: policyInclude,
        orderBy: { version: 'desc' },
      });

      if (instPolicy) return instPolicy as unknown as LeavePolicyRecord;

      // 4. Also check if there is an appliesToAllCategories policy
      const genericPolicy = await prisma.leavePolicy.findFirst({
        where: {
          code,
          policyYear,
          appliesToAllCategories: true,
          active: true,
          ...dateFilter,
        },
        include: policyInclude,
        orderBy: { version: 'desc' },
      });

      return genericPolicy as unknown as LeavePolicyRecord | null;
    },

    async findEmployee(id: string) {
      return (await prisma.employee.findUnique({
        where: { id },
        include: {
          designation: { select: { id: true, name: true, category: true } },
          department: { select: { id: true, code: true, name: true } },
          policyGroup: { select: { id: true, name: true } },
        },
      })) as unknown as EmployeeWithCategoryRecord | null;
    },

    async findActiveEmployees(departmentId?: number) {
      return (await prisma.employee.findMany({
        where: {
          status: 'ACTIVE',
          ...(departmentId ? { departmentId } : {}),
        },
        include: {
          designation: { select: { id: true, name: true, category: true } },
          department: { select: { id: true, code: true, name: true } },
          policyGroup: { select: { id: true, name: true } },
        },
        orderBy: [{ departmentId: 'asc' }, { employeeCode: 'asc' }],
      })) as unknown as EmployeeWithCategoryRecord[];
    },

    async findPolicyGroups(category?: StaffCategoryType) {
      return prisma.employeePolicyGroup.findMany({
        where: {
          active: true,
          ...(category ? { employeeCategory: category } : {}),
        },
        orderBy: { name: 'asc' },
      });
    },

    async createAdjustment(
      data: Prisma.LeaveBalanceAdjustmentUncheckedCreateInput,
      ip?: string,
    ) {
      return prisma.$transaction(async (tx) => {
        const created = await tx.leaveBalanceAdjustment.create({
          data,
          include: {
            employee: {
              select: {
                id: true,
                employeeCode: true,
                firstName: true,
                lastName: true,
              },
            },
            actorUser: { select: { id: true, email: true } },
          },
        });
        const { employee, actorUser, ...after } = created;
        void employee;
        void actorUser;
        await writeAudit(tx, {
          actorUserId: data.actorUserId,
          action: 'leave_adjustment.create',
          resource: 'leave_adjustment',
          resourceId: created.id,
          after,
          ip,
        });
        return created as unknown as LeaveBalanceAdjustmentRecord;
      });
    },

    async executeRolloverAdjustments(fromYear, toYear, entries) {
      const alreadyExecuted = () =>
        new HttpError(
          409,
          'ROLLOVER_ALREADY_EXECUTED',
          `Annual leave rollover from ${fromYear} to ${toYear} has already been executed for some of these employees. Refresh and try again.`,
        );
      const employeeIds = [...new Set(entries.map((row) => row.employeeId))];
      try {
        return await prisma.$transaction(
          async (tx) => {
            // Another run for any of these people waits here, and then finds
            // the rows this one saved.
            await tx.$queryRaw`SELECT id FROM employees WHERE id = ANY(${employeeIds}::uuid[]) ORDER BY id FOR UPDATE`;
            const existing = await tx.leaveBalanceAdjustment.findFirst({
              where: {
                employeeId: { in: employeeIds },
                policyYear: String(toYear),
                OR: [
                  { rolloverFromYear: { not: null } },
                  { reason: { startsWith: '[ANNUAL_ROLLOVER_' } },
                ],
              },
              select: { id: true },
            });
            if (existing) throw alreadyExecuted();
            const saved = await tx.leaveBalanceAdjustment.createMany({
              data: entries,
            });
            return saved.count;
          },
          {
            // Each statement must see what the run it waited for has saved.
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            // Under the 30 seconds a request may take.
            maxWait: 5_000,
            timeout: 20_000,
          },
        );
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          throw alreadyExecuted();
        }
        throw error;
      }
    },

    async findAdjustments(where: Prisma.LeaveBalanceAdjustmentWhereInput) {
      return (await prisma.leaveBalanceAdjustment.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
            },
          },
          actorUser: { select: { id: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      })) as unknown as LeaveBalanceAdjustmentRecord[];
    },

    async findDutyMappings() {
      return (await prisma.onDutyDutyMapping.findMany({
        orderBy: { dutyCategory: 'asc' },
      })) as unknown as OnDutyDutyMappingRecord[];
    },

    async findDutyMappingByCategory(dutyCategory: string) {
      return (await prisma.onDutyDutyMapping.findUnique({
        where: { dutyCategory },
      })) as unknown as OnDutyDutyMappingRecord | null;
    },

    async upsertDutyMapping(data: {
      dutyCategory: string;
      targetLeaveCode: string;
      title: string;
      description?: string | null;
      active?: boolean;
    }) {
      return (await prisma.onDutyDutyMapping.upsert({
        where: { dutyCategory: data.dutyCategory },
        update: {
          targetLeaveCode: data.targetLeaveCode,
          title: data.title,
          description: data.description,
          active: data.active ?? true,
        },
        create: {
          dutyCategory: data.dutyCategory,
          targetLeaveCode: data.targetLeaveCode,
          title: data.title,
          description: data.description,
          active: data.active ?? true,
        },
      })) as unknown as OnDutyDutyMappingRecord;
    },
  };
}

// Year-end leave rollover: preview, run and CSV (features/LEAVE_MANAGEMENT.md).
// Maternity and paternity leave are left out: they never carry forward.
import { HttpError } from '../../common/http-error.js';
import type { Access } from '../auth/auth.service.js';
import type { Notifier } from '../notifications/notifications.service.js';
import type { LeavePolicyService } from './leave-policy.service.js';
import type { LeaveRepository, TakenRecord } from './leave.repository.js';
import { daysByYear, isParentalLeave, yearBalance } from './leave.rules.js';
import type { RolloverExecuteInput, RolloverQuery } from './leave.schema.js';

export interface EmployeeRolloverRecord {
  employeeId: string;
  employeeCode: string;
  name: string;
  department: { id: number; code: string; name: string };
  joiningDate: string;
  balances: Array<{
    leaveTypeId: number;
    leaveTypeCode: string;
    leaveTypeName: string;
    yearlyQuota: number | null;
    carryForwardMax: number;
    closingBalance: number | null;
    carriedForward: number;
    lapsed: number;
    nextYearOpening: number | null;
  }>;
}

export interface RolloverSummary {
  fromYear: number;
  toYear: number;
  totalEmployees: number;
  totalDaysCarriedForward: number;
  totalDaysLapsed: number;
  departmentSummaries: Array<{
    departmentCode: string;
    departmentName: string;
    employeeCount: number;
    carriedForward: number;
    lapsed: number;
  }>;
  records: EmployeeRolloverRecord[];
}

const forbidden = (message: string) => new HttpError(403, 'FORBIDDEN', message);

export function createLeaveRollover(
  repo: LeaveRepository,
  notifier?: Notifier,
  policyService?: LeavePolicyService,
) {
  return {
    /**
     * Previews institutional year-end leave rollover and carry-forward balances.
     */
    async previewRollover(
      access: Access,
      query: RolloverQuery,
    ): Promise<RolloverSummary> {
      let deptId = query.departmentId;
      if (access.scope === 'department') {
        deptId = access.departmentId ?? undefined;
      } else if (access.scope === 'own') {
        throw forbidden(
          'Only Department Heads and HR Administrators can preview leave rollover.',
        );
      }

      const fromYear = query.year;
      const toYear = query.targetYear ?? fromYear + 1;

      const [types, employees] = await Promise.all([
        repo.types(),
        repo.activeEmployees(deptId),
      ]);

      const employeeIds = employees.map((e) => e.id);
      const allTaken =
        employeeIds.length > 0 ? await repo.allTaken(employeeIds) : [];

      const takenByEmp = new Map<string, TakenRecord[]>();
      for (const t of allTaken) {
        let list = takenByEmp.get(t.employeeId);
        if (!list) {
          list = [];
          takenByEmp.set(t.employeeId, list);
        }
        list.push({
          leaveTypeId: t.leaveTypeId,
          startDate: t.startDate,
          endDate: t.endDate,
          days: t.days,
          status: t.status,
        });
      }

      let totalDaysCarriedForward = 0;
      let totalDaysLapsed = 0;

      const deptMap = new Map<
        string,
        {
          departmentCode: string;
          departmentName: string;
          employeeCount: number;
          carriedForward: number;
          lapsed: number;
        }
      >();

      const records: EmployeeRolloverRecord[] = [];

      for (const emp of employees) {
        let balances: EmployeeRolloverRecord['balances'];

        if (policyService) {
          const policiesFrom = await policyService.getApplicablePolicies(
            access,
            emp.id,
            String(fromYear),
          );
          const policiesTo = await policyService.getApplicablePolicies(
            access,
            emp.id,
            String(toYear),
          );

          balances = await Promise.all(
            policiesFrom
              .filter((policy) => !isParentalLeave(policy.code))
              .map(async (polFrom) => {
                const polTo = policiesTo.find((p) => p.code === polFrom.code);
                const type = types.find((t) => t.code === polFrom.code);

                let closingBalance: number | null = null;
                let carriedForward = 0;
                let lapsed = 0;
                let nextYearOpening: number | null = null;

                if (polFrom.annualEntitlement !== null) {
                  const balFrom = await policyService.calculateEmployeeBalance(
                    access,
                    emp.id,
                    polFrom.code,
                    String(fromYear),
                  );

                  closingBalance = Math.max(
                    0,
                    balFrom.entitled !== null
                      ? balFrom.entitled - balFrom.used
                      : 0,
                  );

                  const carryForwardAllowed = polTo
                    ? polTo.carryForwardAllowed
                    : polFrom.carryForwardAllowed;
                  const carryForwardCap =
                    (polTo
                      ? polTo.carryForwardLimit
                      : polFrom.carryForwardLimit) ?? 0;
                  carriedForward = carryForwardAllowed
                    ? Math.min(carryForwardCap, closingBalance)
                    : 0;
                  const surplus = Math.max(0, closingBalance - carriedForward);
                  const lapseAtYearEnd = polTo
                    ? polTo.lapseAtYearEnd
                    : polFrom.lapseAtYearEnd;
                  lapsed = lapseAtYearEnd || carryForwardAllowed ? surplus : 0;

                  const toEntitlement =
                    polTo?.annualEntitlement ?? polFrom.annualEntitlement;
                  nextYearOpening =
                    toEntitlement !== null
                      ? toEntitlement + carriedForward
                      : null;
                }

                totalDaysCarriedForward += carriedForward;
                totalDaysLapsed += lapsed;

                return {
                  leaveTypeId: type?.id ?? 0,
                  leaveTypeCode: polFrom.code,
                  leaveTypeName: polFrom.name,
                  yearlyQuota: polFrom.annualEntitlement,
                  carryForwardMax: polFrom.carryForwardLimit ?? 0,
                  closingBalance,
                  carriedForward,
                  lapsed,
                  nextYearOpening,
                };
              }),
          );
        } else {
          const empTaken = takenByEmp.get(emp.id) ?? [];
          const firstYear = emp.joiningDate.getUTCFullYear();

          balances = types
            .filter((t) => t.active && !isParentalLeave(t.code))
            .map((type) => {
              const takenDays = daysByYear(empTaken, type.id);
              const balFrom = yearBalance(type, takenDays, fromYear, firstYear);
              const balTo = yearBalance(type, takenDays, toYear, firstYear);

              let closingBalance: number | null = null;
              let carriedForward = 0;
              let lapsed = 0;
              let nextYearOpening: number | null = null;

              if (type.yearlyQuota !== null && type.yearlyQuota !== undefined) {
                closingBalance = Math.max(
                  0,
                  balFrom.entitled !== null
                    ? balFrom.entitled - balFrom.used
                    : 0,
                );
                carriedForward = balTo.carriedIn;
                const surplus = Math.max(0, closingBalance - carriedForward);
                lapsed = surplus;
                nextYearOpening = balTo.entitled;
              }

              totalDaysCarriedForward += carriedForward;
              totalDaysLapsed += lapsed;

              return {
                leaveTypeId: type.id,
                leaveTypeCode: type.code,
                leaveTypeName: type.name,
                yearlyQuota: type.yearlyQuota,
                carryForwardMax: type.carryForwardMax,
                closingBalance,
                carriedForward,
                lapsed,
                nextYearOpening,
              };
            });
        }

        const empCarried = balances.reduce(
          (sum, b) => sum + b.carriedForward,
          0,
        );
        const empLapsed = balances.reduce((sum, b) => sum + b.lapsed, 0);

        let deptSummary = deptMap.get(emp.department.code);
        if (!deptSummary) {
          deptSummary = {
            departmentCode: emp.department.code,
            departmentName: emp.department.name,
            employeeCount: 0,
            carriedForward: 0,
            lapsed: 0,
          };
          deptMap.set(emp.department.code, deptSummary);
        }
        deptSummary.employeeCount++;
        deptSummary.carriedForward += empCarried;
        deptSummary.lapsed += empLapsed;

        records.push({
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          name: `${emp.firstName} ${emp.lastName}`,
          department: emp.department,
          joiningDate: emp.joiningDate.toISOString().slice(0, 10),
          balances,
        });
      }

      return {
        fromYear,
        toYear,
        totalEmployees: employees.length,
        totalDaysCarriedForward,
        totalDaysLapsed,
        departmentSummaries: Array.from(deptMap.values()),
        records,
      };
    },

    /**
     * Executes institutional year-end leave rollover and logs audit entry.
     */
    async executeRollover(
      access: Access,
      input: RolloverExecuteInput,
      _ip?: string,
    ) {
      void _ip;
      if (access.scope !== 'all') {
        throw forbidden(
          'Only institutional HR Administrators can execute year-end leave rollover.',
        );
      }

      const summary = await this.previewRollover(access, {
        year: input.fromYear,
        targetYear: input.toYear,
        departmentId: input.departmentId,
      });

      if (policyService) {
        const rolloverTag = `[ANNUAL_ROLLOVER_${input.fromYear}_${input.toYear}]`;
        const adjustmentEntries: Array<{
          employeeId: string;
          leaveCode: string;
          policyYear: string;
          adjustmentType: 'CARRY_FORWARD_CORRECTION' | 'LAPSE';
          days: number;
          reason: string;
        }> = [];

        for (const record of summary.records) {
          for (const b of record.balances) {
            if (b.carriedForward > 0) {
              adjustmentEntries.push({
                employeeId: record.employeeId,
                leaveCode: b.leaveTypeCode,
                policyYear: String(input.toYear),
                adjustmentType: 'CARRY_FORWARD_CORRECTION',
                days: b.carriedForward,
                reason: `${rolloverTag} Carried forward ${b.carriedForward} days from ${input.fromYear}`,
              });
            }
            if (b.lapsed > 0) {
              adjustmentEntries.push({
                employeeId: record.employeeId,
                leaveCode: b.leaveTypeCode,
                policyYear: String(input.toYear),
                adjustmentType: 'LAPSE',
                days: b.lapsed,
                reason: `${rolloverTag} Lapsed ${b.lapsed} unused days from ${input.fromYear}`,
              });
            }
          }
        }

        await policyService.executeRolloverLedger(
          access,
          input.fromYear,
          input.toYear,
          adjustmentEntries,
        );
      }

      if (notifier) {
        await notifier.notifyRole('HOD', null, {
          kind: 'leave.rollover.completed',
          title: `Annual Leave Rollover (${input.fromYear} → ${input.toYear}) Completed`,
          body: `Annual leave rollover successfully processed for ${summary.totalEmployees} employees. ${summary.totalDaysCarriedForward} days carried forward into ${input.toYear}.`,
          link: '/leave',
        });
      }

      return {
        success: true,
        executedAt: new Date().toISOString(),
        summary,
      };
    },

    /**
     * Exports institutional year-end leave rollover statement as CSV.
     */
    async exportRolloverCsv(
      access: Access,
      query: RolloverQuery,
    ): Promise<string> {
      const summary = await this.previewRollover(access, query);
      const headers = [
        'Employee Code',
        'Faculty Name',
        'Department',
        'Leave Code',
        'Leave Name',
        `Year ${summary.fromYear} Quota`,
        `Year ${summary.fromYear} Closing Balance`,
        `Carried Forward into ${summary.toYear}`,
        `Lapsed Days`,
        `Year ${summary.toYear} Opening Balance`,
      ];

      const rows: string[][] = [];
      for (const rec of summary.records) {
        for (const b of rec.balances) {
          rows.push([
            rec.employeeCode,
            `"${rec.name.replace(/"/g, '""')}"`,
            rec.department.code,
            b.leaveTypeCode,
            `"${b.leaveTypeName.replace(/"/g, '""')}"`,
            b.yearlyQuota !== null ? String(b.yearlyQuota) : 'As per policy',
            b.closingBalance !== null ? String(b.closingBalance) : '—',
            String(b.carriedForward),
            String(b.lapsed),
            b.nextYearOpening !== null
              ? String(b.nextYearOpening)
              : 'As per policy',
          ]);
        }
      }

      return [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    },
  };
}

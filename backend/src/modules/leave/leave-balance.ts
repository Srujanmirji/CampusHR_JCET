// One person's balance under a leave policy; needs no database.
import type {
  LeaveBalanceAdjustmentRecord,
  LeavePolicyRecord,
} from './leave-policy.repository.js';
import type { StaffCategoryType } from './leave-policy.schema.js';
import type { TakenRecord } from './leave.repository.js';
import { isParentalLeave } from './leave.rules.js';

export interface ComputedLeaveBalance {
  leaveCode: string;
  leaveName: string;
  policyId: string;
  policyYear: string;
  employeeCategory: StaffCategoryType;
  entitlementUnit: string;
  entitled: number | null;
  carriedIn: number;
  adjustments: number;
  used: number;
  pending: number;
  remaining: number | null;
  allowHalfDay: boolean;
  attachmentRequired: boolean;
  requiresAcademicCoverage: boolean;
  requiresOperationalCoverage: boolean;
  attendanceStatus: string;
  isPolicyBased: boolean;
}

/** `taken` and `adjustmentsList` are the person's own; `numYear` is the policy year. */
export function policyBalance(
  policy: LeavePolicyRecord,
  joiningDate: Date,
  numYear: number,
  taken: TakenRecord[],
  adjustmentsList: LeaveBalanceAdjustmentRecord[],
): ComputedLeaveBalance {
  // Calculate approved and pending days in this year for this leave type or code
  let used = 0;
  let pending = 0;
  for (const t of taken) {
    const tYear = t.startDate.getUTCFullYear();
    const matchesType = policy.leaveTypeId
      ? t.leaveTypeId === policy.leaveTypeId
      : false;
    if (tYear === numYear && matchesType) {
      if (t.status === 'APPROVED') {
        used += t.days;
      } else if (t.status === 'PENDING') {
        pending += t.days;
      }
    }
  }

  // Check if an authoritative annual rollover carry-forward entry exists for this year
  const rolloverCarryAdj = adjustmentsList.find(
    (adj) =>
      adj.adjustmentType === 'CARRY_FORWARD_CORRECTION' &&
      (adj.rolloverFromYear !== null ||
        adj.reason.startsWith('[ANNUAL_ROLLOVER_')),
  );

  // Calculate carriedIn from previous years if carryForwardAllowed
  let carriedIn = 0;
  if (rolloverCarryAdj) {
    carriedIn = rolloverCarryAdj.days;
  } else if (
    policy.carryForwardAllowed &&
    !isParentalLeave(policy.code) &&
    policy.annualEntitlement !== null
  ) {
    const joiningYear = joiningDate.getUTCFullYear();
    const maxCarry = policy.carryForwardLimit;
    for (let y = joiningYear; y < numYear; y++) {
      let prevUsed = 0;
      for (const t of taken) {
        if (
          t.startDate.getUTCFullYear() === y &&
          t.status === 'APPROVED' &&
          t.leaveTypeId === policy.leaveTypeId
        ) {
          prevUsed += t.days;
        }
      }
      const left = policy.annualEntitlement + carriedIn - prevUsed;
      carriedIn =
        maxCarry !== null
          ? Math.min(maxCarry, Math.max(0, left))
          : Math.max(0, left);
    }
  }

  let adjustments = 0;
  for (const adj of adjustmentsList) {
    const isRolloverEntry =
      adj.rolloverFromYear !== null && adj.rolloverFromYear !== undefined
        ? true
        : adj.reason.startsWith('[ANNUAL_ROLLOVER_');
    if (isRolloverEntry) {
      // Rollover CARRY_FORWARD_CORRECTION is already accounted for in `carriedIn`;
      // Rollover LAPSE is an audit record of the prior year's uncarried surplus.
      continue;
    }
    if (
      adj.adjustmentType === 'CREDIT' ||
      adj.adjustmentType === 'OPENING_CORRECTION'
    ) {
      adjustments += adj.days;
    } else if (
      adj.adjustmentType === 'DEBIT' ||
      adj.adjustmentType === 'LAPSE'
    ) {
      adjustments -= adj.days;
    } else if (adj.adjustmentType === 'CARRY_FORWARD_CORRECTION') {
      adjustments += adj.days;
    }
  }

  const isPolicyBased = policy.annualEntitlement === null;
  let entitled: number | null = null;
  let remaining: number | null = null;

  if (!isPolicyBased && policy.annualEntitlement !== null) {
    entitled = policy.annualEntitlement + carriedIn + adjustments;
    const reservedPending = policy.reservePendingBalance ? pending : 0;
    remaining = entitled - used - reservedPending;
  }

  return {
    leaveCode: policy.code,
    leaveName: policy.name,
    policyId: policy.id,
    policyYear: policy.policyYear,
    employeeCategory: policy.employeeCategory,
    entitlementUnit: policy.entitlementUnit,
    entitled,
    carriedIn,
    adjustments,
    used,
    pending,
    remaining,
    allowHalfDay:
      policy.halfDayAllowed && policy.entitlementUnit !== 'CALENDAR_DAYS',
    attachmentRequired: policy.attachmentRequired,
    requiresAcademicCoverage: policy.requiresAcademicCoverage,
    requiresOperationalCoverage: policy.requiresOperationalCoverage,
    attendanceStatus: policy.attendanceStatus,
    isPolicyBased,
  };
}

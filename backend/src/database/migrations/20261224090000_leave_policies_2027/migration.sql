-- Copy the 2026 leave policies to 2027, unless 2027 already has any.
-- Later years are copied by the daily cron with the same SQL
-- (backend/src/modules/leave/leave-policy-year.ts).
INSERT INTO "leave_policies" (
  "id", "policy_year", "version", "effective_from", "effective_to",
  "leave_type_id", "updated_at",
  "code", "name", "description", "employee_category", "department_id",
  "policy_group_id", "active",
  "applies_to_all_categories", "employment_type", "annual_entitlement",
  "entitlement_unit", "carry_forward_allowed", "carry_forward_limit",
  "carry_forward_expiry_months", "lapse_at_year_end", "half_day_allowed",
  "minimum_notice_days", "maximum_consecutive_days", "minimum_service_days",
  "attachment_required", "attachment_required_after_days", "reason_required",
  "attendance_status", "affects_timetable", "requires_academic_coverage",
  "requires_operational_coverage", "reserve_pending_balance",
  "approval_policy_key", "approval_status", "calendar_policy_key"
)
SELECT DISTINCT ON (
  p."code", p."employee_category", p."department_id", p."policy_group_id"
)
  gen_random_uuid(), '2027', 1, DATE '2027-01-01', NULL,
  COALESCE(p."leave_type_id", t."id"), CURRENT_TIMESTAMP,
  p."code", p."name", p."description", p."employee_category", p."department_id",
  p."policy_group_id", p."active",
  p."applies_to_all_categories", p."employment_type", p."annual_entitlement",
  p."entitlement_unit", p."carry_forward_allowed", p."carry_forward_limit",
  p."carry_forward_expiry_months", p."lapse_at_year_end",
  p."half_day_allowed", p."minimum_notice_days",
  p."maximum_consecutive_days", p."minimum_service_days",
  p."attachment_required", p."attachment_required_after_days",
  p."reason_required", p."attendance_status", p."affects_timetable",
  p."requires_academic_coverage", p."requires_operational_coverage",
  p."reserve_pending_balance", p."approval_policy_key", p."approval_status",
  p."calendar_policy_key"
FROM "leave_policies" p
LEFT JOIN "leave_types" t ON t."code" = p."code"
WHERE p."policy_year" = '2026'
  AND (p."effective_to" IS NULL OR p."effective_to" >= DATE '2026-12-31')
  AND NOT EXISTS (
    SELECT 1 FROM "leave_policies" n WHERE n."policy_year" = '2027'
  )
ORDER BY
  p."code", p."employee_category", p."department_id", p."policy_group_id",
  p."active" DESC, p."effective_from" DESC, p."version" DESC;

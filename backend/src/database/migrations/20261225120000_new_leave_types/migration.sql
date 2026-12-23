-- A quota of 0, not null: null would mean no limit until HR adds a policy.
INSERT INTO "leave_types" (
  "code", "name", "yearly_quota", "allow_half_day", "carry_forward_max",
  "active", "updated_at"
) VALUES
  ('MATERNITY', 'Maternity Leave', 0, false, 0, true, CURRENT_TIMESTAMP),
  ('PATERNITY', 'Paternity Leave', 0, false, 0, true, CURRENT_TIMESTAMP),
  ('COMP_OFF', 'Compensatory Off', 0, true, 0, true, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

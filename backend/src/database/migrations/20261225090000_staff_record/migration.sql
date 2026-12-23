-- CreateEnum
CREATE TYPE "gender" AS ENUM ('MALE', 'FEMALE', 'TRANSGENDER');

-- CreateEnum
CREATE TYPE "social_category" AS ENUM ('GENERAL', 'SC', 'ST', 'OBC');

-- CreateEnum
CREATE TYPE "religious_community" AS ENUM ('HINDU', 'MUSLIM', 'CHRISTIAN', 'SIKH', 'BUDDHIST', 'PARSI', 'JAIN', 'OTHER');

-- CreateEnum
CREATE TYPE "qualification_level" AS ENUM ('BELOW_UG', 'UG', 'PG', 'MPHIL', 'PHD', 'POST_DOCTORATE');

-- CreateEnum
CREATE TYPE "teaching_eligibility" AS ENUM ('NONE', 'NET', 'SLET', 'CERTIFICATE', 'DIPLOMA', 'PG_DIPLOMA');

-- CreateEnum
CREATE TYPE "service_event_kind" AS ENUM ('PAST', 'JOINED', 'OPENING', 'CHANGED', 'LEFT');

-- CreateTable
CREATE TABLE "employee_personal_details" (
    "employee_id" UUID NOT NULL,
    "gender" "gender",
    "date_of_birth" DATE,
    "social_category" "social_category",
    "religious_community" "religious_community",
    "has_disability" BOOLEAN,
    "teaching_since" DATE,
    "highest_qualification_level" "qualification_level",
    "teaching_eligibility" "teaching_eligibility",
    "discipline_category" TEXT,
    "discipline_group" TEXT,
    "non_teaching_years" INTEGER,
    "aicte_id" TEXT,
    "vtu_id" TEXT,
    "orcid_id" TEXT,
    "scopus_id" TEXT,
    "address" TEXT,
    "emergency_contact_name" TEXT,
    "emergency_contact_relation" TEXT,
    "emergency_contact_phone" TEXT,
    "blood_group" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_personal_details_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "employee_service_events" (
    "id" SERIAL NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" "service_event_kind" NOT NULL,
    "effective_date" DATE NOT NULL,
    "department_id" INTEGER NOT NULL,
    "designation_id" INTEGER NOT NULL,
    "employment_type" "employment_type" NOT NULL,
    "order_ref" TEXT,
    "recorded_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_service_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employee_service_events_employee_id_effective_date_kind_key" ON "employee_service_events"("employee_id", "effective_date", "kind");

-- AddForeignKey
ALTER TABLE "employee_personal_details" ADD CONSTRAINT "employee_personal_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_service_events" ADD CONSTRAINT "employee_service_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_service_events" ADD CONSTRAINT "employee_service_events_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_service_events" ADD CONSTRAINT "employee_service_events_designation_id_fkey" FOREIGN KEY ("designation_id") REFERENCES "designations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_service_events" ADD CONSTRAINT "employee_service_events_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Active staff: the current position, known from today (campus time) onwards.
INSERT INTO "employee_service_events" (
  "employee_id", "kind", "effective_date",
  "department_id", "designation_id", "employment_type"
)
SELECT
  e."id", 'OPENING',
  GREATEST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date, e."joining_date"),
  e."department_id", e."designation_id", e."employment_type"
FROM "employees" e
WHERE e."status" = 'ACTIVE'
ON CONFLICT DO NOTHING;

-- Archived staff: only where the audit log says when. created_at is in UTC.
INSERT INTO "employee_service_events" (
  "employee_id", "kind", "effective_date",
  "department_id", "designation_id", "employment_type"
)
SELECT
  e."id", k."kind"::"service_event_kind",
  GREATEST(
    (a."archived_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date,
    e."joining_date"
  ),
  e."department_id", e."designation_id", e."employment_type"
FROM "employees" e
JOIN (
  SELECT "resource_id", MAX("created_at") AS "archived_at"
  FROM "audit_logs"
  WHERE "resource" = 'employee' AND "action" = 'employee.archive'
  GROUP BY "resource_id"
) a ON a."resource_id" = e."id"::text
CROSS JOIN (VALUES ('OPENING'), ('LEFT')) AS k("kind")
WHERE e."status" = 'ARCHIVED'
ON CONFLICT DO NOTHING;

-- Principal and HOD: their own record only. Idempotent permission grants
-- (match product/USER_ROLES.md and permissions.ts).
INSERT INTO "permissions" ("key", "description") VALUES
  ('employee.update.own', 'employee update own'),
  ('employee.read_sensitive.own', 'employee read_sensitive own')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p
  ON p."key" IN ('employee.update.own', 'employee.read_sensitive.own')
WHERE r."name" IN ('Principal', 'HOD')
ON CONFLICT DO NOTHING;

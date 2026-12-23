-- CreateEnum
CREATE TYPE "appraisal_status" AS ENUM ('DRAFT', 'PENDING_HOD', 'PENDING_PRINCIPAL', 'FINAL');

-- CreateTable
CREATE TABLE "appraisals" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "status" "appraisal_status" NOT NULL DEFAULT 'DRAFT',
    "self_report" JSONB NOT NULL DEFAULT '{}',
    "facts" JSONB,
    "scoring" JSONB,
    "submitted_at" TIMESTAMP(3),
    "return_note" TEXT,
    "hod_review" JSONB,
    "hod_reviewed_by_id" UUID,
    "hod_reviewed_at" TIMESTAMP(3),
    "final_review" JSONB,
    "finalised_by_id" UUID,
    "finalised_at" TIMESTAMP(3),
    "hod_confidential_score" DOUBLE PRECISION,
    "hod_confidential_note" TEXT,
    "final_confidential_score" DOUBLE PRECISION,
    "final_confidential_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appraisals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "appraisals_employee_id_academic_year_id_key" ON "appraisals"("employee_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "appraisals_academic_year_id_status_idx" ON "appraisals"("academic_year_id", "status");

-- AddForeignKey
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_hod_reviewed_by_id_fkey" FOREIGN KEY ("hod_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appraisals" ADD CONSTRAINT "appraisals_finalised_by_id_fkey" FOREIGN KEY ("finalised_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Idempotent permission grants (match product/USER_ROLES.md and permissions.ts)
INSERT INTO "permissions" ("key", "description") VALUES
  ('appraisal.submit.own', 'appraisal submit own'),
  ('appraisal.read.all', 'appraisal read all'),
  ('appraisal.read.department', 'appraisal read department'),
  ('appraisal.read.own', 'appraisal read own'),
  ('appraisal.review.all', 'appraisal review all'),
  ('appraisal.review.department', 'appraisal review department')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM (VALUES
  ('HR Admin', 'appraisal.read.all'),
  ('Principal', 'appraisal.read.all'),
  ('Principal', 'appraisal.review.all'),
  ('HOD', 'appraisal.submit.own'),
  ('HOD', 'appraisal.read.department'),
  ('HOD', 'appraisal.review.department'),
  ('Faculty', 'appraisal.submit.own'),
  ('Faculty', 'appraisal.read.own')
) AS g("role", "key")
JOIN "roles" r ON r."name" = g."role"
JOIN "permissions" p ON p."key" = g."key"
ON CONFLICT DO NOTHING;

-- CreateEnum
CREATE TYPE "exit_type" AS ENUM ('RESIGNATION', 'RETIREMENT', 'CONTRACT_END', 'TERMINATION', 'DEATH');

-- CreateEnum
CREATE TYPE "exit_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'COMPLETED');

-- CreateEnum
CREATE TYPE "exit_approver" AS ENUM ('HOD_OR_PRINCIPAL', 'PRINCIPAL', 'SUPER_ADMIN');

-- CreateTable
CREATE TABLE "exit_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "type" "exit_type" NOT NULL,
    "reason" TEXT NOT NULL,
    "notice_date" DATE NOT NULL,
    "notice_period_months" INTEGER,
    "last_working_day" DATE NOT NULL,
    "status" "exit_status" NOT NULL DEFAULT 'PENDING',
    "approver" "exit_approver" NOT NULL,
    "raised_by_id" UUID,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT,
    "completed_at" TIMESTAMP(3),
    "letter_ref_no" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearances" (
    "id" UUID NOT NULL,
    "exit_id" UUID NOT NULL,
    "section" TEXT NOT NULL,
    "cleared_at" TIMESTAMP(3),
    "cleared_by_name" TEXT,
    "recorded_by_id" UUID,
    "note" TEXT,

    CONSTRAINT "exit_clearances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exit_requests_letter_ref_no_key" ON "exit_requests"("letter_ref_no");

-- CreateIndex
CREATE INDEX "exit_requests_employee_id_status_idx" ON "exit_requests"("employee_id", "status");

-- CreateIndex
CREATE INDEX "exit_requests_status_last_working_day_idx" ON "exit_requests"("status", "last_working_day");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearances_exit_id_section_key" ON "exit_clearances"("exit_id", "section");

-- AddForeignKey
ALTER TABLE "exit_requests" ADD CONSTRAINT "exit_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_requests" ADD CONSTRAINT "exit_requests_raised_by_id_fkey" FOREIGN KEY ("raised_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_requests" ADD CONSTRAINT "exit_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearances" ADD CONSTRAINT "exit_clearances_exit_id_fkey" FOREIGN KEY ("exit_id") REFERENCES "exit_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearances" ADD CONSTRAINT "exit_clearances_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Idempotent permission grants (match product/USER_ROLES.md and permissions.ts)
INSERT INTO "permissions" ("key", "description") VALUES
  ('exit.read.all', 'exit read all'),
  ('exit.read.department', 'exit read department'),
  ('exit.read.own', 'exit read own'),
  ('exit.request.own', 'exit request own'),
  ('exit.manage.all', 'exit manage all'),
  ('exit.clear.all', 'exit clear all'),
  ('exit.clear.department', 'exit clear department'),
  ('exit.approve.all', 'exit approve all'),
  ('exit.approve.department', 'exit approve department')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM (VALUES
  ('Super Admin', 'exit.read.all'),
  ('Super Admin', 'exit.manage.all'),
  ('Super Admin', 'exit.clear.all'),
  ('Super Admin', 'exit.approve.all'),
  ('HR Admin', 'exit.read.all'),
  ('HR Admin', 'exit.request.own'),
  ('HR Admin', 'exit.manage.all'),
  ('HR Admin', 'exit.clear.all'),
  ('Principal', 'exit.read.all'),
  ('Principal', 'exit.request.own'),
  ('Principal', 'exit.approve.all'),
  ('HOD', 'exit.read.department'),
  ('HOD', 'exit.request.own'),
  ('HOD', 'exit.clear.department'),
  ('HOD', 'exit.approve.department'),
  ('Faculty', 'exit.read.own'),
  ('Faculty', 'exit.request.own'),
  ('Non-Teaching Staff', 'exit.read.own'),
  ('Non-Teaching Staff', 'exit.request.own')
) AS g("role", "key")
JOIN "roles" r ON r."name" = g."role"
JOIN "permissions" p ON p."key" = g."key"
ON CONFLICT DO NOTHING;

-- CreateEnum
CREATE TYPE "staff_reminder_kind" AS ENUM ('PROBATION_END', 'CONTRACT_END', 'RETIREMENT', 'EXIT_OVERDUE');

-- AlterTable
ALTER TABLE "employees"
  ADD COLUMN "probation_end_date" DATE,
  ADD COLUMN "contract_end_date" DATE,
  ADD COLUMN "retirement_date" DATE;

-- CreateTable
CREATE TABLE "staff_reminders" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" "staff_reminder_kind" NOT NULL,
    "due_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_reminders_employee_id_kind_due_date_key" ON "staff_reminders"("employee_id", "kind", "due_date");

-- AddForeignKey
ALTER TABLE "staff_reminders" ADD CONSTRAINT "staff_reminders_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

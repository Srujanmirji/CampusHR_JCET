-- CreateEnum
CREATE TYPE "training_mode" AS ENUM ('ONLINE', 'OFFLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "training_unit" AS ENUM ('HOURS', 'DAYS');

-- CreateTable
CREATE TABLE "employee_trainings" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "organiser" TEXT NOT NULL,
    "mode" "training_mode" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "duration" DOUBLE PRECISION NOT NULL,
    "duration_unit" "training_unit" NOT NULL,
    "certificate_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_trainings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_trainings_employee_id_start_date_idx" ON "employee_trainings"("employee_id", "start_date");

-- AddForeignKey
ALTER TABLE "employee_trainings" ADD CONSTRAINT "employee_trainings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

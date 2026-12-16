-- CreateEnum
CREATE TYPE "delegation_status" AS ENUM ('ACTIVE', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "class_swap_status" AS ENUM ('PENDING_PEER', 'PENDING_HOD', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "acting_hod_delegations" (
    "id" UUID NOT NULL,
    "department_id" INTEGER NOT NULL,
    "hod_employee_id" UUID NOT NULL,
    "acting_employee_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "reason" TEXT,
    "status" "delegation_status" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "acting_hod_delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_swap_requests" (
    "id" UUID NOT NULL,
    "department_id" INTEGER NOT NULL,
    "requester_employee_id" UUID NOT NULL,
    "peer_employee_id" UUID NOT NULL,
    "requester_entry_id" UUID NOT NULL,
    "peer_entry_id" UUID NOT NULL,
    "requester_date" DATE NOT NULL,
    "peer_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "class_swap_status" NOT NULL DEFAULT 'PENDING_PEER',
    "peer_note" TEXT,
    "hod_note" TEXT,
    "peer_responded_at" TIMESTAMP(3),
    "hod_reviewed_at" TIMESTAMP(3),
    "hod_reviewed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_swap_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "acting_hod_delegations_department_id_status_idx" ON "acting_hod_delegations"("department_id", "status");

-- CreateIndex
CREATE INDEX "acting_hod_delegations_acting_employee_id_status_idx" ON "acting_hod_delegations"("acting_employee_id", "status");

-- CreateIndex
CREATE INDEX "class_swap_requests_department_id_status_idx" ON "class_swap_requests"("department_id", "status");

-- CreateIndex
CREATE INDEX "class_swap_requests_requester_employee_id_idx" ON "class_swap_requests"("requester_employee_id");

-- CreateIndex
CREATE INDEX "class_swap_requests_peer_employee_id_idx" ON "class_swap_requests"("peer_employee_id");

-- AddForeignKey
ALTER TABLE "acting_hod_delegations" ADD CONSTRAINT "acting_hod_delegations_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acting_hod_delegations" ADD CONSTRAINT "acting_hod_delegations_hod_employee_id_fkey" FOREIGN KEY ("hod_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acting_hod_delegations" ADD CONSTRAINT "acting_hod_delegations_acting_employee_id_fkey" FOREIGN KEY ("acting_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acting_hod_delegations" ADD CONSTRAINT "acting_hod_delegations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_requester_employee_id_fkey" FOREIGN KEY ("requester_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_peer_employee_id_fkey" FOREIGN KEY ("peer_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_requester_entry_id_fkey" FOREIGN KEY ("requester_entry_id") REFERENCES "timetable_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_peer_entry_id_fkey" FOREIGN KEY ("peer_entry_id") REFERENCES "timetable_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_swap_requests" ADD CONSTRAINT "class_swap_requests_hod_reviewed_by_id_fkey" FOREIGN KEY ("hod_reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "employees" ADD COLUMN "biometric_pin" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "employees_biometric_pin_key" ON "employees"("biometric_pin");

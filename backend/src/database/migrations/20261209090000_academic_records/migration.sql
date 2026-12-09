
-- CreateEnum
CREATE TYPE "PublicationType" AS ENUM ('JOURNAL', 'CONFERENCE', 'BOOK_CHAPTER', 'PATENT');

-- CreateTable
CREATE TABLE "employee_qualifications" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "degree" TEXT NOT NULL,
    "specialization" TEXT,
    "institution" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_qualifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_publications" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" "PublicationType" NOT NULL,
    "venue" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_publications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_qualifications_employee_id_idx" ON "employee_qualifications"("employee_id");

-- CreateIndex
CREATE INDEX "employee_publications_employee_id_idx" ON "employee_publications"("employee_id");

-- AddForeignKey
ALTER TABLE "employee_qualifications" ADD CONSTRAINT "employee_qualifications_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_publications" ADD CONSTRAINT "employee_publications_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Grant academic_record.manage (HR/Super Admin: anyone's; every other role:
-- own). Idempotent, so it is safe alongside `npm run db:seed`.
INSERT INTO "permissions" ("key", "description") VALUES
  ('academic_record.manage.all', 'academic_record manage all'),
  ('academic_record.manage.own', 'academic_record manage own')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" = CASE
  WHEN r."name" IN ('Super Admin', 'HR Admin') THEN 'academic_record.manage.all'
  ELSE 'academic_record.manage.own'
END
WHERE r."name" IN ('Super Admin', 'HR Admin', 'Principal', 'HOD', 'Faculty', 'Non-Teaching Staff')
ON CONFLICT DO NOTHING;

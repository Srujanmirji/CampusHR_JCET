-- CreateEnum
CREATE TYPE "candidate_approval_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "onboarding_candidates"
  ADD COLUMN "approval_status" "candidate_approval_status" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "approval_note" TEXT,
  ADD COLUMN "decided_by_id" UUID,
  ADD COLUMN "decided_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "onboarding_candidates" ADD CONSTRAINT "onboarding_candidates_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hires whose letter already went out carry on; the rest wait for approval.
UPDATE "onboarding_candidates"
SET "approval_status" = 'APPROVED'
WHERE "status" IN ('OFFER_ISSUED', 'OFFER_ACCEPTED', 'DOCUMENTS_SUBMITTED', 'ONBOARDED');

-- Idempotent permission grant (matches product/USER_ROLES.md and permissions.ts)
INSERT INTO "permissions" ("key", "description") VALUES
  ('recruitment.approve.all', 'recruitment approve all'),
  ('recruitment.approve.department', 'recruitment approve department')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" = 'recruitment.approve.all'
WHERE r."name" = 'Principal'
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" = 'recruitment.approve.department'
WHERE r."name" = 'HOD'
ON CONFLICT DO NOTHING;

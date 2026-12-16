-- CreateEnum
CREATE TYPE "helpdesk_category" AS ENUM ('HR', 'ATTENDANCE', 'IT', 'ID_CARD', 'DOCUMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "helpdesk_priority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "helpdesk_status" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "helpdesk_tickets" (
    "id" UUID NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "helpdesk_category" NOT NULL DEFAULT 'HR',
    "priority" "helpdesk_priority" NOT NULL DEFAULT 'NORMAL',
    "status" "helpdesk_status" NOT NULL DEFAULT 'OPEN',
    "created_by_id" UUID NOT NULL,
    "assigned_to_id" UUID,
    "resolution_note" TEXT,
    "resolved_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_comments" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "helpdesk_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_tickets_ticket_number_key" ON "helpdesk_tickets"("ticket_number");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_created_by_id_idx" ON "helpdesk_tickets"("created_by_id");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_assigned_to_id_idx" ON "helpdesk_tickets"("assigned_to_id");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_status_idx" ON "helpdesk_tickets"("status");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_category_idx" ON "helpdesk_tickets"("category");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_created_at_idx" ON "helpdesk_tickets"("created_at");

-- CreateIndex
CREATE INDEX "helpdesk_comments_ticket_id_idx" ON "helpdesk_comments"("ticket_id");

-- CreateIndex
CREATE INDEX "helpdesk_comments_author_id_idx" ON "helpdesk_comments"("author_id");

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_comments" ADD CONSTRAINT "helpdesk_comments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "helpdesk_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_comments" ADD CONSTRAINT "helpdesk_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Idempotent permission grant (matches product/USER_ROLES.md and permissions.ts)
INSERT INTO "permissions" ("key", "description") VALUES
  ('helpdesk.create.own', 'helpdesk create own'),
  ('helpdesk.manage.all', 'helpdesk manage all')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" = 'helpdesk.create.own'
WHERE r."name" IN ('Super Admin', 'HR Admin', 'Principal', 'HOD', 'Faculty', 'Non-Teaching Staff')
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" = 'helpdesk.manage.all'
WHERE r."name" IN ('Super Admin', 'HR Admin')
ON CONFLICT DO NOTHING;

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED');

-- AlterTable: designate single organizing club without removing multi-club compatibility
ALTER TABLE "Club" ADD COLUMN "isOrganizingClub" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Club_isOrganizingClub_isActive_idx" ON "Club"("isOrganizingClub", "isActive");

-- Partial unique index enforcing at most ONE canonical organizing club across PostgreSQL
CREATE UNIQUE INDEX "Club_isOrganizingClub_true_key"
ON "Club" ("isOrganizingClub")
WHERE "isOrganizingClub" = true;

-- AlterTable: add task execution tracking to MemberResponsibility
ALTER TABLE "MemberResponsibility"
ADD COLUMN "status" "TaskStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "memberNotes" TEXT,
ADD COLUMN "completedAt" TIMESTAMP(3),
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "MemberResponsibility_clubMembershipId_status_idx"
ON "MemberResponsibility"("clubMembershipId", "status");

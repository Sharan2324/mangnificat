-- Add a pending application queue for public Club Member signup.
-- Applications never authenticate directly; approval provisions an ACTIVE
-- CLUB_MEMBER account and records the reviewer for auditability.

CREATE TYPE "ClubMemberApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "ClubMemberApplication" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT,
    "status" "ClubMemberApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" UUID,

    CONSTRAINT "ClubMemberApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClubMemberApplication_email_key" ON "ClubMemberApplication"("email");
CREATE INDEX "ClubMemberApplication_status_submittedAt_idx" ON "ClubMemberApplication"("status", "submittedAt");

ALTER TABLE "ClubMemberApplication"
ADD CONSTRAINT "ClubMemberApplication_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

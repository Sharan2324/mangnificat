-- Non-destructive Resend transactional email tracking extensions

CREATE TYPE "EmailType" AS ENUM ('INVITATION', 'EVENT_UPDATE');

CREATE TYPE "EmailDeliveryStatus" AS ENUM ('PENDING', 'ACCEPTED_BY_PROVIDER', 'FAILED', 'RETRIED');

ALTER TABLE "Invitation"
  ADD COLUMN "emailStatus" "EmailDeliveryStatus",
  ADD COLUMN "emailProviderId" TEXT,
  ADD COLUMN "emailLastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "emailSentAt" TIMESTAMP(3),
  ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "emailLastError" TEXT;

CREATE TABLE "EmailDeliveryLog" (
  "id" UUID NOT NULL,
  "batchKey" TEXT,
  "emailType" "EmailType" NOT NULL,
  "recipientEmail" TEXT NOT NULL,
  "recipientName" TEXT,
  "subject" TEXT NOT NULL,
  "invitationId" UUID,
  "eventId" UUID,
  "triggeredById" UUID,
  "providerMessageId" TEXT,
  "status" "EmailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EmailDeliveryLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmailDeliveryLog_emailType_status_attemptedAt_idx" ON "EmailDeliveryLog"("emailType", "status", "attemptedAt");
CREATE INDEX "EmailDeliveryLog_invitationId_idx" ON "EmailDeliveryLog"("invitationId");
CREATE INDEX "EmailDeliveryLog_eventId_batchKey_idx" ON "EmailDeliveryLog"("eventId", "batchKey");
CREATE INDEX "EmailDeliveryLog_recipientEmail_idx" ON "EmailDeliveryLog"("recipientEmail");

ALTER TABLE "EmailDeliveryLog"
  ADD CONSTRAINT "EmailDeliveryLog_invitationId_fkey"
  FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EmailDeliveryLog"
  ADD CONSTRAINT "EmailDeliveryLog_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EmailDeliveryLog"
  ADD CONSTRAINT "EmailDeliveryLog_triggeredById_fkey"
  FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

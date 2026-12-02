-- Remove Secret Santa exchange records and feature-specific permissions.
-- Existing Secret Santa campaign, participant, and pairing data is deleted
-- when this migration is applied; AuditLog history is intentionally retained.

DELETE FROM "MemberResponsibility"
WHERE "code" IN ('secret_santa', 'secret_santa.manage');

DROP TABLE IF EXISTS "SecretSantaPair";
DROP TABLE IF EXISTS "SecretSantaParticipant";
DROP TABLE IF EXISTS "SecretSantaCampaign";

DELETE FROM "Permission"
WHERE "key" = 'secret_santa.manage';

DROP TYPE IF EXISTS "SecretSantaGiftStatus";
DROP TYPE IF EXISTS "SecretSantaStatus";

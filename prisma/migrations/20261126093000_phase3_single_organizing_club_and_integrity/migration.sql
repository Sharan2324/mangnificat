-- Non-destructive single-organizing-club alignment & participation concurrency integrity

-- 1. Ensure any designated organizing club is marked active
UPDATE "Club"
SET "isActive" = true
WHERE "isOrganizingClub" = true AND "isActive" = false;

-- 2. For pre-existing databases that already contain Club records with no organizing club yet,
--    safely promote the oldest active club (or oldest club) to the single organizing club.
WITH chosen AS (
  SELECT "id"
  FROM "Club"
  WHERE NOT EXISTS (SELECT 1 FROM "Club" WHERE "isOrganizingClub" = true)
  ORDER BY "isActive" DESC, "createdAt" ASC
  LIMIT 1
)
UPDATE "Club" c
SET "isOrganizingClub" = true, "isActive" = true
FROM chosen
WHERE c."id" = chosen."id";

-- 3. Prevent concurrent/repeated duplicate participation records per (userId, eventId, activityType)
CREATE UNIQUE INDEX IF NOT EXISTS "ParticipationRecord_user_event_activity_unique_key"
ON "ParticipationRecord" ("userId", "eventId", LOWER(BTRIM("activityType")))
WHERE "eventId" IS NOT NULL;

-- 4. Defense-in-depth domain invariants on ParticipationRecord and SecretSantaPair
ALTER TABLE "ParticipationRecord"
DROP CONSTRAINT IF EXISTS "ParticipationRecord_points_nonnegative";

ALTER TABLE "ParticipationRecord"
ADD CONSTRAINT "ParticipationRecord_points_nonnegative"
CHECK ("points" >= 0);

ALTER TABLE "SecretSantaPair"
DROP CONSTRAINT IF EXISTS "SecretSantaPair_no_self_match";

ALTER TABLE "SecretSantaPair"
ADD CONSTRAINT "SecretSantaPair_no_self_match"
CHECK ("giverParticipantId" <> "receiverParticipantId");

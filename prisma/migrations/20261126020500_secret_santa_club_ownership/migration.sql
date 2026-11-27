-- Drop old global year uniqueness
DROP INDEX "SecretSantaCampaign_year_key";

-- Add nullable clubId initially to safely migrate any existing campaign rows
ALTER TABLE "SecretSantaCampaign" ADD COLUMN "clubId" UUID;

-- Backfill any pre-existing campaigns safely without dropping campaigns, participants, or pairs
DO $$
DECLARE
  v_fallback_club_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM "SecretSantaCampaign" WHERE "clubId" IS NULL) THEN
    SELECT "id" INTO v_fallback_club_id
    FROM "Club"
    ORDER BY "isActive" DESC, "createdAt" ASC
    LIMIT 1;

    IF v_fallback_club_id IS NULL THEN
      INSERT INTO "Club" ("id", "slug", "name", "description", "isActive", "updatedAt")
      VALUES (
        gen_random_uuid(),
        'legacy-migrated-club',
        'Migrated Default Club',
        'Created automatically during Secret Santa club-ownership migration for pre-existing campaigns.',
        true,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT ("slug") DO NOTHING;

      SELECT "id" INTO v_fallback_club_id
      FROM "Club"
      WHERE "slug" = 'legacy-migrated-club';
    END IF;

    UPDATE "SecretSantaCampaign"
    SET "clubId" = v_fallback_club_id
    WHERE "clubId" IS NULL;
  END IF;
END $$;

-- Enforce NOT NULL, club-scoped composite unique constraint, indexes, and foreign key
ALTER TABLE "SecretSantaCampaign" ALTER COLUMN "clubId" SET NOT NULL;

CREATE UNIQUE INDEX "SecretSantaCampaign_clubId_year_key" ON "SecretSantaCampaign"("clubId", "year");
CREATE INDEX "SecretSantaCampaign_clubId_idx" ON "SecretSantaCampaign"("clubId");
CREATE INDEX "SecretSantaCampaign_year_status_idx" ON "SecretSantaCampaign"("year", "status");

ALTER TABLE "SecretSantaCampaign"
  ADD CONSTRAINT "SecretSantaCampaign_clubId_fkey"
  FOREIGN KEY ("clubId") REFERENCES "Club"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

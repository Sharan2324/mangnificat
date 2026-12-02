-- Remove Treasure Hunt data and permission keys. This intentionally drops all
-- Treasure Hunt configuration, team, participant, clue, submission, and
-- progress records when this migration is applied.

DROP TABLE IF EXISTS "TreasureHuntProgress";
DROP TABLE IF EXISTS "TreasureHuntSubmission";
DROP TABLE IF EXISTS "TreasureHuntParticipant";
DROP TABLE IF EXISTS "TreasureHuntClue";
DROP TABLE IF EXISTS "TreasureHuntTeam";
DROP TABLE IF EXISTS "TreasureHuntConfig";

DELETE FROM "Permission"
WHERE "key" IN ('treasure_hunt.participate', 'treasure_hunt.manage');

DROP TYPE IF EXISTS "TreasureHuntProgressStatus";
DROP TYPE IF EXISTS "TreasureHuntClueType";
DROP TYPE IF EXISTS "TreasureHuntMode";

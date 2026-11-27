-- Non-destructive defense-in-depth invariants for Event, ScheduleItem, and TreasureHuntParticipant

ALTER TABLE "Event"
DROP CONSTRAINT IF EXISTS "Event_endsAt_gt_startsAt";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_endsAt_gt_startsAt"
CHECK ("endsAt" > "startsAt");

ALTER TABLE "Event"
DROP CONSTRAINT IF EXISTS "Event_capacity_positive";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_capacity_positive"
CHECK ("capacity" IS NULL OR "capacity" > 0);

ALTER TABLE "Event"
DROP CONSTRAINT IF EXISTS "Event_teamSizeMin_ge_1";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_teamSizeMin_ge_1"
CHECK ("teamSizeMin" >= 1);

ALTER TABLE "Event"
DROP CONSTRAINT IF EXISTS "Event_teamSizeMax_ge_min";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_teamSizeMax_ge_min"
CHECK ("teamSizeMax" >= "teamSizeMin");

ALTER TABLE "ScheduleItem"
DROP CONSTRAINT IF EXISTS "ScheduleItem_endTime_gt_startTime";

ALTER TABLE "ScheduleItem"
ADD CONSTRAINT "ScheduleItem_endTime_gt_startTime"
CHECK ("endTime" > "startTime");

ALTER TABLE "TreasureHuntParticipant"
DROP CONSTRAINT IF EXISTS "TreasureHuntParticipant_score_nonnegative";

ALTER TABLE "TreasureHuntParticipant"
ADD CONSTRAINT "TreasureHuntParticipant_score_nonnegative"
CHECK ("score" >= 0);

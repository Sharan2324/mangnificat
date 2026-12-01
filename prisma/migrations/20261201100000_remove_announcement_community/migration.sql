DROP TABLE IF EXISTS "CommunityPostReport";
DROP TABLE IF EXISTS "CommunityPostLike";
DROP TABLE IF EXISTS "CommunityPost";
DROP TABLE IF EXISTS "Announcement";

DELETE FROM "Permission"
WHERE "key" IN ('community.moderate', 'announcements.manage');

DROP TYPE IF EXISTS "CommunityReportStatus";
DROP TYPE IF EXISTS "AnnouncementPriority";
DROP TYPE IF EXISTS "AnnouncementAudience";
DROP TYPE IF EXISTS "AnnouncementStatus";

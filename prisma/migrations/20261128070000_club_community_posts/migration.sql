-- Club Members Only Community Board: CommunityPost, CommunityPostLike & CommunityPostReport

CREATE TYPE "CommunityReportStatus" AS ENUM ('PENDING', 'DISMISSED');

CREATE TABLE "CommunityPost" (
  "id" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "title" TEXT,
  "body" TEXT NOT NULL,
  "tag" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "CommunityPost_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityPost_body_nonempty" CHECK (char_length(btrim("body")) >= 1)
);

CREATE INDEX "CommunityPost_createdAt_idx" ON "CommunityPost"("createdAt");
CREATE INDEX "CommunityPost_authorId_createdAt_idx" ON "CommunityPost"("authorId", "createdAt");

ALTER TABLE "CommunityPost"
  ADD CONSTRAINT "CommunityPost_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CommunityPostLike" (
  "id" UUID NOT NULL,
  "postId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CommunityPostLike_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CommunityPostLike_postId_userId_key" ON "CommunityPostLike"("postId", "userId");
CREATE INDEX "CommunityPostLike_userId_idx" ON "CommunityPostLike"("userId");

ALTER TABLE "CommunityPostLike"
  ADD CONSTRAINT "CommunityPostLike_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CommunityPostLike"
  ADD CONSTRAINT "CommunityPostLike_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CommunityPostReport" (
  "id" UUID NOT NULL,
  "postId" UUID NOT NULL,
  "reporterId" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "CommunityReportStatus" NOT NULL DEFAULT 'PENDING',
  "reviewedById" UUID,
  "reviewedAt" TIMESTAMP(3),
  "resolutionNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "CommunityPostReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityPostReport_reason_nonempty" CHECK (char_length(btrim("reason")) >= 1)
);

CREATE UNIQUE INDEX "CommunityPostReport_postId_reporterId_key" ON "CommunityPostReport"("postId", "reporterId");
CREATE INDEX "CommunityPostReport_status_createdAt_idx" ON "CommunityPostReport"("status", "createdAt");
CREATE INDEX "CommunityPostReport_postId_status_idx" ON "CommunityPostReport"("postId", "status");

ALTER TABLE "CommunityPostReport"
  ADD CONSTRAINT "CommunityPostReport_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CommunityPostReport"
  ADD CONSTRAINT "CommunityPostReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CommunityPostReport"
  ADD CONSTRAINT "CommunityPostReport_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

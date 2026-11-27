-- CreateEnum
CREATE TYPE "ParticipationStatus" AS ENUM ('REGISTERED', 'ATTENDED', 'COMPLETED', 'AWARDED');

-- CreateEnum
CREATE TYPE "SecretSantaStatus" AS ENUM ('DRAFT', 'SIGNUP_OPEN', 'MATCHED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SecretSantaGiftStatus" AS ENUM ('PENDING', 'PURCHASED', 'DROPPED_OFF', 'RECEIVED');

-- CreateEnum
CREATE TYPE "AnnouncementPriority" AS ENUM ('NORMAL', 'IMPORTANT', 'URGENT');

-- CreateEnum
CREATE TYPE "AnnouncementAudience" AS ENUM ('PUBLIC', 'STUDENTS', 'CLUB_MEMBERS', 'ALL_INTERNAL');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "ScheduleItem" (
    "id" UUID NOT NULL,
    "eventId" UUID,
    "dayDate" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "venue" TEXT,
    "track" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduleItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipationRecord" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "eventId" UUID,
    "activityType" TEXT NOT NULL,
    "status" "ParticipationStatus" NOT NULL DEFAULT 'ATTENDED',
    "points" INTEGER NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "recordedById" UUID NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParticipationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecretSantaCampaign" (
    "id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "budgetRule" TEXT,
    "signupOpensAt" TIMESTAMP(3),
    "signupClosesAt" TIMESTAMP(3),
    "exchangeAt" TIMESTAMP(3),
    "status" "SecretSantaStatus" NOT NULL DEFAULT 'DRAFT',
    "matchedAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecretSantaCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecretSantaParticipant" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "wishlist" TEXT,
    "preferences" TEXT,
    "allergiesOrNotes" TEXT,
    "giftStatus" "SecretSantaGiftStatus" NOT NULL DEFAULT 'PENDING',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecretSantaParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecretSantaPair" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "giverParticipantId" UUID NOT NULL,
    "receiverParticipantId" UUID NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revealAllowed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SecretSantaPair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryItem" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "caption" TEXT,
    "category" TEXT,
    "mediaAssetId" UUID NOT NULL,
    "eventId" UUID,
    "submittedById" UUID NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "moderatedById" UUID,
    "moderatedAt" TIMESTAMP(3),
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoryItem" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "story" TEXT NOT NULL,
    "yearOrTag" TEXT,
    "mediaAssetId" UUID,
    "authorId" UUID NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'PENDING',
    "moderatedById" UUID,
    "moderatedAt" TIMESTAMP(3),
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MemoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" "AnnouncementPriority" NOT NULL DEFAULT 'NORMAL',
    "audience" "AnnouncementAudience" NOT NULL DEFAULT 'PUBLIC',
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "publishAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicContentBlock" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "body" TEXT,
    "dataJson" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicContentBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScheduleItem_dayDate_sortOrder_idx" ON "ScheduleItem"("dayDate", "sortOrder");

-- CreateIndex
CREATE INDEX "ScheduleItem_isPublished_dayDate_idx" ON "ScheduleItem"("isPublished", "dayDate");

-- CreateIndex
CREATE INDEX "ParticipationRecord_userId_recordedAt_idx" ON "ParticipationRecord"("userId", "recordedAt");

-- CreateIndex
CREATE INDEX "ParticipationRecord_eventId_status_idx" ON "ParticipationRecord"("eventId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaCampaign_year_key" ON "SecretSantaCampaign"("year");

-- CreateIndex
CREATE INDEX "SecretSantaParticipant_campaignId_giftStatus_idx" ON "SecretSantaParticipant"("campaignId", "giftStatus");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaParticipant_campaignId_userId_key" ON "SecretSantaParticipant"("campaignId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaPair_giverParticipantId_key" ON "SecretSantaPair"("giverParticipantId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaPair_receiverParticipantId_key" ON "SecretSantaPair"("receiverParticipantId");

-- CreateIndex
CREATE INDEX "SecretSantaPair_campaignId_idx" ON "SecretSantaPair"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaPair_campaignId_giverParticipantId_key" ON "SecretSantaPair"("campaignId", "giverParticipantId");

-- CreateIndex
CREATE UNIQUE INDEX "SecretSantaPair_campaignId_receiverParticipantId_key" ON "SecretSantaPair"("campaignId", "receiverParticipantId");

-- CreateIndex
CREATE INDEX "GalleryItem_moderationStatus_isFeatured_sortOrder_idx" ON "GalleryItem"("moderationStatus", "isFeatured", "sortOrder");

-- CreateIndex
CREATE INDEX "GalleryItem_eventId_idx" ON "GalleryItem"("eventId");

-- CreateIndex
CREATE INDEX "MemoryItem_moderationStatus_isFeatured_createdAt_idx" ON "MemoryItem"("moderationStatus", "isFeatured", "createdAt");

-- CreateIndex
CREATE INDEX "Announcement_status_audience_pinned_idx" ON "Announcement"("status", "audience", "pinned");

-- CreateIndex
CREATE INDEX "Announcement_publishAt_idx" ON "Announcement"("publishAt");

-- CreateIndex
CREATE UNIQUE INDEX "PublicContentBlock_key_key" ON "PublicContentBlock"("key");

-- CreateIndex
CREATE INDEX "PublicContentBlock_section_isPublished_sortOrder_idx" ON "PublicContentBlock"("section", "isPublished", "sortOrder");

-- AddForeignKey
ALTER TABLE "ScheduleItem" ADD CONSTRAINT "ScheduleItem_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleItem" ADD CONSTRAINT "ScheduleItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipationRecord" ADD CONSTRAINT "ParticipationRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipationRecord" ADD CONSTRAINT "ParticipationRecord_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipationRecord" ADD CONSTRAINT "ParticipationRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaCampaign" ADD CONSTRAINT "SecretSantaCampaign_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaParticipant" ADD CONSTRAINT "SecretSantaParticipant_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SecretSantaCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaParticipant" ADD CONSTRAINT "SecretSantaParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaPair" ADD CONSTRAINT "SecretSantaPair_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SecretSantaCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaPair" ADD CONSTRAINT "SecretSantaPair_giverParticipantId_fkey" FOREIGN KEY ("giverParticipantId") REFERENCES "SecretSantaParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretSantaPair" ADD CONSTRAINT "SecretSantaPair_receiverParticipantId_fkey" FOREIGN KEY ("receiverParticipantId") REFERENCES "SecretSantaParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryItem" ADD CONSTRAINT "GalleryItem_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryItem" ADD CONSTRAINT "GalleryItem_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryItem" ADD CONSTRAINT "GalleryItem_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryItem" ADD CONSTRAINT "GalleryItem_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryItem" ADD CONSTRAINT "MemoryItem_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryItem" ADD CONSTRAINT "MemoryItem_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoryItem" ADD CONSTRAINT "MemoryItem_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicContentBlock" ADD CONSTRAINT "PublicContentBlock_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

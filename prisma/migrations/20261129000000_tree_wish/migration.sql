-- Migration: 20261129000000_tree_wish
-- Phase 3: Christmas Tree Wish Schema (Magnificat 2026)
-- 
-- SAFETY: Additive only. No DROP TABLE, no DROP COLUMN, no rewritten migrations.
-- Target: PostgreSQL 14+ (compatible with Prisma 7 / @prisma/adapter-pg)
-- Generated manually from schema diff (host DB unavailable at migration time).
-- Review SQL before applying to any persistent database.
-- Apply with: npx prisma migrate deploy  (via isolated test infra or staging)

-- ============================================================================
-- 1. Enums
-- ============================================================================

CREATE TYPE "OrnamentType" AS ENUM (
  'CLASSIC_BAUBLE',
  'HEART',
  'GIFT',
  'STAR',
  'BOW',
  'SNOWFLAKE',
  'BELL',
  'CANDY_CANE',
  'PINECONE',
  'MUG',
  'ROCKING_HORSE',
  'CMS_LOGO',
  'CHOIR_WINDOW',
  'MAGNIFICAT'
);

CREATE TYPE "TreeWishModerationStatus" AS ENUM (
  'PUBLISHED',
  'HIDDEN_BY_MODERATOR'
);

-- ============================================================================
-- 2. TreeConfiguration (singleton capacity-lock row)
-- ============================================================================

CREATE TABLE "TreeConfiguration" (
    "id"        TEXT         NOT NULL DEFAULT 'singleton',
    "wishCount" INTEGER      NOT NULL DEFAULT 0,
    "lockedAt"  TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TreeConfiguration_pkey" PRIMARY KEY ("id")
);

-- Seed the singleton row so it exists before the first submission.
-- wishCount starts at 0; the row is locked (SELECT … FOR UPDATE) on each submit.
INSERT INTO "TreeConfiguration" ("id", "wishCount", "updatedAt")
VALUES ('singleton', 0, NOW())
ON CONFLICT ("id") DO NOTHING;

-- ============================================================================
-- 3. TreeWish
-- ============================================================================

CREATE TABLE "TreeWish" (
    "id"               UUID                       NOT NULL,
    "authorId"         UUID                       NOT NULL,
    "slotIndex"        INTEGER                    NOT NULL,
    "ornamentType"     "OrnamentType"             NOT NULL,
    "message"          TEXT                       NOT NULL,
    "displayName"      TEXT,
    "moderationStatus" "TreeWishModerationStatus" NOT NULL DEFAULT 'PUBLISHED',
    "moderatedById"    UUID,
    "moderatedAt"      TIMESTAMP(3),
    "moderationReason" TEXT,
    "createdAt"        TIMESTAMP(3)               NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"        TIMESTAMP(3)               NOT NULL,

    CONSTRAINT "TreeWish_pkey"              PRIMARY KEY ("id"),
    CONSTRAINT "TreeWish_slotIndex_check"   CHECK ("slotIndex" >= 1 AND "slotIndex" <= 150)
);

-- ============================================================================
-- 4. Unique constraints (one wish per user, one wish per slot)
-- ============================================================================

CREATE UNIQUE INDEX "TreeWish_authorId_key"   ON "TreeWish" ("authorId");
CREATE UNIQUE INDEX "TreeWish_slotIndex_key"  ON "TreeWish" ("slotIndex");

-- ============================================================================
-- 5. Performance indexes
-- ============================================================================

CREATE INDEX "TreeWish_moderationStatus_idx" ON "TreeWish" ("moderationStatus");
CREATE INDEX "TreeWish_slotIndex_idx"        ON "TreeWish" ("slotIndex");

-- ============================================================================
-- 6. Foreign keys
-- ============================================================================

ALTER TABLE "TreeWish"
    ADD CONSTRAINT "TreeWish_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User" ("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TreeWish"
    ADD CONSTRAINT "TreeWish_moderatedById_fkey"
    FOREIGN KEY ("moderatedById") REFERENCES "User" ("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

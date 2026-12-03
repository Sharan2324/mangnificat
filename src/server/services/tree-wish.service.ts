import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { getPrisma } from "@/lib/db/prisma";
import {
  ConflictError,
  NotFoundError,
} from "@/lib/errors/app-error";
import {
  type AuthUserContext,
  canSubmitTreeWish,
  requireTreeWishSubmissionAccess,
  requireRole,
} from "@/lib/permissions/policy";
import {
  TREE_WISH_DEFAULT_DISPLAY_NAME,
  TREE_WISH_MAX_CAPACITY,
  createTreeWishSchema,
  moderateTreeWishSchema,
  type MyTreeWishDto,
  type MyTreeWishStatusDto,
  type OrnamentType,
  type PublicTreeWishDto,
  type TreeWishModerationStatus,
} from "@/lib/validation/tree-wish-schemas";
import { recordAuditLog } from "./audit.service";

// ============================================================================
// DTOs (re-exported from single-source schema contracts)
// ============================================================================

export type { MyTreeWishDto, MyTreeWishStatusDto, PublicTreeWishDto };

export interface AdminTreeWishDto {
  id: string;
  ornamentType: OrnamentType;
  message: string;
  displayName: string | null;
  slotIndex: number;
  moderationStatus: TreeWishModerationStatus;
  moderatedAt: string | null;
  moderationReason: string | null;
  moderatedBy: { id: string; name: string } | null;
  author: { id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Authorization helpers
// ============================================================================

function assertAdmin(actor: AuthUserContext | null | undefined): AuthUserContext {
  return requireRole(actor, "ADMIN", "Administrator privileges are required");
}

// ============================================================================
// Public wish retrieval (no auth required)
// ============================================================================

export async function getPublicTreeWishes(): Promise<PublicTreeWishDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.treeWish.findMany({
    where: { moderationStatus: "PUBLISHED" },
    orderBy: { slotIndex: "asc" },
    select: {
      id: true,
      ornamentType: true,
      message: true,
      displayName: true,
      slotIndex: true,
      createdAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    ornamentType: row.ornamentType as OrnamentType,
    message: row.message,
    displayName: row.displayName ?? TREE_WISH_DEFAULT_DISPLAY_NAME,
    slotIndex: row.slotIndex,
    createdAt: row.createdAt.toISOString(),
  }));
}

// ============================================================================
// User wish status (auth required)
// ============================================================================

export async function getMyWishStatus(
  actor: AuthUserContext | null | undefined
): Promise<MyTreeWishStatusDto> {
  if (!actor || actor.status !== "ACTIVE") {
    return { hasWish: false, eligibilityStatus: "NOT_ELIGIBLE", wish: null };
  }

  const prisma = getPrisma();
  const isEligible = canSubmitTreeWish(actor);

  const existing = await prisma.treeWish.findUnique({
    where: { authorId: actor.id },
    select: {
      id: true,
      ornamentType: true,
      message: true,
      displayName: true,
      slotIndex: true,
      moderationStatus: true,
      createdAt: true,
    },
  });

  if (existing) {
    return {
      hasWish: true,
      eligibilityStatus: "ALREADY_HAS_WISH",
      wish: {
        id: existing.id,
        ornamentType: existing.ornamentType as OrnamentType,
        message: existing.message,
        displayName: existing.displayName ?? TREE_WISH_DEFAULT_DISPLAY_NAME,
        slotIndex: existing.slotIndex,
        moderationStatus: existing.moderationStatus as TreeWishModerationStatus,
        createdAt: existing.createdAt.toISOString(),
      },
    };
  }

  if (!isEligible) {
    return { hasWish: false, eligibilityStatus: "NOT_ELIGIBLE", wish: null };
  }

  // Check capacity
  const config = await prisma.treeConfiguration.findUnique({
    where: { id: "singleton" },
    select: { wishCount: true },
  });

  if (config && config.wishCount >= TREE_WISH_MAX_CAPACITY) {
    return { hasWish: false, eligibilityStatus: "CAPACITY_FULL", wish: null };
  }

  return { hasWish: false, eligibilityStatus: "ELIGIBLE", wish: null };
}

// ============================================================================
// Submit wish (auth + active club membership required)
// ============================================================================

export async function submitTreeWish(input: {
  actor: AuthUserContext | null | undefined;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<PublicTreeWishDto> {
  // Authorization: ADMIN or active CLUB_MEMBER membership in any active club.
  const authorized = requireTreeWishSubmissionAccess(input.actor);

  // Rate limit: max 5 attempts per 10 minutes (the user can only submit once,
  // so this protects against repeated failed attempts hitting the DB)
  await enforceRateLimit({
    key: `tree_wish:submit:${authorized.id}`,
    maxAttempts: 5,
    windowSeconds: 600,
    message:
      "Too many wish submission attempts. Please wait before trying again.",
  });

  // Validate payload with Phase 1 Zod schema
  const data = createTreeWishSchema.parse(input.payload);

  const prisma = getPrisma();

  const wish = await prisma.$transaction(
    async (tx) => {
      // ── 1. Lock the singleton capacity row (SELECT … FOR UPDATE) ──────────
      // This serializes concurrent submissions through a single advisory lock.
      const rows = await tx.$queryRaw<Array<{ wish_count: number }>>`
        INSERT INTO "TreeConfiguration" ("id", "wishCount", "updatedAt")
        VALUES ('singleton', 0, NOW())
        ON CONFLICT ("id") DO UPDATE SET "id" = "TreeConfiguration"."id"
        RETURNING "wishCount" AS wish_count
      `;
      // Re-read with FOR UPDATE to actually lock the row
      const lockRows = await tx.$queryRaw<Array<{ wish_count: number }>>`
        SELECT "wishCount" AS wish_count
        FROM "TreeConfiguration"
        WHERE "id" = 'singleton'
        FOR UPDATE
      `;
      const currentCount = lockRows[0]?.wish_count ?? 0;
      void rows; // used only to ensure row exists before the lock

      // ── 2. Capacity check (inside lock) ───────────────────────────────────
      if (currentCount >= TREE_WISH_MAX_CAPACITY) {
        throw new ConflictError(
          "The Christmas tree is full — all 150 wish slots have been claimed."
        );
      }

      // ── 3. Idempotency guard: one wish per user ───────────────────────────
      const existingWish = await tx.treeWish.findUnique({
        where: { authorId: authorized.id },
        select: { id: true },
      });
      if (existingWish) {
        throw new ConflictError(
          "You have already placed a wish on the Christmas tree."
        );
      }

      // ── 4. Keep the member's chosen location when provided ────────────────
      const usedSlots = await tx.$queryRaw<Array<{ slot_index: number }>>`
        SELECT "slotIndex" AS slot_index FROM "TreeWish" ORDER BY "slotIndex"
      `;
      const usedSet = new Set(usedSlots.map((r) => r.slot_index));
      let nextSlot = data.slotIndex ?? null;
      if (nextSlot !== null) {
        if (usedSet.has(nextSlot)) {
          throw new ConflictError(
            "That tree position was just taken. Please choose another spot."
          );
        }
      } else {
        for (let i = 1; i <= TREE_WISH_MAX_CAPACITY; i++) {
          if (!usedSet.has(i)) {
            nextSlot = i;
            break;
          }
        }
      }
      if (nextSlot === null) {
        // Double-check: shouldn't happen given capacity guard above
        throw new ConflictError(
          "No available slots remain on the Christmas tree."
        );
      }

      // ── 5. Create the wish ────────────────────────────────────────────────
      let created: {
        id: string;
        ornamentType: string;
        message: string;
        displayName: string | null;
        slotIndex: number;
        createdAt: Date;
      };
      try {
        created = await tx.treeWish.create({
          data: {
            authorId: authorized.id,
            slotIndex: nextSlot,
            ornamentType: data.ornamentType,
            message: data.message,
            displayName: data.displayName ?? null,
            moderationStatus: "PUBLISHED",
          },
          select: {
            id: true,
            ornamentType: true,
            message: true,
            displayName: true,
            slotIndex: true,
            createdAt: true,
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          // Unique constraint on authorId or slotIndex — concurrent submission
          throw new ConflictError(
            "You have already placed a wish, or the selected slot was just claimed. Please try again."
          );
        }
        throw err;
      }

      // ── 6. Increment wish count ───────────────────────────────────────────
      await tx.$executeRaw`
        UPDATE "TreeConfiguration"
        SET "wishCount" = "wishCount" + 1,
            "updatedAt" = NOW()
        WHERE "id" = 'singleton'
      `;

      // ── 7. Audit log ──────────────────────────────────────────────────────
      await recordAuditLog(
        {
          actorUserId: authorized.id,
          actorRole: authorized.roles.join(","),
          action: "tree_wish.submitted",
          targetType: "TreeWish",
          targetId: created.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            slotIndex: created.slotIndex,
            ornamentType: created.ornamentType,
            hasDisplayName: created.displayName !== null,
          },
        },
        tx
      );

      return created;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10_000,
    }
  );

  return {
    id: wish.id,
    ornamentType: wish.ornamentType as OrnamentType,
    message: wish.message,
    displayName: wish.displayName ?? TREE_WISH_DEFAULT_DISPLAY_NAME,
    slotIndex: wish.slotIndex,
    createdAt: wish.createdAt.toISOString(),
  };
}

// ============================================================================
// Admin moderation (ADMIN role required)
// ============================================================================

export async function moderateTreeWish(input: {
  actor: AuthUserContext | null | undefined;
  wishId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<AdminTreeWishDto> {
  const admin = assertAdmin(input.actor);
  const data = moderateTreeWishSchema.parse(input.payload);

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.treeWish.findUnique({
      where: { id: input.wishId },
      select: { id: true, moderationStatus: true },
    });
    if (!existing) {
      throw new NotFoundError("Tree wish not found");
    }

    const updated = await tx.treeWish.update({
      where: { id: existing.id },
      data: {
        moderationStatus: data.moderationStatus,
        moderatedById: admin.id,
        moderatedAt: new Date(),
        moderationReason: data.moderationReason ?? null,
      },
      select: {
        id: true,
        ornamentType: true,
        message: true,
        displayName: true,
        slotIndex: true,
        moderationStatus: true,
        moderatedAt: true,
        moderationReason: true,
        moderatedBy: { select: { id: true, name: true } },
        author: { select: { id: true, name: true, email: true } },
        createdAt: true,
        updatedAt: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: admin.id,
        actorRole: admin.roles.join(","),
        action:
          data.moderationStatus === "HIDDEN_BY_MODERATOR"
            ? "tree_wish.hidden"
            : "tree_wish.published",
        targetType: "TreeWish",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          previousStatus: existing.moderationStatus,
          newStatus: data.moderationStatus,
          slotIndex: updated.slotIndex,
          hasReason: Boolean(data.moderationReason),
        },
      },
      tx
    );

    return {
      id: updated.id,
      ornamentType: updated.ornamentType as OrnamentType,
      message: updated.message,
      displayName: updated.displayName,
      slotIndex: updated.slotIndex,
      moderationStatus: updated.moderationStatus as TreeWishModerationStatus,
      moderatedAt: updated.moderatedAt?.toISOString() ?? null,
      moderationReason: updated.moderationReason,
      moderatedBy: updated.moderatedBy,
      author: updated.author,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  });
}

// ============================================================================
// Admin: list all wishes (ADMIN role required)
// ============================================================================

export async function listAllTreeWishesAdmin(
  actor: AuthUserContext | null | undefined
): Promise<AdminTreeWishDto[]> {
  assertAdmin(actor);
  const prisma = getPrisma();

  const rows = await prisma.treeWish.findMany({
    orderBy: { slotIndex: "asc" },
    select: {
      id: true,
      ornamentType: true,
      message: true,
      displayName: true,
      slotIndex: true,
      moderationStatus: true,
      moderatedAt: true,
      moderationReason: true,
      moderatedBy: { select: { id: true, name: true } },
      author: { select: { id: true, name: true, email: true } },
      createdAt: true,
      updatedAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    ornamentType: row.ornamentType as OrnamentType,
    message: row.message,
    displayName: row.displayName,
    slotIndex: row.slotIndex,
    moderationStatus: row.moderationStatus as TreeWishModerationStatus,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
    moderationReason: row.moderationReason,
    moderatedBy: row.moderatedBy,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

// ============================================================================
// Tree capacity status (public, cached)
// ============================================================================

export async function getTreeCapacityStatus(): Promise<{
  total: number;
  filled: number;
  remaining: number;
}> {
  const prisma = getPrisma();
  const config = await prisma.treeConfiguration.findUnique({
    where: { id: "singleton" },
    select: { wishCount: true },
  });
  const filled = config?.wishCount ?? 0;
  return {
    total: TREE_WISH_MAX_CAPACITY,
    filled,
    remaining: Math.max(0, TREE_WISH_MAX_CAPACITY - filled),
  };
}

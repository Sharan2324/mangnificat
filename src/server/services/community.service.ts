import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  createAnnouncementSchema,
  createContentBlockSchema,
  createGalleryItemSchema,
  createMemoryItemSchema,
  updateAnnouncementSchema,
  updateContentBlockSchema,
  updateGalleryItemSchema,
  updateMemoryItemSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

// ============================================================================
// Gallery Management
// ============================================================================

export async function listGalleryAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.GALLERY_MODERATE);
  const prisma = getPrisma();

  return prisma.galleryItem.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      caption: true,
      category: true,
      mediaAssetId: true,
      eventId: true,
      moderationStatus: true,
      moderatedAt: true,
      isFeatured: true,
      sortOrder: true,
      createdAt: true,
      mediaAsset: {
        select: {
          id: true,
          originalFilename: true,
          mimeType: true,
          altText: true,
          isPublic: true,
        },
      },
      event: { select: { id: true, title: true } },
      submittedBy: { select: { id: true, name: true, email: true } },
      moderatedBy: { select: { id: true, name: true } },
    },
  });
}

async function assertMediaAssetUsable(
  tx: Prisma.TransactionClient,
  mediaAssetId: string,
  options: { requirePublic: boolean; contextLabel: string }
) {
  const asset = await tx.mediaAsset.findFirst({
    where: { id: mediaAssetId, deletedAt: null },
    select: { id: true, isPublic: true },
  });
  if (!asset) {
    throw new BadRequestError("Referenced media asset does not exist");
  }
  if (options.requirePublic && !asset.isPublic) {
    throw new BadRequestError(
      `${options.contextLabel} requires a public media asset (isPublic: true)`
    );
  }
}

export async function createGalleryItem(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.GALLERY_MODERATE);
  const data = createGalleryItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await assertMediaAssetUsable(tx, data.mediaAssetId, {
      requirePublic: data.moderationStatus === "APPROVED",
      contextLabel: "Publicly approved gallery items",
    });

    if (data.eventId) {
      const ev = await tx.event.findUnique({
        where: { id: data.eventId },
        select: { id: true },
      });
      if (!ev) {
        throw new BadRequestError("Linked event does not exist");
      }
    }

    const moderatedNow =
      data.moderationStatus === "PENDING" ? null : new Date();

    const item = await tx.galleryItem.create({
      data: {
        title: data.title,
        caption: data.caption ?? null,
        category: data.category ?? null,
        mediaAssetId: data.mediaAssetId,
        eventId: data.eventId ?? null,
        submittedById: input.actor.id,
        moderationStatus: data.moderationStatus,
        moderatedById: moderatedNow ? input.actor.id : null,
        moderatedAt: moderatedNow,
        isFeatured: data.isFeatured,
        sortOrder: data.sortOrder,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "gallery.created",
        targetType: "GalleryItem",
        targetId: item.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { moderationStatus: item.moderationStatus },
      },
      tx
    );

    return item;
  });
}

export async function updateGalleryItem(input: {
  actor: AuthUserContext;
  itemId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.GALLERY_MODERATE);
  const data = updateGalleryItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.galleryItem.findUnique({
      where: { id: input.itemId },
      select: { id: true, moderationStatus: true, mediaAssetId: true },
    });
    if (!existing) {
      throw new NotFoundError("Gallery item not found");
    }

    const effectiveStatus = data.moderationStatus ?? existing.moderationStatus;
    if (effectiveStatus === "APPROVED") {
      await assertMediaAssetUsable(tx, existing.mediaAssetId, {
        requirePublic: true,
        contextLabel: "Publicly approved gallery items",
      });
    }

    const moderationChanged =
      data.moderationStatus !== undefined &&
      data.moderationStatus !== existing.moderationStatus;

    const updated = await tx.galleryItem.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.caption !== undefined ? { caption: data.caption } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.eventId !== undefined ? { eventId: data.eventId } : {}),
        ...(data.isFeatured !== undefined ? { isFeatured: data.isFeatured } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.moderationStatus !== undefined
          ? {
              moderationStatus: data.moderationStatus,
              ...(moderationChanged
                ? {
                    moderatedById:
                      data.moderationStatus === "PENDING"
                        ? null
                        : input.actor.id,
                    moderatedAt:
                      data.moderationStatus === "PENDING" ? null : new Date(),
                  }
                : {}),
            }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "gallery.updated",
        targetType: "GalleryItem",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          moderationStatus: updated.moderationStatus,
          isFeatured: updated.isFeatured,
        },
      },
      tx
    );

    return updated;
  });
}

export async function deleteGalleryItem(input: {
  actor: AuthUserContext;
  itemId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.GALLERY_MODERATE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.galleryItem.findUnique({
      where: { id: input.itemId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundError("Gallery item not found");
    }

    await tx.galleryItem.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "gallery.deleted",
        targetType: "GalleryItem",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { title: existing.title },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

// ============================================================================
// Memories Management
// ============================================================================

export async function listMemoriesAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.MEMORIES_MODERATE);
  const prisma = getPrisma();

  return prisma.memoryItem.findMany({
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      story: true,
      yearOrTag: true,
      mediaAssetId: true,
      moderationStatus: true,
      moderatedAt: true,
      isFeatured: true,
      createdAt: true,
      mediaAsset: {
        select: { id: true, originalFilename: true, mimeType: true, isPublic: true },
      },
      author: { select: { id: true, name: true, email: true } },
      moderatedBy: { select: { id: true, name: true } },
    },
  });
}

export async function createMemoryItem(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.MEMORIES_MODERATE);
  const data = createMemoryItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    if (data.mediaAssetId) {
      await assertMediaAssetUsable(tx, data.mediaAssetId, {
        requirePublic: data.moderationStatus === "APPROVED",
        contextLabel: "Publicly approved memory items",
      });
    }

    const moderatedNow =
      data.moderationStatus === "PENDING" ? null : new Date();

    const item = await tx.memoryItem.create({
      data: {
        title: data.title,
        story: data.story,
        yearOrTag: data.yearOrTag ?? null,
        mediaAssetId: data.mediaAssetId ?? null,
        authorId: input.actor.id,
        moderationStatus: data.moderationStatus,
        moderatedById: moderatedNow ? input.actor.id : null,
        moderatedAt: moderatedNow,
        isFeatured: data.isFeatured,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "memory.created",
        targetType: "MemoryItem",
        targetId: item.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { moderationStatus: item.moderationStatus },
      },
      tx
    );

    return item;
  });
}

export async function updateMemoryItem(input: {
  actor: AuthUserContext;
  memoryId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.MEMORIES_MODERATE);
  const data = updateMemoryItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.memoryItem.findUnique({
      where: { id: input.memoryId },
      select: { id: true, moderationStatus: true, mediaAssetId: true },
    });
    if (!existing) {
      throw new NotFoundError("Memory item not found");
    }

    const effectiveStatus = data.moderationStatus ?? existing.moderationStatus;
    const effectiveMediaId =
      data.mediaAssetId !== undefined ? data.mediaAssetId : existing.mediaAssetId;
    if (effectiveMediaId) {
      await assertMediaAssetUsable(tx, effectiveMediaId, {
        requirePublic: effectiveStatus === "APPROVED",
        contextLabel: "Publicly approved memory items",
      });
    }

    const moderationChanged =
      data.moderationStatus !== undefined &&
      data.moderationStatus !== existing.moderationStatus;

    const updated = await tx.memoryItem.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.story !== undefined ? { story: data.story } : {}),
        ...(data.yearOrTag !== undefined ? { yearOrTag: data.yearOrTag } : {}),
        ...(data.mediaAssetId !== undefined
          ? { mediaAssetId: data.mediaAssetId }
          : {}),
        ...(data.isFeatured !== undefined ? { isFeatured: data.isFeatured } : {}),
        ...(data.moderationStatus !== undefined
          ? {
              moderationStatus: data.moderationStatus,
              ...(moderationChanged
                ? {
                    moderatedById:
                      data.moderationStatus === "PENDING"
                        ? null
                        : input.actor.id,
                    moderatedAt:
                      data.moderationStatus === "PENDING" ? null : new Date(),
                  }
                : {}),
            }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "memory.updated",
        targetType: "MemoryItem",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          moderationStatus: updated.moderationStatus,
          isFeatured: updated.isFeatured,
        },
      },
      tx
    );

    return updated;
  });
}

export async function deleteMemoryItem(input: {
  actor: AuthUserContext;
  memoryId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.MEMORIES_MODERATE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.memoryItem.findUnique({
      where: { id: input.memoryId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundError("Memory item not found");
    }

    await tx.memoryItem.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "memory.deleted",
        targetType: "MemoryItem",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { title: existing.title },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

// ============================================================================
// Announcement Management
// ============================================================================

export async function listAnnouncementsAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.ANNOUNCEMENTS_MANAGE);
  const prisma = getPrisma();

  return prisma.announcement.findMany({
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      body: true,
      priority: true,
      audience: true,
      status: true,
      pinned: true,
      publishAt: true,
      expiresAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function createAnnouncement(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.ANNOUNCEMENTS_MANAGE);
  const data = createAnnouncementSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const announcement = await tx.announcement.create({
      data: {
        title: data.title,
        body: data.body,
        priority: data.priority,
        audience: data.audience,
        status: data.status,
        pinned: data.pinned,
        publishAt:
          data.publishAt ?? (data.status === "PUBLISHED" ? new Date() : null),
        expiresAt: data.expiresAt ?? null,
        createdById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "announcement.created",
        targetType: "Announcement",
        targetId: announcement.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          status: announcement.status,
          audience: announcement.audience,
          priority: announcement.priority,
        },
      },
      tx
    );

    return announcement;
  });
}

export async function updateAnnouncement(input: {
  actor: AuthUserContext;
  announcementId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.ANNOUNCEMENTS_MANAGE);
  const data = updateAnnouncementSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.announcement.findUnique({
      where: { id: input.announcementId },
    });
    if (!existing) {
      throw new NotFoundError("Announcement not found");
    }

    const effectivePublish =
      data.publishAt !== undefined ? data.publishAt : existing.publishAt;
    const effectiveExpires =
      data.expiresAt !== undefined ? data.expiresAt : existing.expiresAt;
    if (
      effectivePublish &&
      effectiveExpires &&
      effectiveExpires <= effectivePublish
    ) {
      throw new BadRequestError("Expiration time must be after publish time");
    }

    const updated = await tx.announcement.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.body !== undefined ? { body: data.body } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.audience !== undefined ? { audience: data.audience } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.pinned !== undefined ? { pinned: data.pinned } : {}),
        ...(data.publishAt !== undefined ? { publishAt: data.publishAt } : {}),
        ...(data.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "announcement.updated",
        targetType: "Announcement",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { status: updated.status, pinned: updated.pinned },
      },
      tx
    );

    return updated;
  });
}

export async function deleteAnnouncement(input: {
  actor: AuthUserContext;
  announcementId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.ANNOUNCEMENTS_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.announcement.findUnique({
      where: { id: input.announcementId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundError("Announcement not found");
    }

    await tx.announcement.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "announcement.deleted",
        targetType: "Announcement",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { title: existing.title },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

// ============================================================================
// Public Website Content Management
// ============================================================================

export async function listContentBlocksAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.CONTENT_MANAGE);
  const prisma = getPrisma();

  return prisma.publicContentBlock.findMany({
    orderBy: [{ section: "asc" }, { sortOrder: "asc" }, { key: "asc" }],
    select: {
      id: true,
      key: true,
      section: true,
      title: true,
      subtitle: true,
      body: true,
      dataJson: true,
      sortOrder: true,
      isPublished: true,
      updatedAt: true,
      updatedBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function createContentBlock(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CONTENT_MANAGE);
  const data = createContentBlockSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const block = await tx.publicContentBlock.create({
        data: {
          key: data.key,
          section: data.section,
          title: data.title,
          subtitle: data.subtitle ?? null,
          body: data.body ?? null,
          dataJson:
            data.dataJson !== undefined && data.dataJson !== null
              ? (data.dataJson as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          sortOrder: data.sortOrder,
          isPublished: data.isPublished,
          updatedById: input.actor.id,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "content_block.created",
          targetType: "PublicContentBlock",
          targetId: block.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: { key: block.key, section: block.section },
        },
        tx
      );

      return block;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError("A content block with this key already exists");
    }
    throw err;
  }
}

export async function updateContentBlock(input: {
  actor: AuthUserContext;
  blockId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CONTENT_MANAGE);
  const data = updateContentBlockSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.publicContentBlock.findUnique({
      where: { id: input.blockId },
      select: { id: true, key: true },
    });
    if (!existing) {
      throw new NotFoundError("Public content block not found");
    }

    const updated = await tx.publicContentBlock.update({
      where: { id: existing.id },
      data: {
        ...(data.section !== undefined ? { section: data.section } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.subtitle !== undefined ? { subtitle: data.subtitle } : {}),
        ...(data.body !== undefined ? { body: data.body } : {}),
        ...(data.dataJson !== undefined
          ? {
              dataJson:
                data.dataJson === null
                  ? Prisma.JsonNull
                  : (data.dataJson as Prisma.InputJsonValue),
            }
          : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.isPublished !== undefined
          ? { isPublished: data.isPublished }
          : {}),
        updatedById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "content_block.updated",
        targetType: "PublicContentBlock",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { key: updated.key, isPublished: updated.isPublished },
      },
      tx
    );

    return updated;
  });
}

export async function deleteContentBlock(input: {
  actor: AuthUserContext;
  blockId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CONTENT_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.publicContentBlock.findUnique({
      where: { id: input.blockId },
      select: { id: true, key: true },
    });
    if (!existing) {
      throw new NotFoundError("Public content block not found");
    }

    await tx.publicContentBlock.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "content_block.deleted",
        targetType: "PublicContentBlock",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { key: existing.key },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

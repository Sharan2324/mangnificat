import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import { ForbiddenError, NotFoundError } from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  canAccessClubCommunityAndGallery,
  hasPermission,
  hasRole,
  requirePermission,
} from "@/lib/permissions/policy";
import { getMediaStorageProvider } from "@/lib/storage";
import { recordAuditLog } from "./audit.service";

export async function uploadMediaAsset(input: {
  actor: AuthUserContext;
  buffer: Buffer;
  originalFilename: string;
  declaredMimeType?: string;
  altText?: string;
  isPublic?: boolean;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  if (!input.actor.roles.includes("ADMIN")) {
    throw new ForbiddenError(
      "Only administrators can upload media assets"
    );
  }
  requirePermission(input.actor, PERMISSIONS.MEDIA_UPLOAD);

  const storage = getMediaStorageProvider();
  const stored = await storage.save({
    buffer: input.buffer,
    originalFilename: input.originalFilename,
    declaredMimeType: input.declaredMimeType,
  });

  const prisma = getPrisma();
  try {
    return await prisma.$transaction(async (tx) => {
      const asset = await tx.mediaAsset.create({
        data: {
          storageProvider: stored.storageProvider,
          storageKey: stored.storageKey,
          originalFilename: stored.originalFilename,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          altText: input.altText ?? null,
          uploadedById: input.actor.id,
          isPublic: Boolean(input.isPublic),
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "media.uploaded",
          targetType: "MediaAsset",
          targetId: asset.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            isPublic: asset.isPublic,
          },
        },
        tx
      );

      return asset;
    });
  } catch (err) {
    // Prevent orphan files on disk if database persistence fails.
    await storage.delete(stored.storageKey).catch(() => undefined);
    throw err;
  }
}

export async function readMediaAssetContent(input: {
  actor: AuthUserContext | null;
  mediaId: string;
}) {
  const prisma = getPrisma();
  const asset = await prisma.mediaAsset.findUnique({
    where: { id: input.mediaId },
    include: {
      galleryItems: {
        select: { id: true, moderationStatus: true, submittedById: true },
      },
      memoryItems: {
        select: { id: true, moderationStatus: true, authorId: true },
      },
      events: {
        select: {
          id: true,
          publicationStatus: true,
          visibility: true,
        },
      },
    },
  });

  if (!asset || asset.deletedAt) {
    throw new NotFoundError("Media asset not found");
  }

  const isGalleryLinked = asset.galleryItems.length > 0;
  const isMemoryLinked = asset.memoryItems.length > 0;
  const hasPublishedPublicEventBanner = asset.events.some(
    (ev) => ev.publicationStatus === "PUBLISHED" && ev.visibility === "PUBLIC"
  );

  // Gallery and Memory media must NEVER be exposed publicly via /api/media/[id],
  // even if the underlying asset has isPublic: true. Only dedicated published
  // PUBLIC event banners are anonymously readable.
  const isPubliclyServableEventBanner =
    asset.isPublic &&
    !isGalleryLinked &&
    !isMemoryLinked &&
    hasPublishedPublicEventBanner;

  if (!isPubliclyServableEventBanner) {
    if (!input.actor) {
      throw new ForbiddenError("Authentication required to access this asset");
    }

    const isOwner = asset.uploadedById === input.actor.id;
    const isAdminOrGlobalReader =
      hasRole(input.actor, "ADMIN") ||
      hasPermission(input.actor, PERMISSIONS.MEDIA_READ_ALL);

    let isAuthorizedClubMediaReader = false;
    if (!isOwner && !isAdminOrGlobalReader && canAccessClubCommunityAndGallery(input.actor)) {
      const canReadApprovedGallery =
        isGalleryLinked &&
        asset.galleryItems.some(
          (g) => g.moderationStatus === "APPROVED" || g.submittedById === input.actor!.id
        );
      const canReadApprovedMemory =
        isMemoryLinked &&
        asset.memoryItems.some(
          (m) => m.moderationStatus === "APPROVED" || m.authorId === input.actor!.id
        );
      const canReadClubEventBanner = asset.events.some(
        (ev) => ev.publicationStatus === "PUBLISHED" && ev.visibility === "CLUB_ONLY"
      );

      isAuthorizedClubMediaReader =
        canReadApprovedGallery || canReadApprovedMemory || canReadClubEventBanner;
    }

    if (!isOwner && !isAdminOrGlobalReader && !isAuthorizedClubMediaReader) {
      throw new ForbiddenError("You do not have permission to access this asset");
    }
  }

  const buffer = await getMediaStorageProvider().read(asset.storageKey);
  return {
    asset,
    buffer,
    isPubliclyCacheable: isPubliclyServableEventBanner,
  };
}

export async function listMediaAssetsAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.MEDIA_READ_ALL);
  const prisma = getPrisma();
  return prisma.mediaAsset.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      originalFilename: true,
      mimeType: true,
      sizeBytes: true,
      altText: true,
      isPublic: true,
      createdAt: true,
      uploadedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });
}

import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import { BadRequestError, ConflictError } from "@/lib/errors/app-error";
import {
  CHRISTMAS_MEMBER_PHOTO_CATEGORY,
  CHRISTMAS_MEMBER_PHOTO_LIMIT,
} from "@/lib/festival/christmas-member-photos";
import { requireClubCommunityAndGalleryAccess } from "@/lib/permissions/policy";
import { getMediaStorageProvider } from "@/lib/storage";
import { recordAuditLog } from "./audit.service";
import type { AuthUserContext } from "@/lib/permissions/policy";

export async function submitChristmasMemberPhotos(input: {
  actor: AuthUserContext;
  files: Array<{
    buffer: Buffer;
    originalFilename: string;
    declaredMimeType?: string;
    title?: string;
  }>;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requireClubCommunityAndGalleryAccess(input.actor);
  if (input.files.length < 1 || input.files.length > CHRISTMAS_MEMBER_PHOTO_LIMIT) {
    throw new BadRequestError(`Choose between 1 and ${CHRISTMAS_MEMBER_PHOTO_LIMIT} photos`);
  }

  const storage = getMediaStorageProvider();
  const storedFiles = [] as Awaited<ReturnType<typeof storage.save>>[];
  try {
    for (const file of input.files) {
      const stored = await storage.save(file);
      storedFiles.push(stored);
      if (!stored.mimeType.startsWith("image/")) {
        throw new BadRequestError("Only image files can be added to the photo collection");
      }
    }

    const prisma = getPrisma();
    return await prisma.$transaction(async (tx) => {
      // Serialize submissions by account so concurrent uploads cannot exceed the limit.
      await tx.$queryRaw<Array<{ locked: boolean }>>`
        WITH member_photo_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${input.actor.id}, 0))
        )
        SELECT TRUE AS locked FROM member_photo_lock
      `;
      const currentCount = await tx.galleryItem.count({
        where: {
          submittedById: input.actor.id,
          category: CHRISTMAS_MEMBER_PHOTO_CATEGORY,
        },
      });
      if (currentCount + storedFiles.length > CHRISTMAS_MEMBER_PHOTO_LIMIT) {
        throw new ConflictError(
          `You can add up to ${CHRISTMAS_MEMBER_PHOTO_LIMIT} photos. You have already added ${currentCount}.`
        );
      }

      let createdCount = 0;
      for (const [index, stored] of storedFiles.entries()) {
        const title = input.files[index]?.title?.trim().slice(0, 120) || "Christmas photo";
        const asset = await tx.mediaAsset.create({
          data: {
            storageProvider: stored.storageProvider,
            storageKey: stored.storageKey,
            originalFilename: stored.originalFilename,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            altText: title,
            uploadedById: input.actor.id,
            isPublic: true,
          },
        });
        const item = await tx.galleryItem.create({
          data: {
            title,
            category: CHRISTMAS_MEMBER_PHOTO_CATEGORY,
            mediaAssetId: asset.id,
            submittedById: input.actor.id,
            moderationStatus: "APPROVED",
          },
        });
        await recordAuditLog(
          {
            actorUserId: input.actor.id,
            actorRole: input.actor.roles.join(","),
            action: "gallery.member_photo_uploaded",
            targetType: "GalleryItem",
            targetId: item.id,
            requestId: input.requestId,
            ipAddress: input.ipAddress,
            userAgent: input.userAgent,
            metadata: { mimeType: asset.mimeType, sizeBytes: asset.sizeBytes },
          },
          tx
        );
        createdCount += 1;
      }
      return { count: currentCount + createdCount };
    });
  } catch (error) {
    await Promise.all(storedFiles.map((file) => storage.delete(file.storageKey).catch(() => undefined)));
    throw error;
  }
}

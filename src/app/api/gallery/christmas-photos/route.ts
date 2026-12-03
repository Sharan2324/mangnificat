import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { BadRequestError } from "@/lib/errors/app-error";
import { getClientIp, okResponse, withApiHandler } from "@/lib/http/api-response";
import { CHRISTMAS_MEMBER_PHOTO_LIMIT } from "@/lib/festival/christmas-member-photos";
import { requireClubCommunityAndGalleryAccess } from "@/lib/permissions/policy";
import { getChristmasMemberPhotoCount, listChristmasMemberPhotos } from "@/server/services/public-site.service";
import { submitChristmasMemberPhotos } from "@/server/services/christmas-member-photos.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler("GET /api/gallery/christmas-photos", async (_req, { requestId }) => {
  const { user } = await requireAuthenticatedUser();
  requireClubCommunityAndGalleryAccess(user);
  const [items, count] = await Promise.all([
    listChristmasMemberPhotos(user),
    getChristmasMemberPhotoCount(user),
  ]);
  return okResponse({ items, count, limit: CHRISTMAS_MEMBER_PHOTO_LIMIT }, requestId, 200);
});

export const POST = withApiHandler("POST /api/gallery/christmas-photos", async (req, { requestId }) => {
  const { user } = await requireAuthenticatedUser();
  requireClubCommunityAndGalleryAccess(user);
  const env = getEnv();
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > env.MEDIA_MAX_FILE_BYTES * CHRISTMAS_MEMBER_PHOTO_LIMIT + 64 * 1024) {
    throw new BadRequestError("The selected photos are larger than the upload limit");
  }

  const formData = await req.formData();
  const files = formData.getAll("photos");
  if (files.length < 1 || files.length > CHRISTMAS_MEMBER_PHOTO_LIMIT || files.some((file) => !(file instanceof File))) {
    throw new BadRequestError(`Choose between 1 and ${CHRISTMAS_MEMBER_PHOTO_LIMIT} photos`);
  }
  const titles = formData.getAll("titles");
  if (titles.length !== files.length || titles.some((title) => typeof title !== "string" || title.length > 120)) {
    throw new BadRequestError("Add a valid optional title for each selected photo");
  }
  const uploads = await Promise.all(files.map(async (value, index) => {
    const file = value as File;
    if (file.size === 0) throw new BadRequestError("One of the selected photos is empty");
    if (file.size > env.MEDIA_MAX_FILE_BYTES) {
      throw new BadRequestError(`Each photo must be smaller than ${env.MEDIA_MAX_FILE_BYTES} bytes`);
    }
    if (!file.type.startsWith("image/")) throw new BadRequestError("Choose image files only");
    return {
      buffer: Buffer.from(await file.arrayBuffer()),
      originalFilename: file.name,
      declaredMimeType: file.type,
      title: (titles[index] as string).trim() || undefined,
    };
  }));

  const result = await submitChristmasMemberPhotos({
    actor: user,
    files: uploads,
    requestId,
    ipAddress: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  return okResponse({ count: result.count, limit: CHRISTMAS_MEMBER_PHOTO_LIMIT }, requestId, 201);
});

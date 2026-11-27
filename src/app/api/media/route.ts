import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { BadRequestError } from "@/lib/errors/app-error";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { uploadMediaAsset } from "@/server/services/media.service";

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export const POST = withApiHandler(
  "POST /api/media",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const env = getEnv();

    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (
        Number.isFinite(declaredLength) &&
        declaredLength > env.MEDIA_MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES
      ) {
        throw new BadRequestError(
          `Upload payload exceeds maximum allowed size of ${env.MEDIA_MAX_FILE_BYTES} bytes`
        );
      }
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new BadRequestError("Expected a multipart 'file' field");
    }

    if (file.size === 0) {
      throw new BadRequestError("Uploaded file is empty");
    }
    if (file.size > env.MEDIA_MAX_FILE_BYTES) {
      throw new BadRequestError(
        `File exceeds maximum allowed size of ${env.MEDIA_MAX_FILE_BYTES} bytes`
      );
    }

    const altTextRaw = formData.get("altText");
    const isPublicRaw = formData.get("isPublic");

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const asset = await uploadMediaAsset({
      actor: user,
      buffer,
      originalFilename: file.name,
      declaredMimeType: file.type || undefined,
      altText: typeof altTextRaw === "string" ? altTextRaw.slice(0, 240) : undefined,
      isPublic: isPublicRaw === "true",
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse(
      {
        asset: {
          id: asset.id,
          mimeType: asset.mimeType,
          sizeBytes: asset.sizeBytes,
          originalFilename: asset.originalFilename,
          isPublic: asset.isPublic,
          createdAt: asset.createdAt,
        },
      },
      requestId,
      201
    );
  }
);

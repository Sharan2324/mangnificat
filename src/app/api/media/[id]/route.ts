import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { withApiHandler } from "@/lib/http/api-response";
import { readMediaAssetContent } from "@/server/services/media.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/media/[id]",
  async (_req, { params, requestId }) => {
    const auth = await getCurrentAuthContext();
    const { id } = paramsSchema.parse(await params);
    const { asset, buffer, isPubliclyCacheable } = await readMediaAssetContent({
      actor: auth?.user ?? null,
      mediaId: id,
    });

    const isPdf = asset.mimeType === "application/pdf";
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": isPdf
          ? `attachment; filename="${asset.originalFilename}"`
          : `inline; filename="${asset.originalFilename}"`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isPubliclyCacheable
          ? "public, max-age=3600"
          : "private, no-store",
        "x-request-id": requestId,
      },
    });
  }
);

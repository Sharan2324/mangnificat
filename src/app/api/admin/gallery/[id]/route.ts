import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  deleteGalleryItem,
  updateGalleryItem,
} from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/gallery/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const itemId = parseUuidParam(id, "itemId");
    const body = await parseJsonBody(req);
    const item = await updateGalleryItem({
      actor: user,
      itemId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ item }, requestId, 200);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/gallery/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const itemId = parseUuidParam(id, "itemId");
    const result = await deleteGalleryItem({
      actor: user,
      itemId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

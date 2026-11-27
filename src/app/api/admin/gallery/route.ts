import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createGalleryItem,
  listGalleryAdmin,
} from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/gallery",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const items = await listGalleryAdmin(user);
    return okResponse({ items }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/gallery",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const item = await createGalleryItem({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ item }, requestId, 201);
  }
);

import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createContentBlock,
  listContentBlocksAdmin,
} from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/content",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const blocks = await listContentBlocksAdmin(user);
    return okResponse({ blocks }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/content",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const block = await createContentBlock({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ block }, requestId, 201);
  }
);

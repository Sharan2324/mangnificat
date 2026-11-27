import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createAnnouncement,
  listAnnouncementsAdmin,
} from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/announcements",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const announcements = await listAnnouncementsAdmin(user);
    return okResponse({ announcements }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/announcements",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const announcement = await createAnnouncement({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ announcement }, requestId, 201);
  }
);

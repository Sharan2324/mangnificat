import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  deleteAnnouncement,
  updateAnnouncement,
} from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/announcements/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const announcementId = parseUuidParam(id, "announcementId");
    const body = await parseJsonBody(req);
    const announcement = await updateAnnouncement({
      actor: user,
      announcementId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ announcement }, requestId, 200);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/announcements/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const announcementId = parseUuidParam(id, "announcementId");
    const result = await deleteAnnouncement({
      actor: user,
      announcementId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

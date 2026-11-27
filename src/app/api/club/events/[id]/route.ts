import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  getAssignedEventDetailForMember,
  updateAssignedEventForMember,
} from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/club/events/[id]",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const data = await getAssignedEventDetailForMember(user, eventId);
    return okResponse(data, requestId, 200);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/club/events/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const body = await parseJsonBody(req);
    const event = await updateAssignedEventForMember({
      actor: user,
      eventId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ event }, requestId, 200);
  }
);

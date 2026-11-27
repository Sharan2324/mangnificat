import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  deleteEvent,
  getAdminEventDetails,
  updateEvent,
} from "@/server/services/event.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/admin/events/[id]",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const event = await getAdminEventDetails(user, eventId);
    return okResponse({ event }, requestId, 200);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/events/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const body = await parseJsonBody(req);
    const event = await updateEvent({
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

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/events/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const result = await deleteEvent({
      actor: user,
      eventId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

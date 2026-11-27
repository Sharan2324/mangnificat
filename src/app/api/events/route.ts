import {
  getCurrentAuthContext,
  requireAuthenticatedUser,
} from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createEvent,
  listAccessibleEvents,
} from "@/server/services/event.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/events",
  async (_req, { requestId }) => {
    const auth = await getCurrentAuthContext();
    const events = await listAccessibleEvents(auth?.user ?? null);
    return okResponse({ events }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/events",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);

    const event = await createEvent({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse({ event }, requestId, 201);
  }
);

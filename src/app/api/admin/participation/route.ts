import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  createParticipationRecord,
  listParticipationRecordsAdmin,
} from "@/server/services/participation.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/participation",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const eventIdParam = url.searchParams.get("eventId");
    const userIdParam = url.searchParams.get("userId");

    const data = await listParticipationRecordsAdmin(user, {
      eventId: eventIdParam ? parseUuidParam(eventIdParam, "eventId") : undefined,
      userId: userIdParam ? parseUuidParam(userIdParam, "userId") : undefined,
    });
    return okResponse(data, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/participation",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const record = await createParticipationRecord({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ record }, requestId, 201);
  }
);

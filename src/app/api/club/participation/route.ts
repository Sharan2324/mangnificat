import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  createParticipationByClubMember,
  listParticipationForClubMember,
} from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/club/participation",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const eventIdRaw = url.searchParams.get("eventId");
    const data = await listParticipationForClubMember(user, {
      eventId: eventIdRaw ? parseUuidParam(eventIdRaw, "eventId") : undefined,
    });
    return okResponse(data, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/club/participation",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const record = await createParticipationByClubMember({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ record }, requestId, 201);
  }
);

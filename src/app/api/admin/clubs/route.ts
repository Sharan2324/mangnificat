import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createClub,
  listClubsAndMembersAdmin,
} from "@/server/services/club.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/clubs",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const data = await listClubsAndMembersAdmin(user);
    return okResponse(data, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/clubs",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const club = await createClub({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ club }, requestId, 201);
  }
);

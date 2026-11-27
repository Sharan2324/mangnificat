import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { checkInRegistrationByClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  "POST /api/club/check-in",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const registration = await checkInRegistrationByClubMember({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ registration }, requestId, 200);
  }
);

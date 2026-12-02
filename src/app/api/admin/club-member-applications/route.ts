import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  listClubMemberApplications,
  reviewClubMemberApplication,
} from "@/server/services/club-member-application.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/club-member-applications",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const applications = await listClubMemberApplications(user);
    return okResponse({ applications }, requestId, 200);
  }
);

export const PATCH = withApiHandler(
  "PATCH /api/admin/club-member-applications",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const result = await reviewClubMemberApplication({
      actor: user,
      payload: await parseJsonBody(req),
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

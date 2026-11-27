import { getClientIp, okResponse, withApiHandler } from "@/lib/http/api-response";
import { inspectInvitationToken } from "@/server/services/invitation.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/auth/invitations/validate",
  async (req, { requestId }) => {
    const url = new URL(req.url);
    const token = url.searchParams.get("token") ?? "";
    const invitation = await inspectInvitationToken(token, getClientIp(req));
    return okResponse({ invitation }, requestId, 200);
  }
);

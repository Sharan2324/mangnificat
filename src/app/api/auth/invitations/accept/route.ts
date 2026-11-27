import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { acceptInvitation } from "@/server/services/invitation.service";

export const POST = withApiHandler(
  "POST /api/auth/invitations/accept",
  async (req, { requestId }) => {
    const body = await parseJsonBody(req);
    const result = await acceptInvitation({
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 201);
  }
);

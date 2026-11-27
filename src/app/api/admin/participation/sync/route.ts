import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { syncCheckedInRegistrationsToParticipation } from "@/server/services/participation.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  "POST /api/admin/participation/sync",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const result = await syncCheckedInRegistrationsToParticipation({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

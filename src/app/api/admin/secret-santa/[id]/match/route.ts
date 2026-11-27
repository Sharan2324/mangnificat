import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { runSecretSantaMatching } from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/secret-santa/[id]/match",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const result = await runSecretSantaMatching({
      actor: user,
      campaignId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  listSecretSantaPairsAdmin,
  updateSecretSantaPairAdmin,
} from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/admin/secret-santa/[id]/pairs",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const result = await listSecretSantaPairsAdmin({
      actor: user,
      campaignId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/secret-santa/[id]/pairs",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const body = await parseJsonBody(req);
    const result = await updateSecretSantaPairAdmin({
      actor: user,
      campaignId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

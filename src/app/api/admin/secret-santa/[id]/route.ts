import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  getSecretSantaCampaignDetails,
  updateSecretSantaCampaign,
} from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/admin/secret-santa/[id]",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const campaign = await getSecretSantaCampaignDetails(user, campaignId);
    return okResponse({ campaign }, requestId, 200);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/secret-santa/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const body = await parseJsonBody(req);
    const campaign = await updateSecretSantaCampaign({
      actor: user,
      campaignId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ campaign }, requestId, 200);
  }
);

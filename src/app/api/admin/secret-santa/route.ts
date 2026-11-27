import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createSecretSantaCampaign,
  listSecretSantaCampaigns,
} from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/secret-santa",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const campaigns = await listSecretSantaCampaigns(user);
    return okResponse({ campaigns }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/secret-santa",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const campaign = await createSecretSantaCampaign({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ campaign }, requestId, 201);
  }
);

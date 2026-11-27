import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createTreasureHunt,
  listTreasureHuntsAdmin,
} from "@/server/services/treasure-hunt.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/treasure-hunt",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const hunts = await listTreasureHuntsAdmin(user);
    return okResponse({ hunts }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/treasure-hunt",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const hunt = await createTreasureHunt({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ hunt }, requestId, 201);
  }
);

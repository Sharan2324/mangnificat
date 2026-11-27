import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listMediaAssetsAdmin } from "@/server/services/media.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/media",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const assets = await listMediaAssetsAdmin(user);
    return okResponse({ assets }, requestId, 200);
  }
);

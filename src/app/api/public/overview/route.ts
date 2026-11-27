import { getCurrentAuthContext } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { getPublicHomepageSnapshot } from "@/server/services/public-site.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/public/overview",
  async (_req, { requestId }) => {
    const auth = await getCurrentAuthContext();
    const snapshot = await getPublicHomepageSnapshot(auth?.user ?? null);
    return okResponse(snapshot, requestId, 200);
  }
);

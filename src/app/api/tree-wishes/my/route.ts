import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getMyWishStatus } from "@/server/services/tree-wish.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/tree-wishes/my
 * Returns the authenticated user's wish status and eligibility.
 * Requires authentication.
 */
export const GET = withApiHandler(
  "GET /api/tree-wishes/my",
  async (_request, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const status = await getMyWishStatus(user);
    return okResponse(status, requestId);
  }
);

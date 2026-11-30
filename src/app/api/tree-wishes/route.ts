import { okResponse, parseJsonBody, getClientIp, withApiHandler } from "@/lib/http/api-response";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getPublicTreeWishes, submitTreeWish } from "@/server/services/tree-wish.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/tree-wishes
 * Public — returns all PUBLISHED tree wishes.
 * No authentication required.
 */
export const GET = withApiHandler("GET /api/tree-wishes", async (_request, { requestId }) => {
  const wishes = await getPublicTreeWishes();
  return okResponse(wishes, requestId);
});

/**
 * POST /api/tree-wishes
 * Submit a wish to the Christmas tree.
 * Requires: ADMIN or active organizing-club CLUB_MEMBER.
 */
export const POST = withApiHandler(
  "POST /api/tree-wishes",
  async (request, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(request);
    const ipAddress = getClientIp(request);
    const userAgent = request.headers.get("user-agent") ?? null;

    const wish = await submitTreeWish({
      actor: user,
      payload: body,
      requestId,
      ipAddress,
      userAgent,
    });

    return okResponse(wish, requestId, 201);
  }
);

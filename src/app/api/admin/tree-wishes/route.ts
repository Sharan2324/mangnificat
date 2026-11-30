import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { listAllTreeWishesAdmin } from "@/server/services/tree-wish.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/tree-wishes
 * List all tree wishes with full admin detail (including hidden wishes).
 * Requires ADMIN role.
 */
export const GET = withApiHandler(
  "GET /api/admin/tree-wishes",
  async (_request, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const wishes = await listAllTreeWishesAdmin(user);
    return okResponse(wishes, requestId);
  }
);

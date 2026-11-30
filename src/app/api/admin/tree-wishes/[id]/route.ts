import { getClientIp, okResponse, parseJsonBody, withApiHandler } from "@/lib/http/api-response";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { moderateTreeWish } from "@/server/services/tree-wish.service";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/tree-wishes/[id]
 * Moderate a tree wish (publish or hide).
 * Requires ADMIN role.
 */
export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/tree-wishes/[id]",
  async (request, context) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const ipAddress = getClientIp(request);
    const userAgent = request.headers.get("user-agent") ?? null;

    const updated = await moderateTreeWish({
      actor: user,
      wishId: id,
      payload: body,
      requestId: context.requestId,
      ipAddress,
      userAgent,
    });

    return okResponse(updated, context.requestId);
  }
);

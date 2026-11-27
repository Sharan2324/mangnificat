import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { queryAuditLogsAdmin } from "@/server/services/audit-query.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/audit-logs",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? undefined;
    const targetType = url.searchParams.get("targetType") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;
    const limitRaw = url.searchParams.get("limit");
    const limit = limitRaw ? Number(limitRaw) : undefined;

    const result = await queryAuditLogsAdmin(user, {
      action,
      targetType,
      search,
      limit: Number.isFinite(limit) ? limit : undefined,
    });

    return okResponse(result, requestId, 200);
  }
);

import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { getAdminDashboardOverview } from "@/server/services/admin-dashboard.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/dashboard",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const overview = await getAdminDashboardOverview(user);
    return okResponse({ overview }, requestId, 200);
  }
);

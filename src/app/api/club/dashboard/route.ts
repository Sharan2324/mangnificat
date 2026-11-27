import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { getClubMemberDashboard } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler("GET /api/club/dashboard", async (_req, { requestId }) => {
  const { user } = await requireAuthenticatedUser();
  const overview = await getClubMemberDashboard(user);
  return okResponse({ overview }, requestId, 200);
});

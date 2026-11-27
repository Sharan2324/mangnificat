import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listMyClubActivityHistory } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/club/activity",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const logs = await listMyClubActivityHistory(user);
    return okResponse({ logs }, requestId, 200);
  }
);

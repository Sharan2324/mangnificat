import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listInternalAnnouncementsForClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/club/announcements",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const announcements = await listInternalAnnouncementsForClubMember(user);
    return okResponse({ announcements }, requestId, 200);
  }
);

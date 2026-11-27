import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listPublicAnnouncements } from "@/server/services/public-site.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/public/announcements",
  async (_req, { requestId }) => {
    const announcements = await listPublicAnnouncements();
    return okResponse({ announcements }, requestId, 200);
  }
);

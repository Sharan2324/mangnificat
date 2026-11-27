import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listAssignedEventsForMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler("GET /api/club/events", async (_req, { requestId }) => {
  const { user } = await requireAuthenticatedUser();
  const data = await listAssignedEventsForMember(user);
  return okResponse(data, requestId, 200);
});

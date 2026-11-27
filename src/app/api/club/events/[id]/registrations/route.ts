import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import {
  parseUuidParam,
  registrationStatusSchema,
} from "@/lib/validation/admin-schemas";
import { listRegistrationsForClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/club/events/[id]/registrations",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const url = new URL(req.url);
    const rawStatus = url.searchParams.get("status");
    const status = rawStatus ? registrationStatusSchema.parse(rawStatus) : undefined;
    const search = url.searchParams.get("search") ?? undefined;
    const registrations = await listRegistrationsForClubMember(user, eventId, {
      status,
      search,
    });
    return okResponse({ registrations }, requestId, 200);
  }
);

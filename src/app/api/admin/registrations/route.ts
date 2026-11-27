import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  adminUpdateRegistration,
  listAdminRegistrations,
} from "@/server/services/event.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/registrations",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const eventIdParam = url.searchParams.get("eventId");
    const statusParam = url.searchParams.get("status") ?? undefined;
    const searchParam = url.searchParams.get("search") ?? undefined;

    const registrations = await listAdminRegistrations(user, {
      eventId: eventIdParam ? parseUuidParam(eventIdParam, "eventId") : undefined,
      status: statusParam,
      search: searchParam,
    });
    return okResponse({ registrations }, requestId, 200);
  }
);

export const PATCH = withApiHandler(
  "PATCH /api/admin/registrations",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const registration = await adminUpdateRegistration({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ registration }, requestId, 200);
  }
);

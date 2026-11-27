import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  createScheduleItem,
  listScheduleItemsAdmin,
} from "@/server/services/schedule.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/schedule",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const eventIdParam = url.searchParams.get("eventId");
    const publishedParam = url.searchParams.get("isPublished");

    const items = await listScheduleItemsAdmin(user, {
      eventId: eventIdParam ? parseUuidParam(eventIdParam, "eventId") : undefined,
      isPublished:
        publishedParam === "true"
          ? true
          : publishedParam === "false"
            ? false
            : undefined,
    });
    return okResponse({ items }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/schedule",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const item = await createScheduleItem({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ item }, requestId, 201);
  }
);

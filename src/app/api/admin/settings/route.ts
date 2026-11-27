import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  listPlatformSettingsAdmin,
  upsertPlatformSettingAdmin,
} from "@/server/services/settings.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/settings",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const settings = await listPlatformSettingsAdmin(user);
    return okResponse({ settings }, requestId, 200);
  }
);

export const PUT = withApiHandler(
  "PUT /api/admin/settings",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const setting = await upsertPlatformSettingAdmin({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ setting }, requestId, 200);
  }
);

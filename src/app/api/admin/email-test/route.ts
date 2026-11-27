import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { adminTestEmailSchema } from "@/lib/validation/admin-schemas";
import { sendAdminTestEmail } from "@/server/services/email.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  "POST /api/admin/email-test",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const parsed = adminTestEmailSchema.parse(body);

    const result = await sendAdminTestEmail({
      actor: user,
      recipientEmail: parsed.recipientEmail,
      templateType: parsed.templateType,
      eventId: parsed.eventId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse(result, requestId, 200);
  }
);

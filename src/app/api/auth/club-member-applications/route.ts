import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { submitClubMemberApplication } from "@/server/services/club-member-application.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler(
  "POST /api/auth/club-member-applications",
  async (req, { requestId }) => {
    await submitClubMemberApplication({
      payload: await parseJsonBody(req),
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(
      { message: "If eligible, your application is now awaiting admin review." },
      requestId,
      202
    );
  }
);

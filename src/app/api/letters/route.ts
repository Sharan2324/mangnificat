import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  listPublicApprovedLetters,
  submitUnsentLetter,
} from "@/server/services/letter.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/letters",
  async (_req, { requestId }) => {
    const letters = await listPublicApprovedLetters();
    return okResponse({ letters }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/letters",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);

    const letter = await submitUnsentLetter({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse({ letter }, requestId, 201);
  }
);

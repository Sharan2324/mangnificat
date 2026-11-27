import { setSessionCookie } from "@/lib/auth/cookies";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { loginSchema } from "@/lib/validation/schemas";
import { loginWithPassword } from "@/server/services/auth.service";

export const POST = withApiHandler("POST /api/auth/login", async (req, { requestId }) => {
  const body = await parseJsonBody(req);
  const parsed = loginSchema.parse(body);

  const result = await loginWithPassword({
    email: parsed.email,
    password: parsed.password,
    ipAddress: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
    requestId,
  });

  const response = okResponse({ user: result.user }, requestId, 200);
  setSessionCookie(response, result.rawToken, result.expiresAt);
  return response;
});

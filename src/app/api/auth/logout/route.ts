import {
  clearSessionCookie,
  getSessionCookieFromHeaders,
} from "@/lib/auth/cookies";
import { getCurrentAuthContext } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { logoutSession } from "@/server/services/auth.service";

export const POST = withApiHandler("POST /api/auth/logout", async (req, { requestId }) => {
  const rawToken = await getSessionCookieFromHeaders();
  const auth = await getCurrentAuthContext();

  await logoutSession({
    rawToken,
    actor: auth?.user ?? null,
    requestId,
    ipAddress: getClientIp(req),
    userAgent: req.headers.get("user-agent"),
  });

  const response = okResponse(
    { signedOut: true, signedOutUserId: auth?.user.id ?? null },
    requestId,
    200
  );
  clearSessionCookie(response);
  return response;
});

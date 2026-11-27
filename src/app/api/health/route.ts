import { checkDatabaseHealth } from "@/lib/db/prisma";
import { okResponse, withApiHandler } from "@/lib/http/api-response";

export const dynamic = "force-dynamic";

export const GET = withApiHandler("GET /api/health", async (_req, { requestId }) => {
  const db = await checkDatabaseHealth();
  return okResponse(
    {
      status: db.connected ? "ok" : "degraded",
      database: db,
      timestamp: new Date().toISOString(),
    },
    requestId,
    db.connected ? 200 : 503
  );
});

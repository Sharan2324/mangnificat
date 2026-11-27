import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  createTreasureHuntClue,
  deleteTreasureHuntClue,
  updateTreasureHuntClue,
} from "@/server/services/treasure-hunt.service";

export const dynamic = "force-dynamic";

const cluePatchBodySchema = z
  .object({ clueId: z.string().uuid() })
  .passthrough();

const clueDeleteSchema = z.object({ clueId: z.string().uuid() });

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/treasure-hunt/[id]/clues",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const huntId = parseUuidParam(id, "huntId");
    const body = await parseJsonBody(req);
    const clue = await createTreasureHuntClue({
      actor: user,
      huntId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ clue }, requestId, 201);
  }
);

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/treasure-hunt/[id]/clues",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const huntId = parseUuidParam(id, "huntId");
    const raw = cluePatchBodySchema.parse(await parseJsonBody(req));
    const clue = await updateTreasureHuntClue({
      actor: user,
      huntId,
      clueId: raw.clueId,
      payload: raw,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ clue }, requestId, 200);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/treasure-hunt/[id]/clues",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const huntId = parseUuidParam(id, "huntId");
    const body = clueDeleteSchema.parse(await parseJsonBody(req));
    const result = await deleteTreasureHuntClue({
      actor: user,
      huntId,
      clueId: body.clueId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);

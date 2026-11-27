import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { redactSensitiveData } from "@/lib/logging/logger";

export interface AuditLogInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

type DbLike = Pick<ReturnType<typeof getPrisma>, "auditLog">;

export async function recordAuditLog(
  input: AuditLogInput,
  db?: DbLike
): Promise<void> {
  const client = db ?? getPrisma();
  const safeMetadata = input.metadata
    ? (redactSensitiveData(input.metadata) as Prisma.InputJsonValue)
    : Prisma.JsonNull;

  await client.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      requestId: input.requestId ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent?.slice(0, 512) ?? null,
      metadata: safeMetadata,
    },
  });
}

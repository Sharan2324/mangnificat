import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { redactSensitiveData } from "@/lib/logging/logger";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";

export async function queryAuditLogsAdmin(
  actor: AuthUserContext,
  filters?: {
    action?: string;
    targetType?: string;
    search?: string;
    limit?: number;
  }
) {
  requirePermission(actor, PERMISSIONS.AUDIT_READ);
  const prisma = getPrisma();

  const limit = Math.min(Math.max(filters?.limit ?? 100, 1), 250);
  const where: Prisma.AuditLogWhereInput = {};

  if (filters?.action) {
    where.action = { contains: filters.action, mode: "insensitive" };
  }
  if (filters?.targetType) {
    where.targetType = filters.targetType;
  }
  if (filters?.search) {
    const term = filters.search.trim();
    if (term.length > 0) {
      where.OR = [
        { action: { contains: term, mode: "insensitive" } },
        { targetType: { contains: term, mode: "insensitive" } },
        { targetId: { contains: term, mode: "insensitive" } },
        { requestId: { contains: term, mode: "insensitive" } },
        { actor: { email: { contains: term, mode: "insensitive" } } },
        { actor: { name: { contains: term, mode: "insensitive" } } },
      ];
    }
  }

  const [logs, targetTypes] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        actorUserId: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        requestId: true,
        metadata: true,
        createdAt: true,
        actor: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
    prisma.auditLog.findMany({
      distinct: ["targetType"],
      select: { targetType: true },
      orderBy: { targetType: "asc" },
    }),
  ]);

  return {
    logs: logs.map((entry) => ({
      ...entry,
      metadata: entry.metadata ? redactSensitiveData(entry.metadata) : null,
    })),
    targetTypes: targetTypes.map((t) => t.targetType),
  };
}

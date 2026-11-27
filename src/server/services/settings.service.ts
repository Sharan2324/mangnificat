import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";
import { upsertPlatformSettingSchema } from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

export async function listPlatformSettingsAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.SETTINGS_READ);
  const prisma = getPrisma();
  return prisma.platformSetting.findMany({
    orderBy: [{ category: "asc" }, { key: "asc" }],
    select: {
      key: true,
      value: true,
      category: true,
      isPublic: true,
      description: true,
      updatedAt: true,
      updatedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });
}

export async function upsertPlatformSettingAdmin(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SETTINGS_MANAGE);
  const data = upsertPlatformSettingSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const setting = await tx.platformSetting.upsert({
      where: { key: data.key },
      create: {
        key: data.key,
        category: data.category,
        isPublic: data.isPublic,
        description: data.description ?? null,
        value: data.value as Prisma.InputJsonValue,
        updatedById: input.actor.id,
      },
      update: {
        category: data.category,
        isPublic: data.isPublic,
        description: data.description ?? null,
        value: data.value as Prisma.InputJsonValue,
        updatedById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "setting.upserted",
        targetType: "PlatformSetting",
        targetId: setting.key,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          category: setting.category,
          isPublic: setting.isPublic,
        },
      },
      tx
    );

    return setting;
  });
}

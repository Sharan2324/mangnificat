import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { BadRequestError, ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  createParticipationRecordSchema,
  syncParticipationSchema,
  updateParticipationRecordSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

export async function listParticipationRecordsAdmin(
  actor: AuthUserContext,
  filters?: { eventId?: string; userId?: string }
) {
  requirePermission(actor, PERMISSIONS.PARTICIPATION_READ);
  const prisma = getPrisma();

  const where: Prisma.ParticipationRecordWhereInput = {};
  if (filters?.eventId) where.eventId = filters.eventId;
  if (filters?.userId) where.userId = filters.userId;

  const [records, totalsByUser] = await Promise.all([
    prisma.participationRecord.findMany({
      where,
      orderBy: { recordedAt: "desc" },
      take: 250,
      select: {
        id: true,
        userId: true,
        eventId: true,
        activityType: true,
        status: true,
        points: true,
        remarks: true,
        recordedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            studentIdentifier: true,
            department: true,
          },
        },
        event: {
          select: { id: true, title: true, slug: true },
        },
        recordedBy: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.participationRecord.groupBy({
      by: ["userId"],
      _sum: { points: true },
      _count: { _all: true },
      orderBy: { _sum: { points: "desc" } },
      take: 25,
    }),
  ]);

  const userIds = totalsByUser.map((t) => t.userId);
  const leaderboardUsers =
    userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true, department: true },
        })
      : [];
  const userMap = new Map(leaderboardUsers.map((u) => [u.id, u]));

  const summary = totalsByUser.map((row) => ({
    userId: row.userId,
    user: userMap.get(row.userId) ?? null,
    totalPoints: row._sum.points ?? 0,
    activityCount: row._count._all,
  }));

  return { records, summary };
}

export async function createParticipationRecord(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.PARTICIPATION_UPDATE);
  const data = createParticipationRecordSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: data.userId },
        select: { id: true },
      });
      if (!user) {
        throw new BadRequestError("Target participant user does not exist");
      }

      if (data.eventId) {
        const event = await tx.event.findUnique({
          where: { id: data.eventId },
          select: { id: true },
        });
        if (!event) {
          throw new BadRequestError("Linked event does not exist");
        }
      }

      const record = await tx.participationRecord.create({
        data: {
          userId: data.userId,
          eventId: data.eventId ?? null,
          activityType: data.activityType,
          status: data.status,
          points: data.points,
          remarks: data.remarks ?? null,
          recordedById: input.actor.id,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "participation.created",
          targetType: "ParticipationRecord",
          targetId: record.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            userId: record.userId,
            eventId: record.eventId,
            status: record.status,
            points: record.points,
          },
        },
        tx
      );

      return record;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError(
        "Participation record already exists for this attendee and activity"
      );
    }
    throw err;
  }
}

export async function updateParticipationRecord(input: {
  actor: AuthUserContext;
  recordId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.PARTICIPATION_UPDATE);
  const data = updateParticipationRecordSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.participationRecord.findUnique({
        where: { id: input.recordId },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundError("Participation record not found");
      }

      const updated = await tx.participationRecord.update({
        where: { id: existing.id },
        data: {
          ...(data.activityType !== undefined
            ? { activityType: data.activityType }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.points !== undefined ? { points: data.points } : {}),
          ...(data.remarks !== undefined ? { remarks: data.remarks } : {}),
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "participation.updated",
          targetType: "ParticipationRecord",
          targetId: updated.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: { status: updated.status, points: updated.points },
        },
        tx
      );

      return updated;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError(
        "Participation record already exists for this attendee and activity"
      );
    }
    throw err;
  }
}

export async function deleteParticipationRecord(input: {
  actor: AuthUserContext;
  recordId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.PARTICIPATION_UPDATE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.participationRecord.findUnique({
      where: { id: input.recordId },
      select: { id: true, userId: true },
    });
    if (!existing) {
      throw new NotFoundError("Participation record not found");
    }

    await tx.participationRecord.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "participation.deleted",
        targetType: "ParticipationRecord",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { userId: existing.userId },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function syncCheckedInRegistrationsToParticipation(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.PARTICIPATION_UPDATE);
  const data = syncParticipationSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const lockedEvents = await tx.$queryRaw<Array<{ id: string; title: string }>>`
      SELECT "id", "title"
      FROM "Event"
      WHERE "id" = ${data.eventId}::uuid
      FOR UPDATE
    `;
    const event = lockedEvents[0];
    if (!event) {
      throw new NotFoundError("Event not found");
    }

    const checkedInRegs = await tx.eventRegistration.findMany({
      where: {
        eventId: event.id,
        checkedInAt: { not: null },
        status: "CONFIRMED",
      },
      select: { userId: true },
    });

    const existingRecords = await tx.participationRecord.findMany({
      where: { eventId: event.id },
      select: { userId: true },
    });
    const alreadyRecorded = new Set(existingRecords.map((r) => r.userId));

    const toCreate = Array.from(
      new Set(
        checkedInRegs
          .map((r) => r.userId)
          .filter((uid) => !alreadyRecorded.has(uid))
      )
    );

    let createdCount = 0;
    if (toCreate.length > 0) {
      const result = await tx.participationRecord.createMany({
        data: toCreate.map((userId) => ({
          userId,
          eventId: event.id,
          activityType: `event:${event.title}`,
          status: "ATTENDED",
          points: data.points,
          remarks: "Synced from event check-in",
          recordedById: input.actor.id,
        })),
        skipDuplicates: true,
      });
      createdCount = result.count;
    }

    const skippedCount = checkedInRegs.length - createdCount;

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "participation.synced",
        targetType: "Event",
        targetId: event.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          createdCount,
          skippedCount,
          points: data.points,
        },
      },
      tx
    );

    return {
      createdCount,
      skippedCount,
    };
  });
}

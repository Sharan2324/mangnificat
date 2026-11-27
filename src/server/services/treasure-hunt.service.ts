import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { hashSecretToken } from "@/lib/auth/crypto";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  createTreasureHuntClueSchema,
  createTreasureHuntSchema,
  marshalVerifyClueSchema,
  updateTreasureHuntClueSchema,
  updateTreasureHuntSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

// Intentionally omits answerHash so answer secrets are never leaked back to UI/API.
const SAFE_CLUE_SELECT = {
  id: true,
  huntId: true,
  orderIndex: true,
  title: true,
  prompt: true,
  hint: true,
  clueType: true,
  points: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function normalizeClueAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export async function listTreasureHuntsAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const prisma = getPrisma();

  return prisma.treasureHuntConfig.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      participationMode: true,
      isActive: true,
      startsAt: true,
      endsAt: true,
      maxTeamSize: true,
      createdAt: true,
      _count: {
        select: { clues: true, participants: true, teams: true, submissions: true },
      },
    },
  });
}

export async function getTreasureHuntDetailsAdmin(
  actor: AuthUserContext,
  huntId: string
) {
  requirePermission(actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const prisma = getPrisma();

  const hunt = await prisma.treasureHuntConfig.findUnique({
    where: { id: huntId },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      participationMode: true,
      isActive: true,
      startsAt: true,
      endsAt: true,
      maxTeamSize: true,
      clues: {
        orderBy: { orderIndex: "asc" },
        select: SAFE_CLUE_SELECT,
      },
      teams: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          captain: { select: { id: true, name: true, email: true } },
          _count: { select: { participants: true } },
        },
      },
      participants: {
        orderBy: [{ score: "desc" }, { joinedAt: "asc" }],
        select: {
          id: true,
          score: true,
          joinedAt: true,
          teamId: true,
          user: {
            select: { id: true, name: true, email: true, studentIdentifier: true },
          },
          team: { select: { id: true, name: true } },
          progress: {
            select: {
              clueId: true,
              status: true,
              attempts: true,
              solvedAt: true,
            },
          },
        },
      },
      submissions: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          clueId: true,
          isCorrect: true,
          createdAt: true,
          clue: { select: { orderIndex: true, title: true } },
          participant: {
            select: {
              id: true,
              user: { select: { name: true, email: true } },
            },
          },
          team: { select: { id: true, name: true } },
          verifiedBy: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!hunt) {
    throw new NotFoundError("Treasure Hunt configuration not found");
  }
  return hunt;
}

export async function createTreasureHunt(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const data = createTreasureHuntSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const hunt = await tx.treasureHuntConfig.create({
        data: {
          slug: data.slug,
          title: data.title,
          description: data.description,
          participationMode: data.participationMode,
          isActive: data.isActive,
          startsAt: data.startsAt ?? null,
          endsAt: data.endsAt ?? null,
          maxTeamSize: data.maxTeamSize,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "treasure_hunt.created",
          targetType: "TreasureHuntConfig",
          targetId: hunt.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: { slug: hunt.slug, participationMode: hunt.participationMode },
        },
        tx
      );

      return hunt;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError("A Treasure Hunt with this slug already exists");
    }
    throw err;
  }
}

export async function updateTreasureHunt(input: {
  actor: AuthUserContext;
  huntId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const data = updateTreasureHuntSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.treasureHuntConfig.findUnique({
      where: { id: input.huntId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("Treasure Hunt not found");
    }

    const updated = await tx.treasureHuntConfig.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.participationMode !== undefined
          ? { participationMode: data.participationMode }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.startsAt !== undefined ? { startsAt: data.startsAt } : {}),
        ...(data.endsAt !== undefined ? { endsAt: data.endsAt } : {}),
        ...(data.maxTeamSize !== undefined ? { maxTeamSize: data.maxTeamSize } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "treasure_hunt.updated",
        targetType: "TreasureHuntConfig",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          isActive: updated.isActive,
          participationMode: updated.participationMode,
        },
      },
      tx
    );

    return updated;
  });
}

export async function createTreasureHuntClue(input: {
  actor: AuthUserContext;
  huntId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const data = createTreasureHuntClueSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const hunt = await tx.treasureHuntConfig.findUnique({
        where: { id: input.huntId },
        select: { id: true },
      });
      if (!hunt) {
        throw new NotFoundError("Treasure Hunt not found");
      }

      const answerHash = hashSecretToken(
        normalizeClueAnswer(data.answer),
        "clue"
      );

      const clue = await tx.treasureHuntClue.create({
        data: {
          huntId: hunt.id,
          orderIndex: data.orderIndex,
          title: data.title,
          prompt: data.prompt,
          hint: data.hint ?? null,
          clueType: data.clueType,
          answerHash,
          points: data.points,
          isActive: data.isActive,
        },
        select: SAFE_CLUE_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "treasure_hunt.clue_created",
          targetType: "TreasureHuntClue",
          targetId: clue.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            huntId: hunt.id,
            orderIndex: clue.orderIndex,
            clueType: clue.clueType,
          },
        },
        tx
      );

      return clue;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError(
        `Clue order index ${data.orderIndex} already exists for this Treasure Hunt`
      );
    }
    throw err;
  }
}

export async function updateTreasureHuntClue(input: {
  actor: AuthUserContext;
  huntId: string;
  clueId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const data = updateTreasureHuntClueSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.treasureHuntClue.findFirst({
        where: { id: input.clueId, huntId: input.huntId },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundError("Clue not found for this Treasure Hunt");
      }

      const clue = await tx.treasureHuntClue.update({
        where: { id: existing.id },
        data: {
          ...(data.orderIndex !== undefined ? { orderIndex: data.orderIndex } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.prompt !== undefined ? { prompt: data.prompt } : {}),
          ...(data.hint !== undefined ? { hint: data.hint } : {}),
          ...(data.clueType !== undefined ? { clueType: data.clueType } : {}),
          ...(data.points !== undefined ? { points: data.points } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.answer !== undefined
            ? { answerHash: hashSecretToken(normalizeClueAnswer(data.answer), "clue") }
            : {}),
        },
        select: SAFE_CLUE_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "treasure_hunt.clue_updated",
          targetType: "TreasureHuntClue",
          targetId: clue.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            huntId: input.huntId,
            answerUpdated: data.answer !== undefined,
          },
        },
        tx
      );

      return clue;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError("Another clue already uses that order index");
    }
    throw err;
  }
}

export async function deleteTreasureHuntClue(input: {
  actor: AuthUserContext;
  huntId: string;
  clueId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.treasureHuntClue.findFirst({
      where: { id: input.clueId, huntId: input.huntId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundError("Clue not found for this Treasure Hunt");
    }

    await tx.treasureHuntClue.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "treasure_hunt.clue_deleted",
        targetType: "TreasureHuntClue",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { huntId: input.huntId, title: existing.title },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function marshalVerifyClue(input: {
  actor: AuthUserContext;
  huntId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.TREASURE_HUNT_MANAGE);
  const data = marshalVerifyClueSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    // Lock parent TreasureHuntParticipant row to serialize concurrent verifications
    // and guarantee clue points can only be awarded strictly once.
    const [lockedParticipants, clue] = await Promise.all([
      tx.$queryRaw<Array<{ id: string; teamId: string | null }>>`
        SELECT "id", "teamId"
        FROM "TreasureHuntParticipant"
        WHERE "id" = ${data.participantId}::uuid AND "huntId" = ${input.huntId}::uuid
        FOR UPDATE
      `,
      tx.treasureHuntClue.findFirst({
        where: { id: data.clueId, huntId: input.huntId },
        select: { id: true, points: true },
      }),
    ]);
    const participant = lockedParticipants[0];

    if (!clue) {
      throw new BadRequestError("Clue does not belong to this Treasure Hunt");
    }
    if (!participant) {
      throw new BadRequestError(
        "Participant is not enrolled in this Treasure Hunt"
      );
    }

    const existingProgress = await tx.treasureHuntProgress.findUnique({
      where: {
        clueId_participantId: {
          clueId: clue.id,
          participantId: participant.id,
        },
      },
    });

    await tx.treasureHuntSubmission.create({
      data: {
        huntId: input.huntId,
        clueId: clue.id,
        participantId: participant.id,
        teamId: participant.teamId,
        submittedHash: null,
        isCorrect: data.isCorrect,
        verifiedById: input.actor.id,
      },
    });

    let pointsAwarded = 0;
    if (data.isCorrect) {
      if (!existingProgress) {
        await tx.treasureHuntProgress.create({
          data: {
            huntId: input.huntId,
            clueId: clue.id,
            participantId: participant.id,
            status: "SOLVED",
            attempts: 1,
            solvedAt: new Date(),
          },
        });
        await tx.treasureHuntParticipant.update({
          where: { id: participant.id },
          data: { score: { increment: clue.points } },
        });
        pointsAwarded = clue.points;
      } else if (existingProgress.status !== "SOLVED") {
        const claimed = await tx.treasureHuntProgress.updateMany({
          where: {
            id: existingProgress.id,
            status: { not: "SOLVED" },
          },
          data: {
            status: "SOLVED",
            attempts: { increment: 1 },
            solvedAt: new Date(),
          },
        });
        if (claimed.count === 1) {
          await tx.treasureHuntParticipant.update({
            where: { id: participant.id },
            data: { score: { increment: clue.points } },
          });
          pointsAwarded = clue.points;
        }
      }
    } else {
      await tx.treasureHuntProgress.upsert({
        where: {
          clueId_participantId: {
            clueId: clue.id,
            participantId: participant.id,
          },
        },
        create: {
          huntId: input.huntId,
          clueId: clue.id,
          participantId: participant.id,
          status: "UNLOCKED",
          attempts: 1,
        },
        update: {
          attempts: { increment: 1 },
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "treasure_hunt.marshal_verified",
        targetType: "TreasureHuntParticipant",
        targetId: participant.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          huntId: input.huntId,
          clueId: clue.id,
          isCorrect: data.isCorrect,
          pointsAwarded,
        },
      },
      tx
    );

    return {
      clueId: clue.id,
      participantId: participant.id,
      isCorrect: data.isCorrect,
      pointsAwarded,
    };
  });
}

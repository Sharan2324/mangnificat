import "server-only";
import { hashSecretToken } from "@/lib/auth/crypto";
import { enforceRateLimit } from "@/lib/auth/rate-limit";
import { getPrisma } from "@/lib/db/prisma";
import { NotFoundError } from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  createUnsentLetterSchema,
  moderateUnsentLetterSchema,
} from "@/lib/validation/schemas";
import { recordAuditLog } from "./audit.service";

export interface PublicUnsentLetterDto {
  id: string;
  recipientLabel: string;
  title: string | null;
  body: string;
  moodTag: string | null;
  publishedAt: Date | null;
}

export async function submitUnsentLetter(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ id: string; moderationStatus: string; createdAt: Date }> {
  requirePermission(input.actor, PERMISSIONS.LETTERS_SUBMIT);

  await enforceRateLimit({
    key: `letters:submit:${input.actor.id}`,
    maxAttempts: 5,
    windowSeconds: 3600,
    message: "You have reached the hourly limit for Unsent Letter submissions.",
  });

  const data = createUnsentLetterSchema.parse(input.payload);
  const prisma = getPrisma();
  const submissionIpHash = input.ipAddress
    ? hashSecretToken(input.ipAddress, "ip")
    : null;

  const letter = await prisma.unsentLetter.create({
    data: {
      authorId: input.actor.id,
      recipientLabel: data.recipientLabel,
      title: data.title ?? null,
      body: data.body,
      moodTag: data.moodTag ?? null,
      moderationStatus: "PENDING",
      submissionIpHash,
    },
  });

  await recordAuditLog({
    actorUserId: input.actor.id,
    actorRole: input.actor.roles.join(","),
    action: "letter.submitted",
    targetType: "UnsentLetter",
    targetId: letter.id,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  return {
    id: letter.id,
    moderationStatus: letter.moderationStatus,
    createdAt: letter.createdAt,
  };
}

export async function listPublicApprovedLetters(): Promise<
  PublicUnsentLetterDto[]
> {
  const prisma = getPrisma();
  return prisma.unsentLetter.findMany({
    where: {
      moderationStatus: "APPROVED",
      publishedAt: { not: null },
    },
    orderBy: { publishedAt: "desc" },
    take: 100,
    select: {
      id: true,
      recipientLabel: true,
      title: true,
      body: true,
      moodTag: true,
      publishedAt: true,
    },
  });
}

export async function listLettersForModeration(
  actor: AuthUserContext,
  filters?: { status?: "PENDING" | "APPROVED" | "REJECTED" }
) {
  requirePermission(actor, PERMISSIONS.LETTERS_MODERATE);
  const prisma = getPrisma();
  return prisma.unsentLetter.findMany({
    where: filters?.status ? { moderationStatus: filters.status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      recipientLabel: true,
      title: true,
      body: true,
      moodTag: true,
      moderationStatus: true,
      moderatedAt: true,
      moderationNotes: true,
      publishedAt: true,
      createdAt: true,
      author: {
        select: {
          id: true,
          name: true,
          email: true,
          studentIdentifier: true,
        },
      },
      moderatedBy: {
        select: { id: true, name: true },
      },
    },
  });
}

export async function moderateUnsentLetter(input: {
  actor: AuthUserContext;
  letterId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.LETTERS_MODERATE);
  const data = moderateUnsentLetterSchema.parse(input.payload);
  const prisma = getPrisma();

  const existing = await prisma.unsentLetter.findUnique({
    where: { id: input.letterId },
  });
  if (!existing) {
    throw new NotFoundError("Unsent letter not found");
  }

  const now = new Date();
  const updated = await prisma.unsentLetter.update({
    where: { id: existing.id },
    data: {
      moderationStatus: data.status,
      moderatedById: input.actor.id,
      moderatedAt: now,
      moderationNotes: data.moderationNotes ?? null,
      publishedAt: data.status === "APPROVED" ? now : null,
    },
  });

  await recordAuditLog({
    actorUserId: input.actor.id,
    actorRole: input.actor.roles.join(","),
    action: "letter.moderated",
    targetType: "UnsentLetter",
    targetId: updated.id,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      moderationStatus: updated.moderationStatus,
    },
  });

  return {
    id: updated.id,
    moderationStatus: updated.moderationStatus,
    moderatedAt: updated.moderatedAt,
    publishedAt: updated.publishedAt,
  };
}

export async function deleteUnsentLetter(input: {
  actor: AuthUserContext;
  letterId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.LETTERS_MODERATE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.unsentLetter.findUnique({
      where: { id: input.letterId },
      select: { id: true, recipientLabel: true, moderationStatus: true },
    });
    if (!existing) {
      throw new NotFoundError("Unsent letter not found");
    }

    await tx.unsentLetter.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "letter.deleted",
        targetType: "UnsentLetter",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          recipientLabel: existing.recipientLabel,
          previousStatus: existing.moderationStatus,
        },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

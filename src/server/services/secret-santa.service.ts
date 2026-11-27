import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { generateSecretSantaDerangement } from "@/lib/algorithms/secret-santa";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  canAdministerClubSecretSanta,
  getAdministeredSecretSantaClubIds,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  addSecretSantaParticipantSchema,
  createSecretSantaCampaignSchema,
  updateSecretSantaCampaignSchema,
  updateSecretSantaPairSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

export async function listSecretSantaCampaigns(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const scope = getAdministeredSecretSantaClubIds(actor);
  const prisma = getPrisma();

  return prisma.secretSantaCampaign.findMany({
    where: {
      club: { isOrganizingClub: true, isActive: true },
      ...(scope === "ALL" ? {} : { clubId: { in: scope } }),
    },
    orderBy: [{ year: "desc" }, { club: { name: "asc" } }, { createdAt: "desc" }],
    select: {
      id: true,
      clubId: true,
      year: true,
      title: true,
      description: true,
      budgetRule: true,
      signupOpensAt: true,
      signupClosesAt: true,
      exchangeAt: true,
      status: true,
      matchedAt: true,
      createdAt: true,
      club: {
        select: { id: true, name: true, slug: true },
      },
      _count: {
        select: { participants: true, pairs: true },
      },
    },
  });
}

export async function getSecretSantaCampaignDetails(
  actor: AuthUserContext,
  campaignId: string
) {
  requirePermission(actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const prisma = getPrisma();

  const campaign = await prisma.secretSantaCampaign.findUnique({
    where: { id: campaignId },
    select: {
      id: true,
      clubId: true,
      year: true,
      title: true,
      description: true,
      budgetRule: true,
      signupOpensAt: true,
      signupClosesAt: true,
      exchangeAt: true,
      status: true,
      matchedAt: true,
      createdAt: true,
      club: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          isOrganizingClub: true,
        },
      },
      participants: {
        orderBy: { joinedAt: "asc" },
        select: {
          id: true,
          userId: true,
          wishlist: true,
          preferences: true,
          allergiesOrNotes: true,
          giftStatus: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              studentIdentifier: true,
              department: true,
              status: true,
            },
          },
        },
      },
      _count: { select: { pairs: true } },
    },
  });

  if (!campaign) {
    throw new NotFoundError("Secret Santa campaign not found");
  }

  if (!canAdministerClubSecretSanta(actor, campaign.clubId)) {
    throw new ForbiddenError(
      "You are not authorized to access Secret Santa campaigns for this club"
    );
  }

  if (!campaign.club.isActive || !campaign.club.isOrganizingClub) {
    throw new BadRequestError(
      "Secret Santa is restricted exclusively to members of the active organizing club"
    );
  }

  const eligibleMembers = await prisma.clubMembership.findMany({
    where: {
      clubId: campaign.clubId,
      isActive: true,
      user: { status: "ACTIVE" },
    },
    orderBy: { user: { name: "asc" } },
    select: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  return {
    ...campaign,
    eligibleUsers: eligibleMembers.map((m) => m.user),
  };
}

export async function createSecretSantaCampaign(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const data = createSecretSantaCampaignSchema.parse(input.payload);

  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(9402026)`;

      const organizingClub = await tx.club.findFirst({
        where: { isOrganizingClub: true, isActive: true },
        orderBy: { createdAt: "asc" },
        select: { id: true, isActive: true, isOrganizingClub: true },
      });

      if (!organizingClub) {
        throw new BadRequestError(
          "An active organizing club must exist before creating a Secret Santa campaign"
        );
      }

      if (!canAdministerClubSecretSanta(input.actor, organizingClub.id)) {
        throw new ForbiddenError(
          "You are not authorized to create Secret Santa campaigns for the organizing club"
        );
      }

      if (data.clubId && data.clubId !== organizingClub.id) {
        throw new BadRequestError(
          "Secret Santa campaigns are restricted exclusively to the active organizing club"
        );
      }

      const campaign = await tx.secretSantaCampaign.create({
        data: {
          clubId: organizingClub.id,
          year: data.year,
          title: data.title,
          description: data.description ?? null,
          budgetRule: data.budgetRule ?? null,
          signupOpensAt: data.signupOpensAt ?? null,
          signupClosesAt: data.signupClosesAt ?? null,
          exchangeAt: data.exchangeAt ?? null,
          status: "DRAFT",
          createdById: input.actor.id,
        },
        include: {
          club: { select: { id: true, name: true, slug: true } },
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "secret_santa.campaign_created",
          targetType: "SecretSantaCampaign",
          targetId: campaign.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            clubId: campaign.clubId,
            year: campaign.year,
            title: campaign.title,
          },
        },
        tx
      );

      return campaign;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError(
        `A Secret Santa campaign already exists for this club in year ${data.year}`
      );
    }
    throw err;
  }
}

export async function updateSecretSantaCampaign(input: {
  actor: AuthUserContext;
  campaignId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const data = updateSecretSantaCampaignSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.secretSantaCampaign.findUnique({
      where: { id: input.campaignId },
      select: {
        id: true,
        clubId: true,
        status: true,
        club: { select: { isActive: true, isOrganizingClub: true } },
      },
    });
    if (!existing) {
      throw new NotFoundError("Secret Santa campaign not found");
    }
    if (!canAdministerClubSecretSanta(input.actor, existing.clubId)) {
      throw new ForbiddenError(
        "You are not authorized to update Secret Santa campaigns for this club"
      );
    }
    if (!existing.club.isActive || !existing.club.isOrganizingClub) {
      throw new BadRequestError(
        "Secret Santa campaigns belong exclusively to the active organizing club"
      );
    }

    const updated = await tx.secretSantaCampaign.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.budgetRule !== undefined ? { budgetRule: data.budgetRule } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.signupOpensAt !== undefined ? { signupOpensAt: data.signupOpensAt } : {}),
        ...(data.signupClosesAt !== undefined ? { signupClosesAt: data.signupClosesAt } : {}),
        ...(data.exchangeAt !== undefined ? { exchangeAt: data.exchangeAt } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "secret_santa.campaign_updated",
        targetType: "SecretSantaCampaign",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { clubId: existing.clubId, status: updated.status },
      },
      tx
    );

    return updated;
  });
}

export async function addSecretSantaParticipant(input: {
  actor: AuthUserContext;
  campaignId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const data = addSecretSantaParticipantSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const [campaign, user] = await Promise.all([
        tx.secretSantaCampaign.findUnique({
          where: { id: input.campaignId },
          select: {
            id: true,
            clubId: true,
            status: true,
            club: { select: { isActive: true, isOrganizingClub: true } },
          },
        }),
        tx.user.findUnique({
          where: { id: data.userId },
          select: { id: true, status: true },
        }),
      ]);

      if (!campaign) {
        throw new NotFoundError("Secret Santa campaign not found");
      }
      if (!canAdministerClubSecretSanta(input.actor, campaign.clubId)) {
        throw new ForbiddenError(
          "You are not authorized to enroll participants in this club's campaign"
        );
      }
      if (!campaign.club.isActive || !campaign.club.isOrganizingClub) {
        throw new BadRequestError(
          "Secret Santa enrollment is restricted exclusively to the active organizing club"
        );
      }
      if (campaign.status === "MATCHED" || campaign.status === "COMPLETED") {
        throw new BadRequestError(
          "Cannot add participants after pairings have been matched"
        );
      }
      if (!user || user.status !== "ACTIVE") {
        throw new BadRequestError("Selected user is invalid or suspended");
      }

      const clubMembership = await tx.clubMembership.findUnique({
        where: {
          clubId_userId: {
            clubId: campaign.clubId,
            userId: user.id,
          },
        },
        select: { id: true, isActive: true },
      });

      if (!clubMembership || !clubMembership.isActive) {
        throw new ForbiddenError(
          "User must hold an active membership in this campaign's club"
        );
      }

      const participant = await tx.secretSantaParticipant.create({
        data: {
          campaignId: campaign.id,
          userId: user.id,
          wishlist: data.wishlist ?? null,
          preferences: data.preferences ?? null,
          allergiesOrNotes: data.allergiesOrNotes ?? null,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "secret_santa.participant_added",
          targetType: "SecretSantaParticipant",
          targetId: participant.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            campaignId: campaign.id,
            clubId: campaign.clubId,
            userId: user.id,
          },
        },
        tx
      );

      return participant;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError("User is already enrolled in this Secret Santa round");
    }
    throw err;
  }
}

export async function removeSecretSantaParticipant(input: {
  actor: AuthUserContext;
  campaignId: string;
  participantId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const campaign = await tx.secretSantaCampaign.findUnique({
      where: { id: input.campaignId },
      select: { id: true, clubId: true, status: true },
    });
    if (!campaign) {
      throw new NotFoundError("Secret Santa campaign not found");
    }
    if (!canAdministerClubSecretSanta(input.actor, campaign.clubId)) {
      throw new ForbiddenError(
        "You are not authorized to modify participants for this club's campaign"
      );
    }
    if (campaign.status === "MATCHED" || campaign.status === "COMPLETED") {
      throw new BadRequestError(
        "Cannot remove participants from a matched or completed Secret Santa round"
      );
    }

    const existing = await tx.secretSantaParticipant.findFirst({
      where: { id: input.participantId, campaignId: campaign.id },
      select: { id: true, userId: true },
    });
    if (!existing) {
      throw new NotFoundError("Secret Santa participant not found");
    }

    await tx.secretSantaParticipant.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "secret_santa.participant_removed",
        targetType: "SecretSantaParticipant",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          campaignId: campaign.id,
          clubId: campaign.clubId,
          userId: existing.userId,
        },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function runSecretSantaMatching(input: {
  actor: AuthUserContext;
  campaignId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const lockedCampaigns = await tx.$queryRaw<
      Array<{ id: string; clubId: string; status: string }>
    >`
      SELECT "id", "clubId", "status"::text AS "status"
      FROM "SecretSantaCampaign"
      WHERE "id" = ${input.campaignId}::uuid
      FOR UPDATE
    `;
    const campaign = lockedCampaigns[0];
    if (!campaign) {
      throw new NotFoundError("Secret Santa campaign not found");
    }

    const club = await tx.club.findUnique({
      where: { id: campaign.clubId },
      select: { isActive: true, isOrganizingClub: true },
    });

    if (!canAdministerClubSecretSanta(input.actor, campaign.clubId)) {
      throw new ForbiddenError(
        "You are not authorized to run matching for this club's campaign"
      );
    }
    if (!club || !club.isActive || !club.isOrganizingClub) {
      throw new BadRequestError(
        "Secret Santa matching requires the campaign's club to be the active organizing club"
      );
    }
    if (campaign.status === "MATCHED") {
      throw new ConflictError(
        "Secret Santa pairings have already been generated for this campaign"
      );
    }
    if (campaign.status === "COMPLETED") {
      throw new ConflictError("Completed Secret Santa campaigns cannot be rematched");
    }

    const participants = await tx.secretSantaParticipant.findMany({
      where: { campaignId: campaign.id },
      orderBy: { id: "asc" },
      select: { id: true, userId: true },
    });

    if (participants.length < 2) {
      throw new BadRequestError(
        "At least 2 enrolled participants are required to run matching"
      );
    }

    // Re-verify all participants remain active members of the campaign's club before matching.
    const activeMembershipCount = await tx.clubMembership.count({
      where: {
        clubId: campaign.clubId,
        isActive: true,
        userId: { in: participants.map((p) => p.userId) },
      },
    });
    if (activeMembershipCount !== participants.length) {
      throw new BadRequestError(
        "All enrolled participants must retain active membership in the campaign's club before matching"
      );
    }

    const pairs = generateSecretSantaDerangement(
      participants.map((p) => p.id)
    );

    await tx.secretSantaPair.deleteMany({
      where: { campaignId: campaign.id },
    });

    await tx.secretSantaPair.createMany({
      data: pairs.map((p) => ({
        campaignId: campaign.id,
        giverParticipantId: p.giverId,
        receiverParticipantId: p.receiverId,
        revealAllowed: false,
      })),
    });

    const updated = await tx.secretSantaCampaign.update({
      where: { id: campaign.id },
      data: {
        status: "MATCHED",
        matchedAt: new Date(),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "secret_santa.matched",
        targetType: "SecretSantaCampaign",
        targetId: campaign.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { clubId: campaign.clubId, pairCount: pairs.length },
      },
      tx
    );

    return {
      campaign: updated,
      pairCount: pairs.length,
    };
  });
}

export async function listSecretSantaPairsAdmin(input: {
  actor: AuthUserContext;
  campaignId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const prisma = getPrisma();

  const campaign = await prisma.secretSantaCampaign.findUnique({
    where: { id: input.campaignId },
    select: {
      id: true,
      clubId: true,
      title: true,
      status: true,
      club: {
        select: { id: true, name: true, isActive: true, isOrganizingClub: true },
      },
    },
  });
  if (!campaign) {
    throw new NotFoundError("Secret Santa campaign not found");
  }
  if (!canAdministerClubSecretSanta(input.actor, campaign.clubId)) {
    throw new ForbiddenError(
      "You are not authorized to inspect Secret Santa pairings for this club"
    );
  }
  if (!campaign.club.isActive || !campaign.club.isOrganizingClub) {
    throw new BadRequestError(
      "Secret Santa pairings belong exclusively to the active organizing club"
    );
  }

  const pairs = await prisma.secretSantaPair.findMany({
    where: { campaignId: campaign.id },
    orderBy: { assignedAt: "asc" },
    select: {
      id: true,
      assignedAt: true,
      revealAllowed: true,
      giverParticipant: {
        select: {
          id: true,
          giftStatus: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
      receiverParticipant: {
        select: {
          id: true,
          wishlist: true,
          preferences: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  await recordAuditLog({
    actorUserId: input.actor.id,
    actorRole: input.actor.roles.join(","),
    action: "secret_santa.pairs_inspected",
    targetType: "SecretSantaCampaign",
    targetId: campaign.id,
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { clubId: campaign.clubId, pairCount: pairs.length },
  });

  return { campaign, pairs };
}

export async function updateSecretSantaPairAdmin(input: {
  actor: AuthUserContext;
  campaignId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SECRET_SANTA_MANAGE);
  const data = updateSecretSantaPairSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const campaign = await tx.secretSantaCampaign.findUnique({
      where: { id: input.campaignId },
      select: { id: true, clubId: true },
    });
    if (!campaign) {
      throw new NotFoundError("Secret Santa campaign not found");
    }
    if (!canAdministerClubSecretSanta(input.actor, campaign.clubId)) {
      throw new ForbiddenError(
        "You are not authorized to update Secret Santa pairings for this club"
      );
    }

    const pair = await tx.secretSantaPair.findFirst({
      where: { id: data.pairId, campaignId: input.campaignId },
      select: {
        id: true,
        giverParticipantId: true,
        revealAllowed: true,
      },
    });
    if (!pair) {
      throw new NotFoundError("Secret Santa pair not found for campaign");
    }

    if (data.revealAllowed !== undefined) {
      await tx.secretSantaPair.update({
        where: { id: pair.id },
        data: { revealAllowed: data.revealAllowed },
      });
    }

    if (data.giftStatus !== undefined) {
      await tx.secretSantaParticipant.update({
        where: { id: pair.giverParticipantId },
        data: { giftStatus: data.giftStatus },
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "secret_santa.pair_updated",
        targetType: "SecretSantaPair",
        targetId: pair.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          campaignId: input.campaignId,
          clubId: campaign.clubId,
          giftStatus: data.giftStatus ?? null,
          revealAllowed: data.revealAllowed ?? null,
        },
      },
      tx
    );

    return { updatedPairId: pair.id };
  });
}

/**
 * Shared privacy-isolated Secret Santa assignment lookup for an enrolled participant.
 * Always resolves strictly by authenticated `actor.id` (never trusts client userId) and
 * returns only who the participant gives a gift to, never other participants' pairings.
 */
export async function getMySecretSantaAssignment(input: {
  actor: AuthUserContext;
  campaignId: string;
}) {
  if (input.actor.status !== "ACTIVE") {
    throw new ForbiddenError("Active account required");
  }
  const prisma = getPrisma();

  const campaign = await prisma.secretSantaCampaign.findUnique({
    where: { id: input.campaignId },
    select: {
      id: true,
      clubId: true,
      year: true,
      title: true,
      budgetRule: true,
      exchangeAt: true,
      status: true,
      club: {
        select: { id: true, name: true, isActive: true, isOrganizingClub: true },
      },
    },
  });

  if (!campaign) {
    throw new NotFoundError("Secret Santa campaign not found");
  }

  if (!campaign.club.isActive || !campaign.club.isOrganizingClub) {
    throw new ForbiddenError(
      "Secret Santa is restricted exclusively to the active organizing club"
    );
  }

  const membership = await prisma.clubMembership.findUnique({
    where: {
      clubId_userId: {
        clubId: campaign.clubId,
        userId: input.actor.id,
      },
    },
    select: { id: true, isActive: true },
  });
  if (!membership || !membership.isActive) {
    throw new ForbiddenError(
      "You do not belong to the club operating this Secret Santa campaign"
    );
  }

  const myParticipant = await prisma.secretSantaParticipant.findUnique({
    where: {
      campaignId_userId: {
        campaignId: campaign.id,
        userId: input.actor.id,
      },
    },
    select: {
      id: true,
      giftStatus: true,
      wishlist: true,
      preferences: true,
      givingPair: {
        select: {
          id: true,
          revealAllowed: true,
          assignedAt: true,
          receiverParticipant: {
            select: {
              id: true,
              wishlist: true,
              preferences: true,
              allergiesOrNotes: true,
              user: { select: { name: true, department: true } },
            },
          },
        },
      },
    },
  });

  if (!myParticipant) {
    throw new NotFoundError("You are not enrolled in this Secret Santa campaign");
  }

  return {
    campaign,
    participation: {
      id: myParticipant.id,
      giftStatus: myParticipant.giftStatus,
      wishlist: myParticipant.wishlist,
      preferences: myParticipant.preferences,
    },
    assignedRecipient:
      campaign.status === "MATCHED" || campaign.status === "COMPLETED"
        ? myParticipant.givingPair?.receiverParticipant ?? null
        : null,
  };
}

/**
 * Defense-in-depth participant assignment guard rejecting IDOR attempts when
 * a caller supplies a target `participantId` belonging to someone else.
 */
export async function getSecretSantaAssignmentForParticipant(input: {
  actor: AuthUserContext;
  campaignId: string;
  targetParticipantId: string;
}) {
  const prisma = getPrisma();
  const target = await prisma.secretSantaParticipant.findFirst({
    where: {
      id: input.targetParticipantId,
      campaignId: input.campaignId,
    },
    select: { userId: true },
  });

  if (!target) {
    throw new NotFoundError("Secret Santa participant not found");
  }
  if (target.userId !== input.actor.id) {
    throw new ForbiddenError(
      "You cannot retrieve another participant's Secret Santa assignment"
    );
  }

  return getMySecretSantaAssignment({
    actor: input.actor,
    campaignId: input.campaignId,
  });
}

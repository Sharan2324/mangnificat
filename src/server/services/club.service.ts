import "server-only";
import { Prisma } from "@/generated/prisma/client";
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
  createClubSchema,
  createResponsibilitySchema,
  updateClubSchema,
  upsertClubMembershipSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

export async function listClubsAndMembersAdmin(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.CLUBS_READ);
  const prisma = getPrisma();

  const [clubs, memberships, memberUsers, events] = await Promise.all([
    prisma.club.findMany({
      orderBy: [{ isOrganizingClub: "desc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        isActive: true,
        isOrganizingClub: true,
        createdAt: true,
        _count: {
          select: { memberships: true, events: true },
        },
      },
    }),
    prisma.clubMembership.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        clubId: true,
        userId: true,
        memberType: true,
        title: true,
        isActive: true,
        createdAt: true,
        club: {
          select: { id: true, name: true, slug: true, isOrganizingClub: true },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            department: true,
          },
        },
        responsibilities: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            code: true,
            label: true,
            notes: true,
            status: true,
          },
        },
        eventAssignments: {
          select: {
            id: true,
            eventId: true,
            responsibility: true,
            canManageEvent: true,
            canManageRegistrations: true,
            canTrackParticipation: true,
            isActive: true,
            event: { select: { id: true, title: true, slug: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        userRoles: { some: { role: { key: "CLUB_MEMBER" } } },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        department: true,
        studentIdentifier: true,
      },
    }),
    prisma.event.findMany({
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true, slug: true, publicationStatus: true },
    }),
  ]);

  return { clubs, memberships, memberUsers, events };
}

export async function resolveActiveOrganizingClub(
  db: Prisma.TransactionClient | ReturnType<typeof getPrisma>
) {
  return db.club.findFirst({
    where: { isOrganizingClub: true, isActive: true },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      isActive: true,
      isOrganizingClub: true,
    },
  });
}

export async function createClub(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_MANAGE);
  const data = createClubSchema.parse(input.payload);
  if (!data.isOrganizingClub) {
    throw new BadRequestError(
      "Magnificate has a single organizing club; non-organizing independent clubs cannot be created"
    );
  }
  if (!data.isActive) {
    throw new BadRequestError(
      "The designated organizing club must remain active"
    );
  }
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize concurrent organizing-club creations/replacements cleanly.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(9402026)`;

      await tx.club.updateMany({
        where: { isOrganizingClub: true },
        data: { isOrganizingClub: false },
      });

      const club = await tx.club.create({
        data: {
          slug: data.slug,
          name: data.name,
          description: data.description ?? null,
          isActive: true,
          isOrganizingClub: true,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "club.created",
          targetType: "Club",
          targetId: club.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            slug: club.slug,
            name: club.name,
            isOrganizingClub: club.isOrganizingClub,
          },
        },
        tx
      );

      return club;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError("A club with this slug already exists");
    }
    throw err;
  }
}

export async function updateClub(input: {
  actor: AuthUserContext;
  clubId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_MANAGE);
  const data = updateClubSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(9402026)`;

    const existing = await tx.club.findUnique({
      where: { id: input.clubId },
      select: { id: true, isOrganizingClub: true, isActive: true },
    });
    if (!existing) {
      throw new NotFoundError("Club not found");
    }

    if (existing.isOrganizingClub && data.isOrganizingClub === false) {
      throw new BadRequestError(
        "Cannot unset the sole organizing club; replace it by creating or designating a replacement organizing club"
      );
    }

    if (
      (existing.isOrganizingClub || data.isOrganizingClub === true) &&
      data.isActive === false
    ) {
      throw new BadRequestError(
        "Cannot deactivate the active organizing club; replace it with another organizing club instead"
      );
    }

    if (data.isOrganizingClub === true) {
      await tx.club.updateMany({
        where: { isOrganizingClub: true, id: { not: existing.id } },
        data: { isOrganizingClub: false },
      });
    }

    const updated = await tx.club.update({
      where: { id: existing.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.isOrganizingClub === true
          ? { isOrganizingClub: true, isActive: true }
          : {
              ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
              ...(data.isOrganizingClub !== undefined
                ? { isOrganizingClub: data.isOrganizingClub }
                : {}),
            }),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.updated",
        targetType: "Club",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          name: updated.name,
          isActive: updated.isActive,
          isOrganizingClub: updated.isOrganizingClub,
        },
      },
      tx
    );

    return updated;
  });
}

export async function upsertClubMembership(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const data = upsertClubMembershipSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const [club, user] = await Promise.all([
      tx.club.findUnique({
        where: { id: data.clubId },
        select: { id: true, isActive: true, isOrganizingClub: true },
      }),
      tx.user.findUnique({ where: { id: data.userId }, select: { id: true } }),
    ]);
    if (!club || !club.isActive || !club.isOrganizingClub) {
      throw new BadRequestError(
        "Club memberships can only be managed on the single active organizing club"
      );
    }
    if (!user) {
      throw new BadRequestError("User not found");
    }

    const membership = await tx.clubMembership.upsert({
      where: {
        clubId_userId: { clubId: data.clubId, userId: data.userId },
      },
      create: {
        clubId: data.clubId,
        userId: data.userId,
        memberType: data.memberType,
        title: data.title ?? null,
        isActive: data.isActive,
        assignedById: input.actor.id,
      },
      update: {
        memberType: data.memberType,
        title: data.title ?? null,
        isActive: data.isActive,
        assignedById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.membership_upserted",
        targetType: "ClubMembership",
        targetId: membership.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          clubId: membership.clubId,
          userId: membership.userId,
          memberType: membership.memberType,
          isActive: membership.isActive,
        },
      },
      tx
    );

    return membership;
  });
}

export async function removeClubMembership(input: {
  actor: AuthUserContext;
  membershipId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.clubMembership.findUnique({
      where: { id: input.membershipId },
      select: { id: true, clubId: true, userId: true },
    });
    if (!existing) {
      throw new NotFoundError("Club membership not found");
    }

    await tx.clubMembership.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.membership_removed",
        targetType: "ClubMembership",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { clubId: existing.clubId, userId: existing.userId },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function addMemberResponsibility(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const data = createResponsibilitySchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const membership = await tx.clubMembership.findUnique({
        where: { id: data.clubMembershipId },
        select: { id: true, userId: true },
      });
      if (!membership) {
        throw new BadRequestError("Club membership not found");
      }

      const responsibility = await tx.memberResponsibility.create({
        data: {
          clubMembershipId: data.clubMembershipId,
          code: data.code,
          label: data.label,
          notes: data.notes ?? null,
          grantedById: input.actor.id,
        },
      });

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "club.responsibility_added",
          targetType: "MemberResponsibility",
          targetId: responsibility.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            clubMembershipId: data.clubMembershipId,
            code: data.code,
          },
        },
        tx
      );

      return responsibility;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new ConflictError(
        "This responsibility code is already assigned to the club membership"
      );
    }
    throw err;
  }
}

export async function removeMemberResponsibility(input: {
  actor: AuthUserContext;
  responsibilityId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.memberResponsibility.findUnique({
      where: { id: input.responsibilityId },
      select: { id: true, clubMembershipId: true, code: true },
    });
    if (!existing) {
      throw new NotFoundError("Member responsibility not found");
    }

    await tx.memberResponsibility.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.responsibility_removed",
        targetType: "MemberResponsibility",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { code: existing.code },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

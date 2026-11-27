import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { generateShortCode } from "@/lib/auth/crypto";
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
  canAccessEvent,
  canManageAssignedEvent,
  hasPermission,
  hasRole,
  requirePermission,
} from "@/lib/permissions/policy";
import { buildCsvDocument } from "@/lib/security/csv";
import {
  adminUpdateRegistrationSchema,
  updateEventSchema,
  upsertEventAssignmentSchema,
} from "@/lib/validation/admin-schemas";
import {
  createEventSchema,
  registerEventSchema,
} from "@/lib/validation/schemas";
import { recordAuditLog } from "./audit.service";

const EVENT_PUBLIC_FIELDS = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  description: true,
  category: true,
  venue: true,
  startsAt: true,
  endsAt: true,
  registrationOpensAt: true,
  registrationClosesAt: true,
  capacity: true,
  teamSizeMin: true,
  teamSizeMax: true,
  publicationStatus: true,
  visibility: true,
  requiresApproval: true,
  bannerMediaId: true,
  clubId: true,
  ownerId: true,
} as const;

type EventBannerMeta = { isPublic: boolean; deletedAt: Date | null } | null | undefined;

function toPublicEventDto(event: {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  category: string | null;
  venue: string | null;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  capacity: number | null;
  teamSizeMin: number;
  teamSizeMax: number;
  publicationStatus: string;
  visibility: string;
  requiresApproval: boolean;
  bannerMediaId: string | null;
  clubId: string | null;
  bannerMedia?: EventBannerMeta;
}) {
  const safeBannerMediaId =
    event.bannerMediaId &&
    (!event.bannerMedia ||
      event.bannerMedia.deletedAt !== null ||
      (event.visibility === "PUBLIC" && !event.bannerMedia.isPublic))
      ? null
      : event.bannerMediaId;

  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    subtitle: event.subtitle,
    description: event.description,
    category: event.category,
    venue: event.venue,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    registrationOpensAt: event.registrationOpensAt,
    registrationClosesAt: event.registrationClosesAt,
    capacity: event.capacity,
    teamSizeMin: event.teamSizeMin,
    teamSizeMax: event.teamSizeMax,
    publicationStatus: event.publicationStatus,
    visibility: event.visibility,
    requiresApproval: event.requiresApproval,
    bannerMediaId: safeBannerMediaId,
    clubId: event.clubId,
  };
}

async function validateEventBannerAsset(
  tx: Prisma.TransactionClient,
  bannerMediaId: string,
  visibility: string
) {
  const asset = await tx.mediaAsset.findFirst({
    where: { id: bannerMediaId, deletedAt: null },
    select: { id: true, isPublic: true },
  });
  if (!asset) {
    throw new BadRequestError("Specified banner media asset does not exist");
  }
  if (visibility === "PUBLIC" && !asset.isPublic) {
    throw new BadRequestError(
      "PUBLIC events require a public banner media asset (isPublic: true)"
    );
  }
}

export async function createEvent(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.EVENTS_CREATE);
  const data = createEventSchema.parse(input.payload);
  const prisma = getPrisma();

  if (
    data.publicationStatus === "PUBLISHED" &&
    !hasPermission(input.actor, PERMISSIONS.EVENTS_PUBLISH)
  ) {
    throw new ForbiddenError(
      "You do not have permission to publish events directly"
    );
  }

  return prisma.$transaction(async (tx) => {
    if (data.clubId) {
      const club = await tx.club.findUnique({
        where: { id: data.clubId },
        select: { id: true, isActive: true, isOrganizingClub: true },
      });
      if (!club || !club.isActive || !club.isOrganizingClub) {
        throw new BadRequestError(
          "Events can only be linked to the single active organizing club"
        );
      }
    }

    if (data.bannerMediaId) {
      await validateEventBannerAsset(tx, data.bannerMediaId, data.visibility);
    }

    if (
      data.visibility === "SELECTED_PARTICIPANTS" &&
      data.selectedParticipantIds &&
      data.selectedParticipantIds.length > 0
    ) {
      const foundUsersCount = await tx.user.count({
        where: { id: { in: data.selectedParticipantIds } },
      });
      if (foundUsersCount !== data.selectedParticipantIds.length) {
        throw new BadRequestError(
          "One or more selected participants do not exist"
        );
      }
    }

    const event = await tx.event.create({
      data: {
        slug: data.slug,
        title: data.title,
        subtitle: data.subtitle ?? null,
        description: data.description,
        category: data.category ?? null,
        venue: data.venue ?? null,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        registrationOpensAt: data.registrationOpensAt ?? null,
        registrationClosesAt: data.registrationClosesAt ?? null,
        capacity: data.capacity ?? null,
        teamSizeMin: data.teamSizeMin,
        teamSizeMax: data.teamSizeMax,
        publicationStatus: data.publicationStatus,
        visibility: data.visibility,
        requiresApproval: data.requiresApproval,
        bannerMediaId: data.bannerMediaId ?? null,
        clubId: data.clubId ?? null,
        ownerId: input.actor.id,
      },
    });

    if (
      data.visibility === "SELECTED_PARTICIPANTS" &&
      data.selectedParticipantIds &&
      data.selectedParticipantIds.length > 0
    ) {
      await tx.eventAudienceParticipant.createMany({
        data: data.selectedParticipantIds.map((userId) => ({
          eventId: event.id,
          userId,
          grantedById: input.actor.id,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "event.created",
        targetType: "Event",
        targetId: event.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          slug: event.slug,
          publicationStatus: event.publicationStatus,
          visibility: event.visibility,
        },
      },
      tx
    );

    return event;
  });
}

function buildAccessibleEventWhere(
  actor: AuthUserContext | null
): Prisma.EventWhereInput {
  if (!actor || actor.status !== "ACTIVE") {
    return {
      publicationStatus: "PUBLISHED",
      visibility: "PUBLIC",
    };
  }

  if (hasRole(actor, "ADMIN") || hasPermission(actor, PERMISSIONS.EVENTS_READ_ALL)) {
    return {};
  }

  const activeOrganizingClubIds = actor.clubMemberships
    .filter(
      (m) =>
        m.isActive &&
        m.isOrganizingClub === true &&
        m.clubIsActive !== false
    )
    .map((m) => m.clubId);

  const orConditions: Prisma.EventWhereInput[] = [
    { ownerId: actor.id },
    { assignments: { some: { userId: actor.id, isActive: true } } },
    { publicationStatus: "PUBLISHED", visibility: "PUBLIC" },
    {
      publicationStatus: "PUBLISHED",
      visibility: "SELECTED_PARTICIPANTS",
      audienceParticipants: { some: { userId: actor.id } },
    },
  ];

  if (activeOrganizingClubIds.length > 0) {
    orConditions.push({
      publicationStatus: "PUBLISHED",
      visibility: "CLUB_ONLY",
      OR: [{ clubId: null }, { clubId: { in: activeOrganizingClubIds } }],
    });
  }

  return { OR: orConditions };
}

export async function listAccessibleEvents(actor: AuthUserContext | null) {
  const prisma = getPrisma();
  const isActiveActor = Boolean(actor && actor.status === "ACTIVE");
  const isAdminReader =
    isActiveActor &&
    (hasRole(actor, "ADMIN") || hasPermission(actor, PERMISSIONS.EVENTS_READ_ALL));

  const events = await prisma.event.findMany({
    where: buildAccessibleEventWhere(actor),
    orderBy: { startsAt: "asc" },
    take: 200,
    select: {
      ...EVENT_PUBLIC_FIELDS,
      bannerMedia: {
        select: { isPublic: true, deletedAt: true },
      },
      ...(isActiveActor && !isAdminReader
        ? {
            audienceParticipants: {
              where: { userId: actor!.id },
              select: { userId: true },
            },
            assignments: {
              where: { userId: actor!.id, isActive: true },
              select: { userId: true },
            },
          }
        : {}),
    },
  });

  return events
    .filter((event) => {
      const audienceUserIds =
        "audienceParticipants" in event && Array.isArray(event.audienceParticipants)
          ? event.audienceParticipants.map((p) => p.userId)
          : undefined;
      const assignedUserIds =
        "assignments" in event && Array.isArray(event.assignments)
          ? event.assignments.map((a) => a.userId)
          : undefined;

      return canAccessEvent(actor, {
        id: event.id,
        publicationStatus: event.publicationStatus,
        visibility: event.visibility,
        ownerId: event.ownerId,
        clubId: event.clubId,
        audienceUserIds,
        assignedUserIds,
      });
    })
    .map((event) => toPublicEventDto(event));
}

export async function getAccessibleEventById(
  actor: AuthUserContext | null,
  eventId: string
) {
  const prisma = getPrisma();
  const activeActorId =
    actor && actor.status === "ACTIVE" ? actor.id : undefined;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      ...EVENT_PUBLIC_FIELDS,
      bannerMedia: {
        select: { isPublic: true, deletedAt: true },
      },
      ...(activeActorId
        ? {
            audienceParticipants: {
              where: { userId: activeActorId },
              select: { userId: true },
            },
            assignments: {
              where: { userId: activeActorId, isActive: true },
              select: { userId: true },
            },
          }
        : {}),
    },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }

  const audienceUserIds =
    "audienceParticipants" in event && Array.isArray(event.audienceParticipants)
      ? event.audienceParticipants.map((p) => p.userId)
      : undefined;
  const assignedUserIds =
    "assignments" in event && Array.isArray(event.assignments)
      ? event.assignments.map((a) => a.userId)
      : undefined;

  const allowed = canAccessEvent(actor, {
    id: event.id,
    publicationStatus: event.publicationStatus,
    visibility: event.visibility,
    ownerId: event.ownerId,
    clubId: event.clubId,
    audienceUserIds,
    assignedUserIds,
  });

  if (!allowed) {
    throw new NotFoundError("Event not found");
  }

  return toPublicEventDto(event);
}

export async function registerForEvent(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.REGISTRATIONS_CREATE_OWN);
  const data = registerEventSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    // Acquire row-level lock on Event to prevent concurrent capacity overselling.
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${data.eventId}::uuid FOR UPDATE`;

    const event = await tx.event.findUnique({
      where: { id: data.eventId },
      include: {
        audienceParticipants: {
          where: { userId: input.actor.id },
          select: { userId: true },
        },
        assignments: {
          where: { userId: input.actor.id, isActive: true },
          select: { userId: true },
        },
      },
    });

    if (!event) {
      throw new NotFoundError("Event not found");
    }

    const canSee = canAccessEvent(input.actor, {
      id: event.id,
      publicationStatus: event.publicationStatus,
      visibility: event.visibility,
      ownerId: event.ownerId,
      clubId: event.clubId,
      audienceUserIds: event.audienceParticipants.map((p) => p.userId),
      assignedUserIds: event.assignments.map((a) => a.userId),
    });

    if (!canSee || event.publicationStatus !== "PUBLISHED") {
      throw new ForbiddenError("This event is not open for registration");
    }

    const now = new Date();
    if (event.endsAt <= now) {
      throw new ForbiddenError("Registration is closed because this event has ended");
    }
    if (event.registrationOpensAt && event.registrationOpensAt > now) {
      throw new ForbiddenError("Registration for this event has not opened yet");
    }
    if (event.registrationClosesAt && event.registrationClosesAt <= now) {
      throw new ForbiddenError("Registration deadline for this event has passed");
    }

    const existing = await tx.eventRegistration.findUnique({
      where: {
        eventId_userId: {
          eventId: event.id,
          userId: input.actor.id,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictError("You are already registered for this event");
    }

    const additionalMemberIds = Array.from(
      new Set((data.teamMemberIds ?? []).filter((id) => id !== input.actor.id))
    );
    const teamSize = 1 + additionalMemberIds.length;
    if (teamSize < event.teamSizeMin) {
      throw new BadRequestError(
        `This event requires a team of at least ${event.teamSizeMin} participants`
      );
    }
    if (teamSize > event.teamSizeMax) {
      throw new BadRequestError(
        `Team size (${teamSize}) exceeds maximum allowed (${event.teamSizeMax})`
      );
    }

    const actorTeamConflict = await tx.eventRegistrationParticipant.findFirst({
      where: {
        userId: input.actor.id,
        registration: {
          eventId: event.id,
          status: { notIn: ["CANCELLED", "REJECTED"] },
        },
      },
      select: { id: true },
    });
    if (actorTeamConflict) {
      throw new ConflictError("You are already part of a registered team for this event");
    }

    if (additionalMemberIds.length > 0) {
      const validMembers = await tx.user.findMany({
        where: { id: { in: additionalMemberIds }, status: "ACTIVE" },
        select: { id: true },
      });
      if (validMembers.length !== additionalMemberIds.length) {
        throw new BadRequestError(
          "One or more selected team members do not exist or are inactive"
        );
      }

      if (event.visibility === "CLUB_ONLY") {
        const clubMembers = await tx.clubMembership.findMany({
          where: {
            userId: { in: additionalMemberIds },
            isActive: true,
            club: { isActive: true, isOrganizingClub: true },
          },
          select: { userId: true },
        });
        if (new Set(clubMembers.map((m) => m.userId)).size !== additionalMemberIds.length) {
          throw new BadRequestError(
            "All team members must hold active membership in the organizing club"
          );
        }
      }

      const teammateConflicts = await tx.eventRegistrationParticipant.findFirst({
        where: {
          userId: { in: additionalMemberIds },
          registration: {
            eventId: event.id,
            status: { notIn: ["CANCELLED", "REJECTED"] },
          },
        },
        select: { id: true },
      });
      if (teammateConflicts) {
        throw new ConflictError(
          "One or more selected team members are already registered for this event"
        );
      }
    }

    let status: "PENDING" | "CONFIRMED" | "WAITLISTED" = event.requiresApproval
      ? "PENDING"
      : "CONFIRMED";

    if (event.capacity !== null) {
      const confirmedCount = await tx.eventRegistration.count({
        where: {
          eventId: event.id,
          status: { in: ["CONFIRMED", "PENDING"] },
        },
      });
      if (confirmedCount >= event.capacity) {
        status = "WAITLISTED";
      }
    }

    const registration = await tx.eventRegistration.create({
      data: {
        eventId: event.id,
        userId: input.actor.id,
        status,
        teamName: data.teamName ?? null,
        answers: data.answers
          ? (data.answers as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        checkInCode: `MAG-${generateShortCode(4)}`,
        participants: {
          create: [
            { userId: input.actor.id, isLead: true },
            ...additionalMemberIds.map((userId) => ({
              userId,
              isLead: false,
            })),
          ],
        },
      },
      include: {
        participants: {
          select: { userId: true, isLead: true },
        },
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "event.registered",
        targetType: "EventRegistration",
        targetId: registration.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { eventId: event.id, status: registration.status },
      },
      tx
    );

    return registration;
  });
}

export async function listEventRegistrationsForManager(
  actor: AuthUserContext,
  eventId: string
) {
  if (!canManageAssignedEvent(actor, eventId, "registrations")) {
    throw new ForbiddenError(
      "You are not authorized to view registrations for this event"
    );
  }
  const prisma = getPrisma();
  return prisma.eventRegistration.findMany({
    where: { eventId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      teamName: true,
      checkInCode: true,
      checkedInAt: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentIdentifier: true,
          department: true,
        },
      },
    },
  });
}

// ============================================================================
// Phase 2 Admin Event, Assignment & Registration Management
// ============================================================================

export async function listAdminEvents(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.EVENTS_READ_ALL);
  const prisma = getPrisma();

  return prisma.event.findMany({
    orderBy: [{ startsAt: "asc" }],
    select: {
      ...EVENT_PUBLIC_FIELDS,
      registrationOpensAt: true,
      registrationClosesAt: true,
      bannerMediaId: true,
      createdAt: true,
      updatedAt: true,
      club: { select: { id: true, name: true, slug: true } },
      bannerMedia: {
        select: { id: true, originalFilename: true, mimeType: true },
      },
      _count: {
        select: {
          registrations: true,
          assignments: true,
          scheduleItems: true,
          audienceParticipants: true,
        },
      },
    },
  });
}

export async function getAdminEventDetails(
  actor: AuthUserContext,
  eventId: string
) {
  requirePermission(actor, PERMISSIONS.EVENTS_READ_ALL);
  const prisma = getPrisma();

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      ...EVENT_PUBLIC_FIELDS,
      registrationOpensAt: true,
      registrationClosesAt: true,
      bannerMediaId: true,
      createdAt: true,
      updatedAt: true,
      club: { select: { id: true, name: true, slug: true } },
      bannerMedia: {
        select: { id: true, originalFilename: true, mimeType: true },
      },
      audienceParticipants: {
        select: {
          userId: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
      assignments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          userId: true,
          clubMembershipId: true,
          responsibility: true,
          canManageEvent: true,
          canManageRegistrations: true,
          canTrackParticipation: true,
          isActive: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }
  return event;
}

export async function updateEvent(input: {
  actor: AuthUserContext;
  eventId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.EVENTS_UPDATE);
  const data = updateEventSchema.parse(input.payload);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({
        where: { id: input.eventId },
      });
      if (!existing) {
        throw new NotFoundError("Event not found");
      }

      if (
        data.publicationStatus !== undefined &&
        data.publicationStatus !== existing.publicationStatus &&
        !hasPermission(input.actor, PERMISSIONS.EVENTS_PUBLISH)
      ) {
        throw new ForbiddenError(
          "You do not have permission to change event publication status"
        );
      }

      const effectiveStart = data.startsAt ?? existing.startsAt;
      const effectiveEnd = data.endsAt ?? existing.endsAt;
      if (effectiveEnd <= effectiveStart) {
        throw new BadRequestError("Event end time must be after start time");
      }

      const effectiveRegOpen =
        data.registrationOpensAt !== undefined
          ? data.registrationOpensAt
          : existing.registrationOpensAt;
      const effectiveRegClose =
        data.registrationClosesAt !== undefined
          ? data.registrationClosesAt
          : existing.registrationClosesAt;
      if (
        effectiveRegOpen &&
        effectiveRegClose &&
        effectiveRegClose <= effectiveRegOpen
      ) {
        throw new BadRequestError(
          "Registration close time must be after open time"
        );
      }

      const effectiveTeamMin = data.teamSizeMin ?? existing.teamSizeMin;
      const effectiveTeamMax = data.teamSizeMax ?? existing.teamSizeMax;
      if (effectiveTeamMax < effectiveTeamMin) {
        throw new BadRequestError(
          "Maximum team size must be >= minimum team size"
        );
      }

      if (data.clubId) {
        const club = await tx.club.findUnique({
          where: { id: data.clubId },
          select: { id: true, isActive: true, isOrganizingClub: true },
        });
        if (!club || !club.isActive || !club.isOrganizingClub) {
          throw new BadRequestError(
            "Events can only be linked to the single active organizing club"
          );
        }
      }

      const nextVisibility = data.visibility ?? existing.visibility;
      const effectiveBannerMediaId =
        data.bannerMediaId !== undefined
          ? data.bannerMediaId
          : existing.bannerMediaId;

      if (effectiveBannerMediaId) {
        await validateEventBannerAsset(tx, effectiveBannerMediaId, nextVisibility);
      }
      if (
        data.selectedParticipantIds !== undefined &&
        data.selectedParticipantIds.length > 0
      ) {
        const foundCount = await tx.user.count({
          where: { id: { in: data.selectedParticipantIds } },
        });
        if (foundCount !== data.selectedParticipantIds.length) {
          throw new BadRequestError(
            "One or more selected participants do not exist"
          );
        }
      }

      const updated = await tx.event.update({
        where: { id: existing.id },
        data: {
          ...(data.slug !== undefined ? { slug: data.slug } : {}),
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.subtitle !== undefined ? { subtitle: data.subtitle } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.venue !== undefined ? { venue: data.venue } : {}),
          ...(data.startsAt !== undefined ? { startsAt: data.startsAt } : {}),
          ...(data.endsAt !== undefined ? { endsAt: data.endsAt } : {}),
          ...(data.registrationOpensAt !== undefined
            ? { registrationOpensAt: data.registrationOpensAt }
            : {}),
          ...(data.registrationClosesAt !== undefined
            ? { registrationClosesAt: data.registrationClosesAt }
            : {}),
          ...(data.capacity !== undefined ? { capacity: data.capacity } : {}),
          ...(data.teamSizeMin !== undefined
            ? { teamSizeMin: data.teamSizeMin }
            : {}),
          ...(data.teamSizeMax !== undefined
            ? { teamSizeMax: data.teamSizeMax }
            : {}),
          ...(data.publicationStatus !== undefined
            ? { publicationStatus: data.publicationStatus }
            : {}),
          ...(data.visibility !== undefined
            ? { visibility: data.visibility }
            : {}),
          ...(data.requiresApproval !== undefined
            ? { requiresApproval: data.requiresApproval }
            : {}),
          ...(data.clubId !== undefined ? { clubId: data.clubId } : {}),
          ...(data.bannerMediaId !== undefined
            ? { bannerMediaId: data.bannerMediaId }
            : {}),
        },
      });

      if (nextVisibility !== "SELECTED_PARTICIPANTS") {
        await tx.eventAudienceParticipant.deleteMany({
          where: { eventId: existing.id },
        });
      } else if (data.selectedParticipantIds !== undefined) {
        await tx.eventAudienceParticipant.deleteMany({
          where: { eventId: existing.id },
        });
        if (data.selectedParticipantIds.length > 0) {
          await tx.eventAudienceParticipant.createMany({
            data: data.selectedParticipantIds.map((userId) => ({
              eventId: existing.id,
              userId,
              grantedById: input.actor.id,
            })),
          });
        }
      }

      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "event.updated",
          targetType: "Event",
          targetId: updated.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            publicationStatus: updated.publicationStatus,
            visibility: updated.visibility,
          },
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
      throw new ConflictError("Another event already uses this slug");
    }
    throw err;
  }
}

export async function deleteEvent(input: {
  actor: AuthUserContext;
  eventId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.EVENTS_PUBLISH);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.event.findUnique({
      where: { id: input.eventId },
      select: {
        id: true,
        slug: true,
        _count: {
          select: { registrations: true, participationRecords: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    if (
      existing._count.registrations > 0 ||
      existing._count.participationRecords > 0
    ) {
      throw new ConflictError(
        "Cannot delete an event with existing registrations or participation records; set its status to ARCHIVED instead."
      );
    }

    await tx.event.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "event.deleted",
        targetType: "Event",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { slug: existing.slug },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function upsertEventAssignment(input: {
  actor: AuthUserContext;
  eventId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const data = upsertEventAssignmentSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const [event, user] = await Promise.all([
      tx.event.findUnique({ where: { id: input.eventId }, select: { id: true } }),
      tx.user.findUnique({ where: { id: data.userId }, select: { id: true } }),
    ]);
    if (!event) {
      throw new NotFoundError("Event not found");
    }
    if (!user) {
      throw new BadRequestError("Assigned user does not exist");
    }

    if (data.clubMembershipId) {
      const membership = await tx.clubMembership.findFirst({
        where: { id: data.clubMembershipId, userId: data.userId },
        select: { id: true },
      });
      if (!membership) {
        throw new BadRequestError(
          "Club membership does not match the specified user"
        );
      }
    }

    const assignment = await tx.eventAssignment.upsert({
      where: {
        eventId_userId: { eventId: event.id, userId: data.userId },
      },
      create: {
        eventId: event.id,
        userId: data.userId,
        clubMembershipId: data.clubMembershipId ?? null,
        responsibility: data.responsibility,
        canManageEvent: data.canManageEvent,
        canManageRegistrations: data.canManageRegistrations,
        canTrackParticipation: data.canTrackParticipation,
        isActive: data.isActive,
        assignedById: input.actor.id,
      },
      update: {
        clubMembershipId: data.clubMembershipId ?? null,
        responsibility: data.responsibility,
        canManageEvent: data.canManageEvent,
        canManageRegistrations: data.canManageRegistrations,
        canTrackParticipation: data.canTrackParticipation,
        isActive: data.isActive,
        assignedById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "event.assignment_upserted",
        targetType: "EventAssignment",
        targetId: assignment.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          eventId: event.id,
          userId: data.userId,
          responsibility: data.responsibility,
        },
      },
      tx
    );

    return assignment;
  });
}

export async function removeEventAssignment(input: {
  actor: AuthUserContext;
  eventId: string;
  userId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.CLUBS_ASSIGN_MEMBERS);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.eventAssignment.findUnique({
      where: {
        eventId_userId: { eventId: input.eventId, userId: input.userId },
      },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("Event assignment not found");
    }

    await tx.eventAssignment.delete({ where: { id: existing.id } });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "event.assignment_removed",
        targetType: "EventAssignment",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { eventId: input.eventId, userId: input.userId },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

export async function listAdminRegistrations(
  actor: AuthUserContext,
  filters?: { eventId?: string; status?: string; search?: string }
) {
  requirePermission(actor, PERMISSIONS.REGISTRATIONS_READ);
  const prisma = getPrisma();

  const where: Prisma.EventRegistrationWhereInput = {};
  if (filters?.eventId) {
    where.eventId = filters.eventId;
  }
  if (
    filters?.status &&
    ["PENDING", "CONFIRMED", "WAITLISTED", "CANCELLED", "REJECTED"].includes(
      filters.status
    )
  ) {
    where.status = filters.status as
      | "PENDING"
      | "CONFIRMED"
      | "WAITLISTED"
      | "CANCELLED"
      | "REJECTED";
  }
  if (filters?.search?.trim()) {
    const term = filters.search.trim();
    where.OR = [
      { checkInCode: { contains: term, mode: "insensitive" } },
      { teamName: { contains: term, mode: "insensitive" } },
      { user: { name: { contains: term, mode: "insensitive" } } },
      { user: { email: { contains: term, mode: "insensitive" } } },
      { user: { studentIdentifier: { contains: term, mode: "insensitive" } } },
    ];
  }

  return prisma.eventRegistration.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true,
      eventId: true,
      userId: true,
      status: true,
      teamName: true,
      checkInCode: true,
      checkedInAt: true,
      createdAt: true,
      event: {
        select: { id: true, title: true, slug: true, startsAt: true },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentIdentifier: true,
          department: true,
        },
      },
      checkedInBy: {
        select: { id: true, name: true },
      },
    },
  });
}

export async function adminUpdateRegistration(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.REGISTRATIONS_MANAGE);
  const data = adminUpdateRegistrationSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const regLookup = await tx.eventRegistration.findUnique({
      where: { id: data.registrationId },
      select: { id: true, eventId: true },
    });
    if (!regLookup) {
      throw new NotFoundError("Registration not found");
    }

    // Lock parent Event before EventRegistration to preserve global lock ordering
    const lockedEvents = await tx.$queryRaw<
      Array<{ id: string; capacity: number | null }>
    >`
      SELECT "id", "capacity"
      FROM "Event"
      WHERE "id" = ${regLookup.eventId}::uuid
      FOR UPDATE
    `;
    const event = lockedEvents[0];

    const lockedRegs = await tx.$queryRaw<
      Array<{
        id: string;
        eventId: string;
        status: string;
        checkedInAt: Date | null;
        checkedInById: string | null;
      }>
    >`
      SELECT "id", "eventId", "status"::text AS "status", "checkedInAt", "checkedInById"
      FROM "EventRegistration"
      WHERE "id" = ${data.registrationId}::uuid
      FOR UPDATE
    `;
    const existing = lockedRegs[0];
    if (!existing || !event) {
      throw new NotFoundError("Registration not found");
    }

    const resultingStatus = data.status ?? existing.status;
    if (data.checkedIn === true && resultingStatus !== "CONFIRMED") {
      throw new BadRequestError(
        `Cannot check in a registration with status ${resultingStatus}; only CONFIRMED registrations may check in`
      );
    }

    if (
      data.status === "CONFIRMED" &&
      existing.status !== "CONFIRMED" &&
      event.capacity !== null
    ) {
      const confirmedCount = await tx.eventRegistration.count({
        where: { eventId: existing.eventId, status: "CONFIRMED" },
      });
      if (confirmedCount >= event.capacity) {
        throw new BadRequestError(
          "Event capacity reached; cannot confirm additional registration"
        );
      }
    }

    const clearCheckInOnNonConfirmed =
      resultingStatus === "CANCELLED" ||
      resultingStatus === "REJECTED" ||
      resultingStatus === "WAITLISTED";

    const updated = await tx.eventRegistration.update({
      where: { id: existing.id },
      data: {
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(clearCheckInOnNonConfirmed
          ? { checkedInAt: null, checkedInById: null }
          : data.checkedIn === true
            ? {
                checkedInAt: existing.checkedInAt ?? new Date(),
                checkedInById: existing.checkedInById ?? input.actor.id,
              }
            : data.checkedIn === false
              ? { checkedInAt: null, checkedInById: null }
              : {}),
      },
      select: {
        id: true,
        eventId: true,
        userId: true,
        status: true,
        checkInCode: true,
        checkedInAt: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "registration.updated",
        targetType: "EventRegistration",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          eventId: updated.eventId,
          previousStatus: existing.status,
          newStatus: updated.status,
          checkedIn: Boolean(updated.checkedInAt),
        },
      },
      tx
    );

    return updated;
  });
}

export async function exportRegistrationsCsv(input: {
  actor: AuthUserContext;
  filters?: { eventId?: string; status?: string };
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const rows = await listAdminRegistrations(input.actor, input.filters);

  await recordAuditLog({
    actorUserId: input.actor.id,
    actorRole: input.actor.roles.join(","),
    action: "registration.exported_csv",
    targetType: "EventRegistration",
    targetId: input.filters?.eventId ?? "ALL",
    requestId: input.requestId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { rowCount: rows.length, status: input.filters?.status ?? null },
  });

  const headers = [
    "Registration ID",
    "Event Title",
    "Student Name",
    "Email",
    "Student ID",
    "Department",
    "Status",
    "Team Name",
    "Check-In Code",
    "Checked In At",
    "Registered At",
  ];

  const dataRows = rows.map((r) => [
    r.id,
    r.event.title,
    r.user.name,
    r.user.email,
    r.user.studentIdentifier ?? "",
    r.user.department ?? "",
    r.status,
    r.teamName ?? "",
    r.checkInCode,
    r.checkedInAt ? r.checkedInAt.toISOString() : "",
    r.createdAt.toISOString(),
  ]);

  return buildCsvDocument(headers, dataRows);
}

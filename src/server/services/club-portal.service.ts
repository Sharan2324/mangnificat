import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { redactSensitiveData } from "@/lib/logging/logger";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  type ClubMembershipScope,
  canOperateClubAssignedEvent,
  hasPermission,
  requireOrganizingClubMember,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  clubCheckInSchema,
  clubCreateParticipationSchema,
  clubSubmitGallerySchema,
  clubSubmitMemorySchema,
  clubSyncParticipationSchema,
  clubUpdateEventSchema,
  clubUpdateParticipationSchema,
  clubUpdateRegistrationSchema,
  updateMemberTaskSchema,
} from "@/lib/validation/club-schemas";
import { recordAuditLog } from "./audit.service";

function assertNotVolunteer(
  membership: ClubMembershipScope,
  fallbackPermission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS],
  actor: AuthUserContext,
  actionDescription: string
) {
  if (
    membership.memberType === "VOLUNTEER" &&
    !hasPermission(actor, fallbackPermission)
  ) {
    throw new ForbiddenError(
      `Volunteer tier cannot ${actionDescription} without explicit authorization`
    );
  }
}

async function getMemberAssignedEventIds(actor: AuthUserContext): Promise<string[]> {
  return actor.eventAssignments
    .filter((a) => a.isActive)
    .map((a) => a.eventId);
}

// ============================================================================
// 1. Club Member Dashboard & Overview
// ============================================================================

export async function getClubMemberDashboard(actor: AuthUserContext) {
  const membership = requireOrganizingClubMember(actor);
  const prisma = getPrisma();

  const clubMembershipRow = await prisma.clubMembership.findUnique({
    where: {
      clubId_userId: {
        clubId: membership.clubId,
        userId: actor.id,
      },
    },
    select: {
      id: true,
      memberType: true,
      title: true,
      isActive: true,
      club: {
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          isActive: true,
          isOrganizingClub: true,
        },
      },
    },
  });

  if (
    !clubMembershipRow ||
    !clubMembershipRow.isActive ||
    !clubMembershipRow.club.isActive ||
    !clubMembershipRow.club.isOrganizingClub
  ) {
    throw new ForbiddenError(
      "Active membership in the designated organizing club is required"
    );
  }

  const assignedEventIds = await getMemberAssignedEventIds(actor);
  const registrationEventIds = actor.eventAssignments
    .filter((a) => a.isActive && a.canManageRegistrations)
    .map((a) => a.eventId);
  const participationEventIds = actor.eventAssignments
    .filter((a) => a.isActive && a.canTrackParticipation)
    .map((a) => a.eventId);

  const now = new Date();

  const [
    responsibilities,
    assignedEvents,
    pendingCheckInRegs,
    checkedInRegs,
    participationCount,
    gallerySubmitted,
    memoriesSubmitted,
    announcements,
    recentLogs,
  ] = await Promise.all([
    prisma.memberResponsibility.findMany({
      where: { clubMembershipId: clubMembershipRow.id },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        code: true,
        label: true,
        notes: true,
        status: true,
        memberNotes: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    assignedEventIds.length > 0
      ? prisma.event.findMany({
          where: { id: { in: assignedEventIds } },
          orderBy: { startsAt: "asc" },
          select: {
            id: true,
            slug: true,
            title: true,
            venue: true,
            startsAt: true,
            endsAt: true,
            publicationStatus: true,
            visibility: true,
            capacity: true,
            _count: { select: { registrations: true } },
          },
        })
      : Promise.resolve([]),
    registrationEventIds.length > 0
      ? prisma.eventRegistration.count({
          where: {
            eventId: { in: registrationEventIds },
            status: { in: ["CONFIRMED", "PENDING"] },
            checkedInAt: null,
          },
        })
      : Promise.resolve(0),
    registrationEventIds.length > 0
      ? prisma.eventRegistration.count({
          where: {
            eventId: { in: registrationEventIds },
            checkedInAt: { not: null },
          },
        })
      : Promise.resolve(0),
    participationEventIds.length > 0
      ? prisma.participationRecord.count({
          where: { eventId: { in: participationEventIds } },
        })
      : Promise.resolve(0),
    prisma.galleryItem.groupBy({
      by: ["moderationStatus"],
      where: { submittedById: actor.id },
      _count: { _all: true },
    }),
    prisma.memoryItem.groupBy({
      by: ["moderationStatus"],
      where: { authorId: actor.id },
      _count: { _all: true },
    }),
    prisma.announcement.findMany({
      where: {
        status: "PUBLISHED",
        audience: { in: ["CLUB_MEMBERS", "ALL_INTERNAL", "PUBLIC"] },
        AND: [
          { OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        priority: true,
        audience: true,
        pinned: true,
        publishAt: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { actorUserId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        createdAt: true,
      },
    }),
  ]);

  const taskSummary = {
    total: responsibilities.length,
    pending: responsibilities.filter((r) => r.status === "PENDING").length,
    inProgress: responsibilities.filter((r) => r.status === "IN_PROGRESS").length,
    completed: responsibilities.filter((r) => r.status === "COMPLETED").length,
  };

  const assignmentMap = new Map(
    actor.eventAssignments.map((a) => [a.eventId, a])
  );

  return {
    club: clubMembershipRow.club,
    membership: {
      id: clubMembershipRow.id,
      memberType: clubMembershipRow.memberType,
      title: clubMembershipRow.title,
    },
    taskSummary,
    responsibilities,
    assignedEvents: assignedEvents.map((ev) => {
      const a = assignmentMap.get(ev.id);
      return {
        ...ev,
        assignment: a
          ? {
              responsibility: a.responsibility,
              canManageEvent: a.canManageEvent,
              canManageRegistrations: a.canManageRegistrations,
              canTrackParticipation: a.canTrackParticipation,
            }
          : null,
      };
    }),
    checkInStats: {
      pending: pendingCheckInRegs,
      checkedIn: checkedInRegs,
    },
    participationCount,
    submissionSummary: {
      gallery: gallerySubmitted,
      memories: memoriesSubmitted,
    },
    announcements,
    recentActivity: recentLogs,
  };
}

// ============================================================================
// 2. Assigned Tasks & Responsibilities
// ============================================================================

export async function listAssignedTasksForMember(actor: AuthUserContext) {
  const membership = requireOrganizingClubMember(actor);
  const prisma = getPrisma();

  const membershipRow = await prisma.clubMembership.findUnique({
    where: {
      clubId_userId: {
        clubId: membership.clubId,
        userId: actor.id,
      },
    },
    select: { id: true },
  });
  if (!membershipRow) {
    throw new ForbiddenError("Organizing club membership not found");
  }

  const assignedEventIds = await getMemberAssignedEventIds(actor);

  const [tasks, eventAssignments] = await Promise.all([
    prisma.memberResponsibility.findMany({
      where: { clubMembershipId: membershipRow.id },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        code: true,
        label: true,
        notes: true,
        status: true,
        memberNotes: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
        grantedBy: { select: { id: true, name: true } },
      },
    }),
    assignedEventIds.length > 0
      ? prisma.eventAssignment.findMany({
          where: { userId: actor.id, isActive: true },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            eventId: true,
            responsibility: true,
            canManageEvent: true,
            canManageRegistrations: true,
            canTrackParticipation: true,
            createdAt: true,
            event: {
              select: {
                id: true,
                slug: true,
                title: true,
                venue: true,
                startsAt: true,
                endsAt: true,
                publicationStatus: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  return {
    membershipType: membership.memberType,
    tasks,
    eventAssignments,
  };
}

export async function updateMemberTaskStatus(input: {
  actor: AuthUserContext;
  taskId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = updateMemberTaskSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT "id" FROM "MemberResponsibility"
      WHERE "id" = ${input.taskId}::uuid
      FOR UPDATE
    `;

    const task = await tx.memberResponsibility.findUnique({
      where: { id: input.taskId },
      select: {
        id: true,
        code: true,
        label: true,
        status: true,
        clubMembership: {
          select: { id: true, clubId: true, userId: true, isActive: true },
        },
      },
    });

    if (!task) {
      throw new NotFoundError("Assigned task not found");
    }

    if (
      task.clubMembership.userId !== input.actor.id ||
      task.clubMembership.clubId !== membership.clubId ||
      !task.clubMembership.isActive
    ) {
      throw new ForbiddenError(
        "You are only permitted to update your own organizing club tasks"
      );
    }

    const updated = await tx.memberResponsibility.update({
      where: { id: task.id },
      data: {
        status: data.status,
        ...(data.memberNotes !== undefined
          ? { memberNotes: data.memberNotes }
          : {}),
        completedAt: data.status === "COMPLETED" ? new Date() : null,
      },
      select: {
        id: true,
        code: true,
        label: true,
        notes: true,
        status: true,
        memberNotes: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.task_updated",
        targetType: "MemberResponsibility",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          code: updated.code,
          previousStatus: task.status,
          newStatus: updated.status,
        },
      },
      tx
    );

    return updated;
  });
}

// ============================================================================
// 3. Assigned Event Operations
// ============================================================================

export async function listAssignedEventsForMember(actor: AuthUserContext) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();
  const assignedEventIds = await getMemberAssignedEventIds(actor);

  if (assignedEventIds.length === 0) {
    return { events: [], mediaAssets: [] };
  }

  const [events, assets] = await Promise.all([
    prisma.event.findMany({
      where: { id: { in: assignedEventIds } },
      orderBy: { startsAt: "asc" },
      select: {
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
        _count: {
          select: { registrations: true, scheduleItems: true },
        },
      },
    }),
    prisma.mediaAsset.findMany({
      where: {
        deletedAt: null,
        OR: [{ uploadedById: actor.id }, { isPublic: true }],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        originalFilename: true,
        mimeType: true,
        isPublic: true,
      },
    }),
  ]);

  const assignmentMap = new Map(
    actor.eventAssignments.filter((a) => a.isActive).map((a) => [a.eventId, a])
  );

  return {
    events: events.map((ev) => ({
      ...ev,
      assignment: assignmentMap.get(ev.id) ?? null,
    })),
    mediaAssets: assets,
  };
}

export async function getAssignedEventDetailForMember(
  actor: AuthUserContext,
  eventId: string
) {
  requireOrganizingClubMember(actor);
  const assignment = actor.eventAssignments.find(
    (a) => a.eventId === eventId && a.isActive
  );
  if (!assignment) {
    throw new ForbiddenError(
      "You are not assigned to this event"
    );
  }

  const prisma = getPrisma();
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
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
      scheduleItems: {
        orderBy: [{ dayDate: "asc" }, { startTime: "asc" }],
        select: {
          id: true,
          dayDate: true,
          startTime: true,
          endTime: true,
          title: true,
          venue: true,
          isPublished: true,
        },
      },
      _count: { select: { registrations: true } },
    },
  });

  if (!event) {
    throw new NotFoundError("Event not found");
  }

  return { event, assignment };
}

export async function updateAssignedEventForMember(input: {
  actor: AuthUserContext;
  eventId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);

  if (!canOperateClubAssignedEvent(input.actor, input.eventId, "event")) {
    throw new ForbiddenError(
      "You lack active event-management assignment scope for this event"
    );
  }

  const data = clubUpdateEventSchema.parse(input.payload);
  const prisma = getPrisma();

  if (
    data.publicationStatus !== undefined &&
    !hasPermission(input.actor, PERMISSIONS.EVENTS_PUBLISH)
  ) {
    throw new ForbiddenError(
      "Explicit events.publish authorization is required to change publication status"
    );
  }

  if (
    membership.memberType === "VOLUNTEER" &&
    (data.capacity !== undefined ||
      data.visibility !== undefined ||
      data.requiresApproval !== undefined ||
      data.teamSizeMin !== undefined ||
      data.teamSizeMax !== undefined) &&
    !hasPermission(input.actor, PERMISSIONS.EVENTS_UPDATE)
  ) {
    throw new ForbiddenError(
      "Volunteer tier cannot modify capacity, visibility, approval, or team size rules"
    );
  }

  return prisma.$transaction(async (tx) => {
    const lockedEvents = await tx.$queryRaw<
      Array<{
        id: string;
        startsAt: Date;
        endsAt: Date;
        registrationOpensAt: Date | null;
        registrationClosesAt: Date | null;
        teamSizeMin: number;
        teamSizeMax: number;
        visibility: string;
        bannerMediaId: string | null;
      }>
    >`
      SELECT "id", "startsAt", "endsAt", "registrationOpensAt", "registrationClosesAt",
             "teamSizeMin", "teamSizeMax", "visibility"::text AS "visibility", "bannerMediaId"
      FROM "Event"
      WHERE "id" = ${input.eventId}::uuid
      FOR UPDATE
    `;
    const existing = lockedEvents[0];
    if (!existing) {
      throw new NotFoundError("Event not found");
    }

    const nextStarts = data.startsAt ?? existing.startsAt;
    const nextEnds = data.endsAt ?? existing.endsAt;
    if (nextEnds <= nextStarts) {
      throw new BadRequestError("Event end time must be after start time");
    }

    const nextRegOpens =
      data.registrationOpensAt !== undefined
        ? data.registrationOpensAt
        : existing.registrationOpensAt;
    const nextRegCloses =
      data.registrationClosesAt !== undefined
        ? data.registrationClosesAt
        : existing.registrationClosesAt;
    if (nextRegOpens && nextRegCloses && nextRegCloses <= nextRegOpens) {
      throw new BadRequestError(
        "Registration close time must be after registration open time"
      );
    }

    const nextMin = data.teamSizeMin ?? existing.teamSizeMin;
    const nextMax = data.teamSizeMax ?? existing.teamSizeMax;
    if (nextMax < nextMin) {
      throw new BadRequestError(
        "Maximum team size must be >= minimum team size"
      );
    }

    const nextVisibility = data.visibility ?? existing.visibility;
    const effectiveBannerId =
      data.bannerMediaId !== undefined
        ? data.bannerMediaId
        : existing.bannerMediaId;

    if (effectiveBannerId) {
      const asset = await tx.mediaAsset.findFirst({
        where: { id: effectiveBannerId, deletedAt: null },
        select: { id: true, uploadedById: true, isPublic: true },
      });
      if (!asset) {
        throw new BadRequestError("Banner media asset not found");
      }
      if (
        data.bannerMediaId &&
        asset.uploadedById !== input.actor.id &&
        !asset.isPublic
      ) {
        throw new ForbiddenError(
          "You cannot link another user's private media asset"
        );
      }
      if (nextVisibility === "PUBLIC" && !asset.isPublic) {
        throw new BadRequestError(
          "Public event banners must reference a public media asset"
        );
      }
    }

    const updated = await tx.event.update({
      where: { id: existing.id },
      data: {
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
        ...(data.bannerMediaId !== undefined
          ? { bannerMediaId: data.bannerMediaId }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.event_updated",
        targetType: "Event",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          slug: updated.slug,
          venue: updated.venue,
          capacity: updated.capacity,
          memberType: membership.memberType,
        },
      },
      tx
    );

    return updated;
  });
}

// ============================================================================
// 4. Registration Check-In & Assigned Registration Management
// ============================================================================

export async function listClubCheckInEvents(actor: AuthUserContext) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();

  const regAssignedIds = actor.eventAssignments
    .filter((a) => a.isActive && a.canManageRegistrations)
    .map((a) => a.eventId);

  if (regAssignedIds.length === 0) {
    return [];
  }

  return prisma.event.findMany({
    where: { id: { in: regAssignedIds } },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      slug: true,
      title: true,
      venue: true,
      startsAt: true,
      capacity: true,
      publicationStatus: true,
      _count: { select: { registrations: true } },
    },
  });
}

export async function listRegistrationsForClubMember(
  actor: AuthUserContext,
  eventId: string,
  filters?: { status?: string; search?: string }
) {
  requireOrganizingClubMember(actor);
  if (!canOperateClubAssignedEvent(actor, eventId, "registrations")) {
    throw new ForbiddenError(
      "You are not authorized to inspect registrations for this event"
    );
  }

  const prisma = getPrisma();
  const where: Prisma.EventRegistrationWhereInput = { eventId };

  if (filters?.status) {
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
    take: 250,
    select: {
      id: true,
      eventId: true,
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
      checkedInBy: {
        select: { id: true, name: true },
      },
    },
  });
}

export async function checkInRegistrationByClubMember(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = clubCheckInSchema.parse(input.payload);

  if (!canOperateClubAssignedEvent(input.actor, data.eventId, "registrations")) {
    throw new ForbiddenError(
      "You lack registration check-in permission for this event"
    );
  }

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const lockedRegs = data.registrationId
      ? await tx.$queryRaw<
          Array<{
            id: string;
            eventId: string;
            userId: string;
            status: string;
            checkInCode: string;
            checkedInAt: Date | null;
          }>
        >`
          SELECT "id", "eventId", "userId", "status"::text AS "status", "checkInCode", "checkedInAt"
          FROM "EventRegistration"
          WHERE "id" = ${data.registrationId}::uuid AND "eventId" = ${data.eventId}::uuid
          FOR UPDATE
        `
      : await tx.$queryRaw<
          Array<{
            id: string;
            eventId: string;
            userId: string;
            status: string;
            checkInCode: string;
            checkedInAt: Date | null;
          }>
        >`
          SELECT "id", "eventId", "userId", "status"::text AS "status", "checkInCode", "checkedInAt"
          FROM "EventRegistration"
          WHERE "eventId" = ${data.eventId}::uuid
            AND LOWER("checkInCode") = LOWER(${data.checkInCode!.trim()})
          FOR UPDATE
        `;
    const reg = lockedRegs[0];

    if (!reg) {
      throw new NotFoundError(
        "No matching registration found for this event"
      );
    }

    if (data.checkedIn && reg.status !== "CONFIRMED") {
      throw new BadRequestError(
        `Cannot check in a registration with status ${reg.status}; confirmation is required first`
      );
    }

    if (!data.checkedIn) {
      assertNotVolunteer(
        membership,
        PERMISSIONS.REGISTRATIONS_MANAGE,
        input.actor,
        "undo participant check-ins"
      );
    }

    // Preserve original check-in timestamp on repeated identical check-ins.
    if (data.checkedIn && reg.checkedInAt) {
      await recordAuditLog(
        {
          actorUserId: input.actor.id,
          actorRole: input.actor.roles.join(","),
          action: "club.registration_checkin_repeated",
          targetType: "EventRegistration",
          targetId: reg.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            eventId: reg.eventId,
            checkInCode: reg.checkInCode,
            alreadyCheckedIn: true,
          },
        },
        tx
      );
      return { ...reg, alreadyCheckedIn: true };
    }

    const updated = await tx.eventRegistration.update({
      where: { id: reg.id },
      data: {
        checkedInAt: data.checkedIn ? new Date() : null,
        checkedInById: data.checkedIn ? input.actor.id : null,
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
        action: data.checkedIn
          ? "club.registration_checked_in"
          : "club.registration_unchecked",
        targetType: "EventRegistration",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          eventId: updated.eventId,
          checkInCode: updated.checkInCode,
          checkedIn: Boolean(updated.checkedInAt),
        },
      },
      tx
    );

    return { ...updated, alreadyCheckedIn: false };
  });
}

export async function updateRegistrationByClubMember(input: {
  actor: AuthUserContext;
  registrationId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = clubUpdateRegistrationSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const regLookup = await tx.eventRegistration.findUnique({
      where: { id: input.registrationId },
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
      WHERE "id" = ${input.registrationId}::uuid
      FOR UPDATE
    `;
    const existing = lockedRegs[0];
    if (!existing || !event) {
      throw new NotFoundError("Registration not found");
    }

    if (
      !canOperateClubAssignedEvent(
        input.actor,
        existing.eventId,
        "registrations"
      )
    ) {
      throw new ForbiddenError(
        "You are not authorized to update registrations for this event"
      );
    }

    if (data.status !== undefined) {
      assertNotVolunteer(
        membership,
        PERMISSIONS.REGISTRATIONS_MANAGE,
        input.actor,
        "change registration approval statuses"
      );
    }

    if (data.checkedIn === false) {
      assertNotVolunteer(
        membership,
        PERMISSIONS.REGISTRATIONS_MANAGE,
        input.actor,
        "undo participant check-ins"
      );
    }

    const resultingStatus = data.status ?? existing.status;
    const resultingCheckedIn =
      data.checkedIn !== undefined
        ? data.checkedIn
        : Boolean(existing.checkedInAt);

    if (resultingStatus !== "CONFIRMED" && data.checkedIn === true) {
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
        action: "club.registration_updated",
        targetType: "EventRegistration",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          eventId: updated.eventId,
          previousStatus: existing.status,
          newStatus: updated.status,
          checkedIn: Boolean(updated.checkedInAt) && resultingCheckedIn,
        },
      },
      tx
    );

    return updated;
  });
}

// ============================================================================
// 5. Participation Management (Assigned Events)
// ============================================================================

export async function listParticipationForClubMember(
  actor: AuthUserContext,
  filters?: { eventId?: string }
) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();

  const participationEventIds = actor.eventAssignments
    .filter((a) => a.isActive && a.canTrackParticipation)
    .map((a) => a.eventId);

  if (filters?.eventId) {
    if (!canOperateClubAssignedEvent(actor, filters.eventId, "participation")) {
      throw new ForbiddenError(
        "You lack participation tracking scope for this event"
      );
    }
  }

  const scopedEventIds = filters?.eventId
    ? [filters.eventId]
    : participationEventIds;

  if (scopedEventIds.length === 0) {
    return {
      events: [],
      participants: [],
      records: [],
    };
  }

  const [events, registrations, records] = await Promise.all([
    prisma.event.findMany({
      where: { id: { in: participationEventIds } },
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true, slug: true },
    }),
    prisma.eventRegistration.findMany({
      where: {
        eventId: { in: scopedEventIds },
        status: { in: ["CONFIRMED", "PENDING"] },
      },
      select: {
        eventId: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            studentIdentifier: true,
          },
        },
      },
    }),
    prisma.participationRecord.findMany({
      where: { eventId: { in: scopedEventIds } },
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
          },
        },
        event: { select: { id: true, title: true } },
      },
    }),
  ]);

  const seenUsers = new Map<
    string,
    { id: string; name: string; email: string; studentIdentifier: string | null }
  >();
  for (const reg of registrations) {
    seenUsers.set(reg.user.id, reg.user);
  }

  return {
    events,
    participants: Array.from(seenUsers.values()),
    records,
  };
}

export async function createParticipationByClubMember(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = clubCreateParticipationSchema.parse(input.payload);

  if (!canOperateClubAssignedEvent(input.actor, data.eventId, "participation")) {
    throw new ForbiddenError(
      "You lack active participation tracking scope for this event"
    );
  }

  if (data.points > 0 || data.status === "AWARDED") {
    assertNotVolunteer(
      membership,
      PERMISSIONS.PARTICIPATION_UPDATE,
      input.actor,
      "award points or prize statuses"
    );
  }

  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (tx) => {
      const lockedEvents = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Event" WHERE "id" = ${data.eventId}::uuid FOR UPDATE
      `;
      const event = lockedEvents[0];
      const user = await tx.user.findUnique({
        where: { id: data.userId },
        select: { id: true, status: true },
      });

      if (!event) throw new NotFoundError("Assigned event not found");
      if (!user || user.status !== "ACTIVE") {
        throw new BadRequestError("Participant user not found or suspended");
      }

      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "ParticipationRecord"
        WHERE "userId" = ${data.userId}::uuid
          AND "eventId" = ${data.eventId}::uuid
          AND LOWER(BTRIM("activityType")) = LOWER(BTRIM(${data.activityType}))
        LIMIT 1
      `;
      if (duplicate.length > 0) {
        throw new ConflictError(
          "Participation record already exists for this attendee and activity"
        );
      }

      const record = await tx.participationRecord.create({
        data: {
          userId: data.userId,
          eventId: data.eventId,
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
          action: "club.participation_recorded",
          targetType: "ParticipationRecord",
          targetId: record.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            eventId: record.eventId,
            userId: record.userId,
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

export async function updateParticipationByClubMember(input: {
  actor: AuthUserContext;
  recordId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = clubUpdateParticipationSchema.parse(input.payload);
  const prisma = getPrisma();

  if (
    (data.points !== undefined && data.points > 0) ||
    data.status === "AWARDED"
  ) {
    assertNotVolunteer(
      membership,
      PERMISSIONS.PARTICIPATION_UPDATE,
      input.actor,
      "award points or prize statuses"
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          eventId: string | null;
          status: string;
          points: number;
        }>
      >`
        SELECT "id", "eventId", "status"::text AS "status", "points"
        FROM "ParticipationRecord"
        WHERE "id" = ${input.recordId}::uuid
        FOR UPDATE
      `;
      const existing = locked[0];
      if (!existing) {
        throw new NotFoundError("Participation record not found");
      }
      if (
        !existing.eventId ||
        !canOperateClubAssignedEvent(
          input.actor,
          existing.eventId,
          "participation"
        )
      ) {
        throw new ForbiddenError(
          "You lack active participation tracking scope for this record"
        );
      }

      if (
        membership.memberType === "VOLUNTEER" &&
        !hasPermission(input.actor, PERMISSIONS.PARTICIPATION_UPDATE)
      ) {
        if (existing.points > 0 || existing.status === "AWARDED") {
          throw new ForbiddenError(
            "Volunteer tier cannot modify awarded or scored participation records"
          );
        }
        if (data.points !== undefined && data.points !== existing.points) {
          throw new ForbiddenError(
            "Volunteer tier cannot modify participation points"
          );
        }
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
          action: "club.participation_updated",
          targetType: "ParticipationRecord",
          targetId: updated.id,
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          metadata: {
            eventId: existing.eventId,
            status: updated.status,
            points: updated.points,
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
      throw new ConflictError(
        "Participation record already exists for this attendee and activity"
      );
    }
    throw err;
  }
}

export async function syncParticipationByClubMember(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const membership = requireOrganizingClubMember(input.actor);
  const data = clubSyncParticipationSchema.parse(input.payload);

  if (!canOperateClubAssignedEvent(input.actor, data.eventId, "participation")) {
    throw new ForbiddenError(
      "You lack active participation tracking scope for this event"
    );
  }

  assertNotVolunteer(
    membership,
    PERMISSIONS.PARTICIPATION_UPDATE,
    input.actor,
    "bulk sync participation points"
  );

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const lockedEvents = await tx.$queryRaw<Array<{ id: string; title: string }>>`
      SELECT "id", "title" FROM "Event" WHERE "id" = ${data.eventId}::uuid FOR UPDATE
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

    if (toCreate.length > 0) {
      await tx.participationRecord.createMany({
        data: toCreate.map((userId) => ({
          userId,
          eventId: event.id,
          activityType: `event:${event.title}`,
          status: "ATTENDED",
          points: data.points,
          remarks: "Synced from club check-in desk",
          recordedById: input.actor.id,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.participation_synced",
        targetType: "Event",
        targetId: event.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          createdCount: toCreate.length,
          skippedCount: checkedInRegs.length - toCreate.length,
          points: data.points,
        },
      },
      tx
    );

    return {
      createdCount: toCreate.length,
      skippedCount: checkedInRegs.length - toCreate.length,
    };
  });
}

// ============================================================================
// 6. Gallery and Memory Submissions (Enforces Admin Moderation Queue)
// ============================================================================

export async function listSubmissionsForClubMember(actor: AuthUserContext) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();
  const assignedEventIds = await getMemberAssignedEventIds(actor);

  const [galleryItems, memoryItems, mediaAssets, events] = await Promise.all([
    prisma.galleryItem.findMany({
      where: { submittedById: actor.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        caption: true,
        category: true,
        moderationStatus: true,
        moderatedAt: true,
        isFeatured: true,
        createdAt: true,
        mediaAsset: {
          select: { id: true, originalFilename: true, mimeType: true, isPublic: true },
        },
        event: { select: { id: true, title: true } },
      },
    }),
    prisma.memoryItem.findMany({
      where: { authorId: actor.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        story: true,
        yearOrTag: true,
        moderationStatus: true,
        moderatedAt: true,
        isFeatured: true,
        createdAt: true,
        mediaAsset: {
          select: { id: true, originalFilename: true, mimeType: true, isPublic: true },
        },
      },
    }),
    prisma.mediaAsset.findMany({
      where: {
        deletedAt: null,
        isPublic: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        originalFilename: true,
        mimeType: true,
        isPublic: true,
      },
    }),
    prisma.event.findMany({
      where:
        assignedEventIds.length > 0
          ? {
              OR: [
                { id: { in: assignedEventIds } },
                { publicationStatus: "PUBLISHED", visibility: "PUBLIC" },
              ],
            }
          : { publicationStatus: "PUBLISHED", visibility: "PUBLIC" },
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true },
    }),
  ]);

  return { galleryItems, memoryItems, mediaAssets, events };
}

export async function submitGalleryByClubMember(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requireOrganizingClubMember(input.actor);
  if (!input.actor.roles.includes("ADMIN")) {
    throw new ForbiddenError(
      "Only administrators can upload or submit public gallery photos"
    );
  }
  requirePermission(input.actor, PERMISSIONS.GALLERY_SUBMIT);
  const data = clubSubmitGallerySchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const asset = await tx.mediaAsset.findFirst({
      where: { id: data.mediaAssetId, deletedAt: null },
      select: { id: true, uploadedById: true, isPublic: true, mimeType: true },
    });
    if (!asset) {
      throw new BadRequestError("Referenced media asset does not exist");
    }
    if (asset.uploadedById !== input.actor.id && !asset.isPublic) {
      throw new ForbiddenError(
        "You can only submit media uploaded by yourself or marked public"
      );
    }
    if (!asset.isPublic) {
      throw new BadRequestError(
        "Gallery submissions must reference a public media asset"
      );
    }

    if (data.eventId) {
      const ev = await tx.event.findUnique({
        where: { id: data.eventId },
        select: { id: true },
      });
      if (!ev) {
        throw new BadRequestError("Linked event does not exist");
      }
    }

    // Always force PENDING moderation state — never bypass Admin moderation
    const item = await tx.galleryItem.create({
      data: {
        title: data.title,
        caption: data.caption ?? null,
        category: data.category ?? null,
        mediaAssetId: data.mediaAssetId,
        eventId: data.eventId ?? null,
        submittedById: input.actor.id,
        moderationStatus: "PENDING",
        moderatedById: null,
        moderatedAt: null,
        isFeatured: false,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.gallery_submitted",
        targetType: "GalleryItem",
        targetId: item.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          title: item.title,
          moderationStatus: item.moderationStatus,
        },
      },
      tx
    );

    return item;
  });
}

export async function submitMemoryByClubMember(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requireOrganizingClubMember(input.actor);
  requirePermission(input.actor, PERMISSIONS.MEMORIES_SUBMIT);
  const data = clubSubmitMemorySchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    if (data.mediaAssetId) {
      const asset = await tx.mediaAsset.findFirst({
        where: { id: data.mediaAssetId, deletedAt: null },
        select: { id: true, uploadedById: true, isPublic: true },
      });
      if (!asset) {
        throw new BadRequestError("Referenced media asset does not exist");
      }
      if (asset.uploadedById !== input.actor.id && !asset.isPublic) {
        throw new ForbiddenError(
          "You can only attach media uploaded by yourself or marked public"
        );
      }
      if (!asset.isPublic) {
        throw new BadRequestError(
          "Memory photo attachments must reference a public media asset"
        );
      }
    }

    // Always force PENDING moderation state — never bypass Admin moderation
    const item = await tx.memoryItem.create({
      data: {
        title: data.title,
        story: data.story,
        yearOrTag: data.yearOrTag ?? null,
        mediaAssetId: data.mediaAssetId ?? null,
        authorId: input.actor.id,
        moderationStatus: "PENDING",
        moderatedById: null,
        moderatedAt: null,
        isFeatured: false,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "club.memory_submitted",
        targetType: "MemoryItem",
        targetId: item.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          title: item.title,
          moderationStatus: item.moderationStatus,
        },
      },
      tx
    );

    return item;
  });
}

// ============================================================================
// 7. Internal Announcements (Club Member Read View)
// ============================================================================

export async function listInternalAnnouncementsForClubMember(
  actor: AuthUserContext
) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();
  const now = new Date();

  const items = await prisma.announcement.findMany({
    where: {
      status: "PUBLISHED",
      audience: { in: ["CLUB_MEMBERS", "ALL_INTERNAL", "PUBLIC"] },
      AND: [
        { OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      title: true,
      body: true,
      priority: true,
      audience: true,
      pinned: true,
      publishAt: true,
      expiresAt: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true } },
    },
  });

  const priorityRank: Record<string, number> = {
    URGENT: 0,
    IMPORTANT: 1,
    NORMAL: 2,
  };

  return items.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const rankDiff = (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
}

// ============================================================================
// 8. Activity History (Strictly Scoped to Signed-In Club Member)
// ============================================================================

export async function listMyClubActivityHistory(actor: AuthUserContext) {
  requireOrganizingClubMember(actor);
  const prisma = getPrisma();

  const logs = await prisma.auditLog.findMany({
    where: { actorUserId: actor.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      action: true,
      targetType: true,
      targetId: true,
      requestId: true,
      metadata: true,
      createdAt: true,
    },
  });

  return logs.map((entry) => ({
    ...entry,
    metadata: entry.metadata ? redactSensitiveData(entry.metadata) : null,
  }));
}

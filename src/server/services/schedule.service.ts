import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { formatIstDate } from "@/lib/format/date";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  hasPermission,
  requirePermission,
} from "@/lib/permissions/policy";
import {
  createScheduleItemSchema,
  updateScheduleItemSchema,
} from "@/lib/validation/admin-schemas";
import { recordAuditLog } from "./audit.service";

export async function listScheduleItemsAdmin(
  actor: AuthUserContext,
  filters?: { eventId?: string; isPublished?: boolean }
) {
  if (
    !hasPermission(actor, PERMISSIONS.SCHEDULE_MANAGE) &&
    !hasPermission(actor, PERMISSIONS.EVENTS_READ_ALL)
  ) {
    requirePermission(actor, PERMISSIONS.SCHEDULE_MANAGE);
  }

  const prisma = getPrisma();
  const where: Prisma.ScheduleItemWhereInput = {};
  if (filters?.eventId) {
    where.eventId = filters.eventId;
  }
  if (filters?.isPublished !== undefined) {
    where.isPublished = filters.isPublished;
  }

  return prisma.scheduleItem.findMany({
    where,
    orderBy: [{ dayDate: "asc" }, { startTime: "asc" }, { sortOrder: "asc" }],
    select: {
      id: true,
      eventId: true,
      dayDate: true,
      startTime: true,
      endTime: true,
      title: true,
      description: true,
      venue: true,
      track: true,
      sortOrder: true,
      isPublished: true,
      createdAt: true,
      updatedAt: true,
      event: {
        select: {
          id: true,
          slug: true,
          title: true,
          publicationStatus: true,
        },
      },
      createdBy: {
        select: { id: true, name: true, email: true },
      },
    },
  });
}

const DEFAULT_FESTIVAL_START = "2026-12-01";
const DEFAULT_FESTIVAL_END = "2026-12-12";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function validateScheduleSlot(
  tx: Prisma.TransactionClient,
  params: {
    existingId?: string;
    dayDate: Date;
    startTime: string;
    endTime: string;
    venue: string | null | undefined;
  }
): Promise<Date> {
  if (params.endTime <= params.startTime) {
    throw new BadRequestError("End time must be later than start time");
  }

  let startBound = DEFAULT_FESTIVAL_START;
  let endBound = DEFAULT_FESTIVAL_END;

  const setting = await tx.platformSetting.findUnique({
    where: { key: "event.festival_dates" },
    select: { value: true },
  });
  if (setting && typeof setting.value === "object" && setting.value !== null) {
    const val = setting.value as Record<string, unknown>;
    if (
      typeof val.startDate === "string" &&
      ISO_DATE_RE.test(val.startDate) &&
      typeof val.endDate === "string" &&
      ISO_DATE_RE.test(val.endDate) &&
      val.endDate >= val.startDate
    ) {
      startBound = val.startDate;
      endBound = val.endDate;
    }
  }

  const istDate = formatIstDate(params.dayDate);
  if (!istDate || istDate < startBound || istDate > endBound) {
    throw new BadRequestError(
      `Schedule date (${istDate || "invalid"}) must fall within the festival window (${startBound} to ${endBound} IST)`
    );
  }

  const canonicalDayDate = new Date(`${istDate}T00:00:00.000+05:30`);

  // Serialize concurrent schedule writes to guarantee same-venue overlap detection
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(9402027)`;

  const trimmedVenue = params.venue?.trim();
  if (trimmedVenue) {
    const normalizedVenue = trimmedVenue.toLowerCase();
    const dayWindowStart = new Date(canonicalDayDate.getTime() - 24 * 60 * 60 * 1000);
    const dayWindowEnd = new Date(canonicalDayDate.getTime() + 24 * 60 * 60 * 1000);

    const candidates = await tx.scheduleItem.findMany({
      where: {
        ...(params.existingId ? { id: { not: params.existingId } } : {}),
        venue: { not: null },
        dayDate: { gte: dayWindowStart, lte: dayWindowEnd },
      },
      select: {
        id: true,
        title: true,
        venue: true,
        dayDate: true,
        startTime: true,
        endTime: true,
      },
    });

    const conflict = candidates.find(
      (item) =>
        item.venue &&
        item.venue.trim().toLowerCase() === normalizedVenue &&
        formatIstDate(item.dayDate) === istDate &&
        item.startTime < params.endTime &&
        item.endTime > params.startTime
    );

    if (conflict) {
      throw new ConflictError(
        `Schedule conflict: "${conflict.title}" is already booked at "${conflict.venue}" from ${conflict.startTime} to ${conflict.endTime} on ${istDate}`
      );
    }
  }

  return canonicalDayDate;
}

export async function createScheduleItem(input: {
  actor: AuthUserContext;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SCHEDULE_MANAGE);
  const data = createScheduleItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    if (data.eventId) {
      const event = await tx.event.findUnique({
        where: { id: data.eventId },
        select: { id: true },
      });
      if (!event) {
        throw new BadRequestError("Linked event does not exist");
      }
    }

    const canonicalDayDate = await validateScheduleSlot(tx, {
      dayDate: data.dayDate,
      startTime: data.startTime,
      endTime: data.endTime,
      venue: data.venue,
    });

    const item = await tx.scheduleItem.create({
      data: {
        eventId: data.eventId ?? null,
        dayDate: canonicalDayDate,
        startTime: data.startTime,
        endTime: data.endTime,
        title: data.title,
        description: data.description ?? null,
        venue: data.venue ?? null,
        track: data.track ?? null,
        sortOrder: data.sortOrder,
        isPublished: data.isPublished,
        createdById: input.actor.id,
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "schedule.created",
        targetType: "ScheduleItem",
        targetId: item.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          title: item.title,
          dayDate: item.dayDate.toISOString(),
          isPublished: item.isPublished,
        },
      },
      tx
    );

    return item;
  });
}

export async function updateScheduleItem(input: {
  actor: AuthUserContext;
  scheduleId: string;
  payload: unknown;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SCHEDULE_MANAGE);
  const data = updateScheduleItemSchema.parse(input.payload);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.scheduleItem.findUnique({
      where: { id: input.scheduleId },
    });
    if (!existing) {
      throw new NotFoundError("Schedule item not found");
    }

    const effectiveDayDate = data.dayDate ?? existing.dayDate;
    const effectiveStart = data.startTime ?? existing.startTime;
    const effectiveEnd = data.endTime ?? existing.endTime;
    const effectiveVenue =
      data.venue !== undefined ? data.venue : existing.venue;

    if (data.eventId) {
      const event = await tx.event.findUnique({
        where: { id: data.eventId },
        select: { id: true },
      });
      if (!event) {
        throw new BadRequestError("Linked event does not exist");
      }
    }

    const canonicalDayDate = await validateScheduleSlot(tx, {
      existingId: existing.id,
      dayDate: effectiveDayDate,
      startTime: effectiveStart,
      endTime: effectiveEnd,
      venue: effectiveVenue,
    });

    const updated = await tx.scheduleItem.update({
      where: { id: existing.id },
      data: {
        ...(data.eventId !== undefined ? { eventId: data.eventId } : {}),
        ...(data.dayDate !== undefined ? { dayDate: canonicalDayDate } : {}),
        ...(data.startTime !== undefined ? { startTime: data.startTime } : {}),
        ...(data.endTime !== undefined ? { endTime: data.endTime } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.venue !== undefined ? { venue: data.venue } : {}),
        ...(data.track !== undefined ? { track: data.track } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.isPublished !== undefined ? { isPublished: data.isPublished } : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "schedule.updated",
        targetType: "ScheduleItem",
        targetId: updated.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: {
          title: updated.title,
          isPublished: updated.isPublished,
        },
      },
      tx
    );

    return updated;
  });
}

export async function deleteScheduleItem(input: {
  actor: AuthUserContext;
  scheduleId: string;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  requirePermission(input.actor, PERMISSIONS.SCHEDULE_MANAGE);
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.scheduleItem.findUnique({
      where: { id: input.scheduleId },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundError("Schedule item not found");
    }

    await tx.scheduleItem.delete({
      where: { id: existing.id },
    });

    await recordAuditLog(
      {
        actorUserId: input.actor.id,
        actorRole: input.actor.roles.join(","),
        action: "schedule.deleted",
        targetType: "ScheduleItem",
        targetId: existing.id,
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        metadata: { title: existing.title },
      },
      tx
    );

    return { deletedId: existing.id };
  });
}

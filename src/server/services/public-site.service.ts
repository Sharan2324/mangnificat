import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import { NotFoundError } from "@/lib/errors/app-error";
import {
  FESTIVAL_END_DATE,
  FESTIVAL_START_DATE,
  getCountdownSnapshot,
  getFestivalDays,
  isFestivalDateUnlocked,
  resolveAuthoritativeFestivalConfig,
  type FestivalCountdownConfig,
} from "@/lib/festival/days";
import { formatIstDate } from "@/lib/format/date";
import { logger } from "@/lib/logging/logger";
import {
  canAccessClubCommunityAndGallery,
  canAccessEvent,
  hasPermission,
  hasRole,
  requireClubCommunityAndGalleryAccess,
  type AuthUserContext,
} from "@/lib/permissions/policy";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  DEFAULT_TREE_HERO_MODE,
  SITE_TREE_HERO_MODE_SETTING_KEY,
  parseTreeHeroMode,
  type PublicTreeWishDto,
  type TreeHeroMode,
} from "@/lib/validation/tree-wish-schemas";
import { getPublicTreeWishes } from "./tree-wish.service";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseFestivalReleaseMeta(dataJson: unknown): {
  festivalDay?: number;
  releaseDateIst?: string;
} {
  if (!dataJson || typeof dataJson !== "object" || Array.isArray(dataJson)) {
    return {};
  }
  const obj = dataJson as Record<string, unknown>;
  const festivalDay =
    typeof obj.festivalDay === "number" &&
    Number.isInteger(obj.festivalDay) &&
    obj.festivalDay >= 1 &&
    obj.festivalDay <= 12
      ? obj.festivalDay
      : undefined;
  const releaseDateIst =
    typeof obj.releaseDateIst === "string" && ISO_DATE_RE.test(obj.releaseDateIst)
      ? obj.releaseDateIst
      : undefined;
  return { festivalDay, releaseDateIst };
}

function isSameOriginAudioUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\")
  );
}

export async function getPublicFestivalDates(): Promise<{
  startDate: string;
  endDate: string;
  config: FestivalCountdownConfig;
}> {
  const prisma = getPrisma();
  const setting = await prisma.platformSetting.findFirst({
    where: { key: "event.festival_dates", isPublic: true },
    select: { value: true },
  });

  const config = resolveAuthoritativeFestivalConfig({
    dbSettingValue: setting?.value,
    hasDbSettingRow: Boolean(setting),
    envOpeningAtIso: process.env.MAGNIFICATE_OPENING_AT ?? null,
  });

  return {
    startDate: config.isValid ? config.startDate : FESTIVAL_START_DATE,
    endDate: config.isValid ? config.endDate : FESTIVAL_END_DATE,
    config,
  };
}

export async function getPublicMusicConfig(): Promise<{
  configured: boolean;
  audioUrl: string | null;
  title: string | null;
  artist: string | null;
  caption: string | null;
}> {
  const prisma = getPrisma();
  const setting = await prisma.platformSetting.findFirst({
    where: { key: "site.background_music", isPublic: true },
    select: { value: true },
  });

  if (!setting || typeof setting.value !== "object" || setting.value === null) {
    return {
      configured: false,
      audioUrl: null,
      title: null,
      artist: null,
      caption: null,
    };
  }

  const val = setting.value as Record<string, unknown>;
  const enabled = val.enabled !== false;
  const audioUrl =
    enabled && isSameOriginAudioUrl(val.audioUrl) ? val.audioUrl.trim() : null;

  return {
    configured: Boolean(audioUrl),
    audioUrl,
    title: typeof val.title === "string" ? val.title.slice(0, 120) : null,
    artist: typeof val.artist === "string" ? val.artist.slice(0, 120) : null,
    caption: typeof val.caption === "string" ? val.caption.slice(0, 240) : null,
  };
}

export async function listPublicEventsDirectory(
  actor: AuthUserContext | null,
  filters?: { day?: string; scope?: "upcoming" | "archive" | "all"; now?: Date }
) {
  const prisma = getPrisma();
  const now = filters?.now ?? new Date();
  const isActiveActor = Boolean(actor && actor.status === "ACTIVE");
  const isAdminReader =
    isActiveActor &&
    (hasRole(actor, "ADMIN") || hasPermission(actor, PERMISSIONS.EVENTS_READ_ALL));

  const rawEvents = await prisma.event.findMany({
    where: isAdminReader
      ? undefined
      : isActiveActor
        ? {
            OR: [
              { publicationStatus: "PUBLISHED", visibility: "PUBLIC" },
              { ownerId: actor!.id },
              { assignments: { some: { userId: actor!.id, isActive: true } } },
              {
                publicationStatus: "PUBLISHED",
                visibility: "SELECTED_PARTICIPANTS",
                audienceParticipants: { some: { userId: actor!.id } },
              },
              {
                publicationStatus: "PUBLISHED",
                visibility: "CLUB_ONLY",
                OR: [
                  { clubId: null },
                  {
                    club: {
                      isActive: true,
                      isOrganizingClub: true,
                      memberships: { some: { userId: actor!.id, isActive: true } },
                    },
                  },
                ],
              },
            ],
          }
        : {
            publicationStatus: "PUBLISHED",
            visibility: "PUBLIC",
          },
    orderBy: [{ startsAt: "asc" }],
    take: 200,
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
      metadata: true,
      bannerMediaId: true,
      clubId: true,
      ownerId: true,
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

  const filtered = rawEvents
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
    .map((event) => {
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
        metadata: event.metadata,
        bannerMediaId: safeBannerMediaId,
        dayIst: formatIstDate(event.startsAt),
        isPast: event.endsAt < now,
      };
    });

  return filtered.filter((ev) => {
    if (filters?.day && ev.dayIst !== filters.day) {
      return false;
    }
    if (filters?.scope === "upcoming" && ev.isPast) {
      return false;
    }
    if (filters?.scope === "archive" && !ev.isPast) {
      return false;
    }
    return true;
  });
}

export async function getPublicEventBySlug(
  actor: AuthUserContext | null,
  slug: string
) {
  const prisma = getPrisma();
  const activeActorId =
    actor && actor.status === "ACTIVE" ? actor.id : undefined;

  const event = await prisma.event.findUnique({
    where: { slug },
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
      metadata: true,
      bannerMediaId: true,
      clubId: true,
      ownerId: true,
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
      scheduleItems: {
        where: { isPublished: true },
        orderBy: [{ dayDate: "asc" }, { startTime: "asc" }, { sortOrder: "asc" }],
        select: {
          id: true,
          dayDate: true,
          startTime: true,
          endTime: true,
          title: true,
          description: true,
          venue: true,
          track: true,
        },
      },
      galleryItems: {
        where: {
          moderationStatus: "APPROVED",
          mediaAsset: { isPublic: true, deletedAt: null },
        },
        orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
        take: 12,
        select: {
          id: true,
          title: true,
          caption: true,
          category: true,
          mediaAssetId: true,
          isFeatured: true,
          mediaAsset: {
            select: { altText: true, mimeType: true },
          },
        },
      },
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

  const safeBannerMediaId =
    event.bannerMediaId &&
    (!event.bannerMedia ||
      event.bannerMedia.deletedAt !== null ||
      (event.visibility === "PUBLIC" && !event.bannerMedia.isPublic))
      ? null
      : event.bannerMediaId;

  const canViewMemberGallery = canAccessClubCommunityAndGallery(actor);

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
    metadata: event.metadata,
    bannerMediaId: safeBannerMediaId,
    dayIst: formatIstDate(event.startsAt),
    scheduleItems: event.scheduleItems,
    galleryItems: canViewMemberGallery ? event.galleryItems : [],
  };
}

export async function listClubGalleryItems(
  actor: AuthUserContext | null | undefined,
  filters?: {
    eventSlug?: string;
    category?: string;
    limit?: number;
  }
) {
  requireClubCommunityAndGalleryAccess(actor);
  const prisma = getPrisma();
  const rows = await prisma.galleryItem.findMany({
    where: {
      moderationStatus: "APPROVED",
      mediaAsset: { isPublic: true, deletedAt: null },
      ...(filters?.category ? { category: filters.category } : {}),
      ...(filters?.eventSlug
        ? {
            event: {
              slug: filters.eventSlug,
              publicationStatus: "PUBLISHED",
              visibility: "PUBLIC",
            },
          }
        : {}),
    },
    orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(filters?.limit ?? 100, 1), 200),
    select: {
      id: true,
      title: true,
      caption: true,
      category: true,
      mediaAssetId: true,
      isFeatured: true,
      sortOrder: true,
      createdAt: true,
      mediaAsset: {
        select: { altText: true, mimeType: true, originalFilename: true },
      },
      event: {
        select: {
          slug: true,
          title: true,
          publicationStatus: true,
          visibility: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    caption: row.caption,
    category: row.category,
    mediaAssetId: row.mediaAssetId,
    isFeatured: row.isFeatured,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    altText: row.mediaAsset.altText ?? row.title,
    mimeType: row.mediaAsset.mimeType,
    event:
      row.event &&
      row.event.publicationStatus === "PUBLISHED" &&
      row.event.visibility === "PUBLIC"
        ? { slug: row.event.slug, title: row.event.title }
        : null,
  }));
}

export async function listClubMemories(
  actor: AuthUserContext | null | undefined,
  limit = 24
) {
  requireClubCommunityAndGalleryAccess(actor);
  const prisma = getPrisma();
  const rows = await prisma.memoryItem.findMany({
    where: {
      moderationStatus: "APPROVED",
      OR: [
        { mediaAssetId: null },
        { mediaAsset: { isPublic: true, deletedAt: null } },
      ],
    },
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(limit, 1), 100),
    select: {
      id: true,
      title: true,
      story: true,
      yearOrTag: true,
      mediaAssetId: true,
      isFeatured: true,
      createdAt: true,
      mediaAsset: {
        select: { altText: true, isPublic: true, deletedAt: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    story: row.story,
    yearOrTag: row.yearOrTag,
    mediaAssetId:
      row.mediaAsset && row.mediaAsset.isPublic && !row.mediaAsset.deletedAt
        ? row.mediaAssetId
        : null,
    isFeatured: row.isFeatured,
    createdAt: row.createdAt,
    altText: row.mediaAsset?.altText ?? row.title,
  }));
}

export async function listPublicScheduleItems(filters?: {
  day?: string;
  now?: Date;
}) {
  const prisma = getPrisma();
  const now = filters?.now ?? new Date();
  const currentIst = formatIstDate(now);

  const items = await prisma.scheduleItem.findMany({
    where: {
      isPublished: true,
      OR: [
        { eventId: null },
        { event: { publicationStatus: "PUBLISHED", visibility: "PUBLIC" } },
      ],
    },
    orderBy: [{ dayDate: "asc" }, { startTime: "asc" }, { sortOrder: "asc" }],
    take: 300,
    select: {
      id: true,
      dayDate: true,
      startTime: true,
      endTime: true,
      title: true,
      description: true,
      venue: true,
      track: true,
      sortOrder: true,
      event: {
        select: { slug: true, title: true },
      },
    },
  });

  return items
    .map((item) => {
      const dayIst = formatIstDate(item.dayDate);
      return {
        id: item.id,
        dayDate: item.dayDate,
        dayIst,
        isPastDay: dayIst < currentIst,
        isToday: dayIst === currentIst,
        startTime: item.startTime,
        endTime: item.endTime,
        title: item.title,
        description: item.description,
        venue: item.venue,
        track: item.track,
        event: item.event,
      };
    })
    .filter((item) => (filters?.day ? item.dayIst === filters.day : true));
}

export async function listPublicAnnouncements(now = new Date()) {
  const prisma = getPrisma();
  return prisma.announcement.findMany({
    where: {
      status: "PUBLISHED",
      audience: "PUBLIC",
      AND: [
        { OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    orderBy: [{ pinned: "desc" }, { publishAt: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      title: true,
      body: true,
      priority: true,
      pinned: true,
      publishAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}

export async function listPublicContentBlocks(
  now = new Date(),
  festivalStartDate = FESTIVAL_START_DATE
) {
  const prisma = getPrisma();
  const blocks = await prisma.publicContentBlock.findMany({
    where: { isPublished: true },
    orderBy: [{ section: "asc" }, { sortOrder: "asc" }, { key: "asc" }],
    take: 100,
    select: {
      id: true,
      key: true,
      section: true,
      title: true,
      subtitle: true,
      body: true,
      dataJson: true,
      sortOrder: true,
      updatedAt: true,
    },
  });

  const startMs = new Date(`${festivalStartDate}T00:00:00.000+05:30`).getTime();
  return blocks.filter((block) => {
    const meta = parseFestivalReleaseMeta(block.dataJson);
    if (meta.releaseDateIst) {
      return isFestivalDateUnlocked(meta.releaseDateIst, now);
    }
    if (meta.festivalDay !== undefined) {
      const targetMs = startMs + (meta.festivalDay - 1) * 86400 * 1000;
      const targetIst = formatIstDate(new Date(targetMs));
      return isFestivalDateUnlocked(targetIst, now);
    }
    return true;
  });
}

export type Phase5AHomepageTreeMode = "legacy" | "2d";

export function resolvePhase5AHomepageTreeMode(
  rawValue: unknown
): Phase5AHomepageTreeMode {
  const parsed = parseTreeHeroMode(rawValue, DEFAULT_TREE_HERO_MODE);
  return parsed === "2d" ? "2d" : "legacy";
}

export function resolveHomepageTreeMode(rawValue: unknown): TreeHeroMode {
  return parseTreeHeroMode(rawValue, DEFAULT_TREE_HERO_MODE);
}

export async function getPublicTreeHeroMode(): Promise<TreeHeroMode> {
  try {
    const prisma = getPrisma();
    const setting = await prisma.platformSetting.findFirst({
      where: { key: SITE_TREE_HERO_MODE_SETTING_KEY, isPublic: true },
      select: { value: true },
    });
    return resolveHomepageTreeMode(setting?.value);
  } catch {
    return "legacy";
  }
}

export async function getPublicHomepageSnapshot(
  actor: AuthUserContext | null,
  now = new Date()
) {
  const [festivalDates, treeHeroMode] = await Promise.all([
    getPublicFestivalDates(),
    getPublicTreeHeroMode(),
  ]);
  const canViewMemberSpaces = canAccessClubCommunityAndGallery(actor);
  const [
    events,
    galleryItems,
    memories,
    announcements,
    scheduleItems,
    contentBlocks,
    musicConfig,
    treeWishesResult,
  ] = await Promise.all([
    listPublicEventsDirectory(actor, { now }),
    canViewMemberSpaces ? listClubGalleryItems(actor, { limit: 8 }) : Promise.resolve([]),
    canViewMemberSpaces ? listClubMemories(actor, 6) : Promise.resolve([]),
    listPublicAnnouncements(now),
    listPublicScheduleItems({ now }),
    listPublicContentBlocks(now, festivalDates.startDate),
    getPublicMusicConfig(),
    treeHeroMode === "2d" || treeHeroMode === "3d"
      ? getPublicTreeWishes()
          .then((wishes) => ({ wishes, error: false }))
          .catch((err: unknown) => {
            logger.warn("Unable to load public tree wishes for homepage", {
              route: "/",
              error: err,
            });
            return { wishes: [] as PublicTreeWishDto[], error: true };
          })
      : Promise.resolve({ wishes: [] as PublicTreeWishDto[], error: false }),
  ]);

  const countdown = getCountdownSnapshot(now, festivalDates.config);
  const festivalDays = getFestivalDays(
    now,
    festivalDates.startDate,
    festivalDates.endDate
  );

  return {
    festivalDates,
    countdown,
    festivalDays,
    events,
    featuredGallery: galleryItems,
    featuredMemories: memories,
    announcements: announcements.slice(0, 6),
    scheduleItems: scheduleItems.slice(0, 12),
    contentBlocks,
    musicConfig,
    treeHeroMode,
    treeWishes: treeWishesResult.wishes,
    treeWishError: treeWishesResult.error,
  };
}

export async function getPublicCountdownPageData(now = new Date()) {
  const prisma = getPrisma();
  const festivalDates = await getPublicFestivalDates();
  const [musicConfig, publicEventCount, contentBlocks] = await Promise.all([
    getPublicMusicConfig(),
    prisma.event.count({
      where: { publicationStatus: "PUBLISHED", visibility: "PUBLIC" },
    }),
    listPublicContentBlocks(now, festivalDates.startDate),
  ]);

  const countdown = getCountdownSnapshot(now, festivalDates.config);

  return {
    festivalDates,
    countdown,
    musicConfig,
    publicEventCount,
    highlightBlocks: contentBlocks.slice(0, 4).map((block) => ({
      id: block.id,
      section: block.section,
      title: block.title,
      subtitle: block.subtitle,
      body: block.body,
    })),
  };
}

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "@/lib/auth/crypto";
import { getPrisma } from "@/lib/db/prisma";
import {
  clearMockSessionCookie,
  getRequest,
  jsonPostRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as publicOverviewGet } from "@/app/api/public/overview/route";
import { GET as publicGalleryGet } from "@/app/api/public/gallery/route";
import { GET as galleryGet } from "@/app/api/gallery/route";
import { GET as publicScheduleGet } from "@/app/api/public/schedule/route";
import { GET as publicAnnouncementsGet } from "@/app/api/public/announcements/route";
import {
  getPublicEventBySlug,
  listPublicContentBlocks,
} from "@/server/services/public-site.service";

describe("Phase 4 Public API & Strict Privacy Boundary Suite", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  }, 60_000);

  afterAll(async () => {
    await stopIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetIsolatedTestDatabase();
    clearMockSessionCookie();
  });

  it("exposes strictly published PUBLIC data while withholding private assets, non-public events, unapproved gallery items, internal notices, and future IST blocks", async () => {
    const prisma = getPrisma();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const memberRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });

    const admin = await prisma.user.create({
      data: {
        email: "admin.p4@college.edu",
        name: "Phase 4 Admin",
        passwordHash: await hashPassword("AdminPass2026!"),
        status: "ACTIVE",
        userRoles: { create: { roleId: adminRole.id } },
      },
    });
    const club = await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificate Organizing Club",
        isActive: true,
        isOrganizingClub: true,
      },
    });
    const member = await prisma.user.create({
      data: {
        email: "member.p4@college.edu",
        name: "Club Member",
        passwordHash: await hashPassword("MemberPass2026!"),
        status: "ACTIVE",
        userRoles: { create: { roleId: memberRole.id } },
        clubMemberships: {
          create: { clubId: club.id, memberType: "ORGANIZING_TEAM", isActive: true },
        },
      },
    });

    const publicAsset = await prisma.mediaAsset.create({
      data: {
        storageProvider: "LOCAL",
        storageKey: "2026/12/public-choir.png",
        originalFilename: "choir.png",
        mimeType: "image/png",
        sizeBytes: 1200,
        sha256: "a".repeat(64),
        altText: "Christmas Choir Stage",
        uploadedById: admin.id,
        isPublic: true,
      },
    });
    const privateAsset = await prisma.mediaAsset.create({
      data: {
        storageProvider: "LOCAL",
        storageKey: "2026/12/private-roster.png",
        originalFilename: "private.png",
        mimeType: "image/png",
        sizeBytes: 900,
        sha256: "b".repeat(64),
        altText: "Internal Draft",
        uploadedById: admin.id,
        isPublic: false,
      },
    });

    const publicEvent = await prisma.event.create({
      data: {
        slug: "starlight-carols",
        title: "Starlight Carols",
        description: "Campus evening carol showcase.",
        venue: "Main Auditorium",
        startsAt: new Date("2026-12-03T18:00:00+05:30"),
        endsAt: new Date("2026-12-03T20:00:00+05:30"),
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        bannerMediaId: publicAsset.id,
        ownerId: admin.id,
        clubId: club.id,
      },
    });
    const clubEvent = await prisma.event.create({
      data: {
        slug: "crew-internal-rehearsal",
        title: "Crew Internal Rehearsal",
        description: "Backstage ops briefing.",
        startsAt: new Date("2026-12-04T10:00:00+05:30"),
        endsAt: new Date("2026-12-04T12:00:00+05:30"),
        publicationStatus: "PUBLISHED",
        visibility: "CLUB_ONLY",
        ownerId: admin.id,
        clubId: club.id,
      },
    });
    await prisma.event.create({
      data: {
        slug: "secret-draft-event",
        title: "Secret Draft Event",
        description: "Not published yet.",
        startsAt: new Date("2026-12-05T10:00:00+05:30"),
        endsAt: new Date("2026-12-05T12:00:00+05:30"),
        publicationStatus: "DRAFT",
        visibility: "PUBLIC",
        ownerId: admin.id,
      },
    });

    // Gallery items: 1 approved+public, 1 approved+private (should NEVER show), 1 pending+public
    await prisma.galleryItem.createMany({
      data: [
        {
          title: "Approved Lanterns",
          mediaAssetId: publicAsset.id,
          eventId: publicEvent.id,
          submittedById: admin.id,
          moderationStatus: "APPROVED",
          isFeatured: true,
        },
        {
          title: "Private Asset Leak Guard",
          mediaAssetId: privateAsset.id,
          eventId: publicEvent.id,
          submittedById: admin.id,
          moderationStatus: "APPROVED",
        },
        {
          title: "Pending Photo",
          mediaAssetId: publicAsset.id,
          submittedById: admin.id,
          moderationStatus: "PENDING",
        },
      ],
    });

    // Schedule items: 1 public published, 1 club-only event schedule, 1 unpublished draft
    await prisma.scheduleItem.createMany({
      data: [
        {
          eventId: publicEvent.id,
          dayDate: new Date("2026-12-03T00:00:00+05:30"),
          startTime: "18:00",
          endTime: "19:30",
          title: "Choir Performance Slot",
          venue: "Main Auditorium",
          isPublished: true,
          createdById: admin.id,
        },
        {
          eventId: clubEvent.id,
          dayDate: new Date("2026-12-04T00:00:00+05:30"),
          startTime: "10:00",
          endTime: "11:00",
          title: "Internal Backstage Slot",
          isPublished: true,
          createdById: admin.id,
        },
        {
          eventId: publicEvent.id,
          dayDate: new Date("2026-12-03T00:00:00+05:30"),
          startTime: "20:00",
          endTime: "21:00",
          title: "Unpublished Draft Slot",
          isPublished: false,
          createdById: admin.id,
        },
      ],
    });

    // Announcements: 1 public published vs 1 CLUB_MEMBERS notice
    await prisma.announcement.createMany({
      data: [
        {
          title: "Public Tree Lighting Notice",
          body: "Join us in the quad at 6 PM IST.",
          audience: "PUBLIC",
          status: "PUBLISHED",
          pinned: true,
          createdById: admin.id,
        },
        {
          title: "Internal Volunteer Duty Roster",
          body: "Secret volunteer schedule.",
          audience: "CLUB_MEMBERS",
          status: "PUBLISHED",
          createdById: admin.id,
        },
      ],
    });

    // Public content blocks: 1 general, 1 unlocked Day 1 (Dec 1), 1 future Day 10 (Dec 10)
    await prisma.publicContentBlock.createMany({
      data: [
        {
          key: "hero.intro",
          section: "highlights",
          title: "Festival Highlights",
          body: "Approved intro copy.",
          isPublished: true,
          updatedById: admin.id,
        },
        {
          key: "chapter.day1",
          section: "daily_reveal",
          title: "Day 1 Opening Note",
          body: "Released Dec 1.",
          dataJson: { festivalDay: 1 },
          isPublished: true,
          updatedById: admin.id,
        },
        {
          key: "chapter.day10",
          section: "daily_reveal",
          title: "Day 10 Surprise",
          body: "Locked until Dec 10 IST.",
          dataJson: { festivalDay: 10 },
          isPublished: true,
          updatedById: admin.id,
        },
      ],
    });

    // Background music config (only valid same-origin paths allowed)
    await prisma.platformSetting.create({
      data: {
        key: "site.background_music",
        category: "public_ui",
        isPublic: true,
        value: {
          enabled: true,
          audioUrl: "/audio/carol-theme.mp3",
          title: "Winter Bells",
        },
        updatedById: admin.id,
      },
    });

    // 1. Guest requests to public endpoints succeed without auth and strictly filter data
    const overviewRes = await publicOverviewGet(
      getRequest("http://127.0.0.1:3100/api/public/overview"),
      {}
    );
    expect(overviewRes.status).toBe(200);
    const overviewData = (await overviewRes.json()).data;
    expect(overviewData.featuredGallery).toEqual([]);
    expect(overviewData.featuredMemories).toEqual([]);
    expect(overviewData.events.map((e: { slug: string }) => e.slug)).toEqual([
      "starlight-carols",
    ]);
    expect(overviewData.musicConfig).toMatchObject({
      configured: true,
      audioUrl: "/audio/carol-theme.mp3",
      title: "Winter Bells",
    });
    expect(overviewData.countdown).toMatchObject({
      configStatus: "PERIOD_START",
      openingTimeConfigured: false,
      startDateIst: "2026-12-01",
      endDateIst: "2026-12-12",
    });
    expect(overviewData.countdown.days).toBeGreaterThanOrEqual(0);
    expect(overviewData.countdown.seconds).toBeGreaterThanOrEqual(0);

    // Gallery API endpoints reject unauthenticated guests with 401
    expect(
      (await publicGalleryGet(getRequest("http://127.0.0.1:3100/api/public/gallery"), {})).status
    ).toBe(401);
    expect(
      (await galleryGet(getRequest("http://127.0.0.1:3100/api/gallery"), {})).status
    ).toBe(401);

    const schedRes = await publicScheduleGet(
      getRequest("http://127.0.0.1:3100/api/public/schedule?day=2026-12-03"),
      {}
    );
    expect(schedRes.status).toBe(200);
    expect((await schedRes.json()).data.items.map((i: { title: string }) => i.title)).toEqual([
      "Choir Performance Slot",
    ]);

    const annRes = await publicAnnouncementsGet(
      getRequest("http://127.0.0.1:3100/api/public/announcements"),
      {}
    );
    expect(annRes.status).toBe(200);
    expect(
      (await annRes.json()).data.announcements.map((a: { title: string }) => a.title)
    ).toEqual(["Public Tree Lighting Notice"]);

    // 2. Guest cannot access CLUB_ONLY or DRAFT slugs via getPublicEventBySlug
    await expect(getPublicEventBySlug(null, "starlight-carols")).resolves.toMatchObject({
      slug: "starlight-carols",
    });
    await expect(getPublicEventBySlug(null, "crew-internal-rehearsal")).rejects.toThrow(
      "Event not found"
    );
    await expect(getPublicEventBySlug(null, "secret-draft-event")).rejects.toThrow(
      "Event not found"
    );

    // Authorized club member CAN view CLUB_ONLY event
    const loginRes = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: member.email,
        password: "MemberPass2026!",
      }),
      {}
    );
    const token = loginRes.headers.get("set-cookie")?.match(/magnificate_session=([^;]+)/)?.[1] ?? "";
    setMockSessionCookie(token);
    const memberCtx = await getCurrentAuthContext();
    expect(memberCtx).not.toBeNull();
    await expect(
      getPublicEventBySlug(memberCtx!.user, "crew-internal-rehearsal")
    ).resolves.toMatchObject({ slug: "crew-internal-rehearsal" });

    // Authorized club member CAN view club gallery endpoints without leaking private/pending items
    const memberGalRes = await galleryGet(
      getRequest("http://127.0.0.1:3100/api/gallery"),
      {}
    );
    expect(memberGalRes.status).toBe(200);
    expect(
      (await memberGalRes.json()).data.items.map((i: { title: string }) => i.title)
    ).toEqual(["Approved Lanterns"]);
    const legacyGalRes = await publicGalleryGet(
      getRequest("http://127.0.0.1:3100/api/public/gallery"),
      {}
    );
    expect(legacyGalRes.status).toBe(200);
    clearMockSessionCookie();

    // 3. Midnight Asia/Kolkata gate on daily_reveal content blocks
    const blocksOnDec2 = await listPublicContentBlocks(new Date("2026-12-02T10:00:00+05:30"));
    expect(blocksOnDec2.map((b) => b.key)).toEqual(["chapter.day1", "hero.intro"]);

    const blocksOnDec10 = await listPublicContentBlocks(new Date("2026-12-10T00:00:00+05:30"));
    expect(blocksOnDec10.map((b) => b.key)).toEqual([
      "chapter.day1",
      "chapter.day10",
      "hero.intro",
    ]);
  });

  it("reflects configurable event.festival_dates opening time and handles malformed payloads gracefully on GET /api/public/overview", async () => {
    const prisma = getPrisma();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const admin = await prisma.user.create({
      data: {
        email: "countdown.admin@college.edu",
        name: "Countdown Admin",
        passwordHash: await hashPassword("AdminPass2026!"),
        status: "ACTIVE",
        userRoles: { create: { roleId: adminRole.id } },
      },
    });

    await prisma.platformSetting.create({
      data: {
        key: "event.festival_dates",
        category: "festival",
        isPublic: true,
        value: {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: "2026-12-01T09:30:00+05:30",
        },
        updatedById: admin.id,
      },
    });

    const configuredRes = await publicOverviewGet(
      getRequest("http://127.0.0.1:3100/api/public/overview"),
      {}
    );
    expect(configuredRes.status).toBe(200);
    const configuredCountdown = (await configuredRes.json()).data.countdown;
    expect(configuredCountdown).toMatchObject({
      configStatus: "CONFIRMED",
      openingTimeConfigured: true,
      startDateIst: "2026-12-01",
      endDateIst: "2026-12-12",
    });
    expect(Date.parse(configuredCountdown.openingAtIso)).toBe(
      Date.parse("2026-12-01T09:30:00+05:30")
    );
    expect(configuredCountdown.openingLabelIst).toContain("IST");
    expect(Number.isInteger(configuredCountdown.days)).toBe(true);
    expect(Number.isInteger(configuredCountdown.seconds)).toBe(true);

    // Malformed override without timezone offset degrades gracefully instead of crashing or emitting NaN
    await prisma.platformSetting.update({
      where: { key: "event.festival_dates" },
      data: {
        value: {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: "2026-12-01T09:30:00",
        },
      },
    });

    const malformedRes = await publicOverviewGet(
      getRequest("http://127.0.0.1:3100/api/public/overview"),
      {}
    );
    expect(malformedRes.status).toBe(200);
    const malformedCountdown = (await malformedRes.json()).data.countdown;
    expect(malformedCountdown).toMatchObject({
      phase: "UNAVAILABLE",
      configStatus: "INVALID",
      openingTimeConfigured: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });
});

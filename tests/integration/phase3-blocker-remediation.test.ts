import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { hashPassword } from "@/lib/auth/crypto";
import {
  clearMockSessionCookie,
  extractSessionTokenFromResponse,
  getRequest,
  jsonDeleteRequest,
  jsonPatchRequest,
  jsonPostRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  GET as publicEventsGet,
  POST as eventsPost,
} from "@/app/api/events/route";
import { GET as publicEventByIdGet } from "@/app/api/events/[id]/route";
import { POST as registerEventPost } from "@/app/api/events/[id]/register/route";
import {
  PATCH as adminEventPatch,
} from "@/app/api/admin/events/[id]/route";
import { DELETE as adminEventAssignDelete } from "@/app/api/admin/events/[id]/assignments/route";
import { PATCH as adminRegPatch } from "@/app/api/admin/registrations/route";
import { POST as adminPartPost } from "@/app/api/admin/participation/route";
import { PATCH as adminPartPatch } from "@/app/api/admin/participation/[id]/route";
import { POST as adminPartSyncPost } from "@/app/api/admin/participation/sync/route";
import {
  POST as adminSchedulePost,
} from "@/app/api/admin/schedule/route";
import { PATCH as adminSchedulePatch } from "@/app/api/admin/schedule/[id]/route";
import {
  POST as adminHuntPost,
} from "@/app/api/admin/treasure-hunt/route";
import { PATCH as adminHuntPatch } from "@/app/api/admin/treasure-hunt/[id]/route";
import {
  PATCH as adminHuntCluePatch,
  POST as adminHuntCluePost,
} from "@/app/api/admin/treasure-hunt/[id]/clues/route";
import { POST as adminHuntVerifyPost } from "@/app/api/admin/treasure-hunt/[id]/verify/route";
import { POST as mediaPost } from "@/app/api/media/route";
import { GET as mediaGet } from "@/app/api/media/[id]/route";
import { POST as adminGalleryPost } from "@/app/api/admin/gallery/route";
import { PATCH as adminGalleryPatch } from "@/app/api/admin/gallery/[id]/route";
import { POST as adminMemoriesPost } from "@/app/api/admin/memories/route";
import { PATCH as adminMemoriesPatch } from "@/app/api/admin/memories/[id]/route";
import { POST as submitLetterPost } from "@/app/api/letters/route";
import { DELETE as deleteLetterAdmin } from "@/app/api/admin/letters/[id]/route";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

async function seedActors() {
  const prisma = await startIsolatedTestDatabase();
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
  const stuRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
  const pw = await hashPassword("Remediation2026!");

  const orgClub =
    (await prisma.club.findFirst({
      where: { isOrganizingClub: true, isActive: true },
    })) ??
    (await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificate Organizing Club",
        isOrganizingClub: true,
        isActive: true,
      },
    }));

  const admin = await prisma.user.create({
    data: { email: "admin.rem@college.edu", name: "Admin Rem", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

  const clubMember = await prisma.user.create({
    data: { email: "member.rem@college.edu", name: "Member Rem", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: clubMember.id, roleId: clubRole.id } });
  await prisma.clubMembership.create({
    data: { clubId: orgClub.id, userId: clubMember.id, memberType: "ORGANIZING_TEAM" },
  });

  const students = [];
  for (let i = 1; i <= 5; i++) {
    const s = await prisma.user.create({
      data: {
        email: `stu${i}.rem@college.edu`,
        name: `Student ${i}`,
        passwordHash: pw,
        status: i === 5 ? "SUSPENDED" : "ACTIVE",
      },
    });
    await prisma.userRole.create({ data: { userId: s.id, roleId: stuRole.id } });
    students.push(s);
  }

  return { prisma, admin, clubMember, orgClub, students };
}

async function loginAs(email: string) {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "Remediation2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

async function uploadTestMedia(token: string, isPublic: boolean) {
  setMockSessionCookie(token);
  const form = new FormData();
  form.set(
    "file",
    new Blob([PNG_BYTES], { type: "image/png" }),
    isPublic ? "public-banner.png" : "private-draft.png"
  );
  form.set("isPublic", String(isPublic));

  const res = await mediaPost(
    new Request("http://127.0.0.1:3100/api/media", {
      method: "POST",
      headers: {
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
        "x-requested-with": "fetch",
      },
      body: form,
    }),
    {}
  );
  expect(res.status).toBe(201);
  return (await res.json()).data.asset.id as string;
}

describe("Phase 3 Blocker Remediation Adversarial Integration & Concurrency Suite", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  beforeEach(async () => {
    clearMockSessionCookie();
    await resetIsolatedTestDatabase();
  });

  afterAll(async () => {
    await stopIsolatedTestDatabase();
  });

  it("enforces team-size [min, max], public DTO completeness, private-media blocking, and SQL CHECK invariants", async () => {
    const { prisma, students, clubMember } = await seedActors();
    const adminToken = await loginAs("admin.rem@college.edu");
    const s1Token = await loginAs(students[0]!.email);
    const s4Token = await loginAs(students[3]!.email);

    const publicBannerId = await uploadTestMedia(adminToken, true);
    const privateMediaId = await uploadTestMedia(adminToken, false);

    // MAG-P2-DEF-004: PUBLIC event rejects private banner on create
    setMockSessionCookie(adminToken);
    const privPubEv = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "private-banner-pub-fail",
        title: "Public With Private Banner",
        description: "Must fail server validation when private media attached.",
        startsAt: "2026-12-04T10:00:00+05:30",
        endsAt: "2026-12-04T12:00:00+05:30",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        bannerMediaId: privateMediaId,
      }),
      {}
    );
    expect(privPubEv.status).toBe(400);

    // MAG-P2-DEF-004: CLUB_ONLY with private banner cannot flip to PUBLIC
    const clubOnlyEv = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "club-private-ev",
        title: "Club Event",
        description: "Club-only draft with private banner image.",
        startsAt: "2026-12-04T10:00:00+05:30",
        endsAt: "2026-12-04T12:00:00+05:30",
        publicationStatus: "PUBLISHED",
        visibility: "CLUB_ONLY",
        teamSizeMin: 2,
        teamSizeMax: 3,
        bannerMediaId: privateMediaId,
      }),
      {}
    );
    expect(clubOnlyEv.status).toBe(201);
    const clubEvId = (await clubOnlyEv.json()).data.event.id as string;

    const flipRes = await adminEventPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/events/${clubEvId}`, {
        visibility: "PUBLIC",
      }),
      { params: Promise.resolve({ id: clubEvId }) }
    );
    expect(flipRes.status).toBe(400);

    // CLUB_ONLY event rejects team containing non-club student
    setMockSessionCookie(await loginAs(clubMember.email));
    const clubBadTeam = await registerEventPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/events/${clubEvId}/register`, {
        teamMemberIds: [students[0]!.id],
      }),
      { params: Promise.resolve({ id: clubEvId }) }
    );
    expect(clubBadTeam.status).toBe(400);

    // Gallery & Memories private asset rejection (direct APPROVED and PENDING->APPROVED)
    setMockSessionCookie(adminToken);
    expect(
      (
        await adminGalleryPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/gallery", {
            title: "Direct Approved Private",
            mediaAssetId: privateMediaId,
            moderationStatus: "APPROVED",
          }),
          {}
        )
      ).status
    ).toBe(400);

    const pendingGal = await adminGalleryPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/gallery", {
        title: "Pending Private Gallery",
        mediaAssetId: privateMediaId,
        moderationStatus: "PENDING",
      }),
      {}
    );
    expect(pendingGal.status).toBe(201);
    const pendingGalId = (await pendingGal.json()).data.item.id as string;

    expect(
      (
        await adminGalleryPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/admin/gallery/${pendingGalId}`,
            { moderationStatus: "APPROVED" }
          ),
          { params: Promise.resolve({ id: pendingGalId }) }
        )
      ).status
    ).toBe(400);

    expect(
      (
        await adminMemoriesPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/memories", {
            title: "Memory With Private Media",
            story: "A festive memory attempting to embed a private media file.",
            mediaAssetId: privateMediaId,
            moderationStatus: "APPROVED",
          }),
          {}
        )
      ).status
    ).toBe(400);

    const pendingMem = await adminMemoriesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/memories", {
        title: "Pending Private Memory",
        story: "Pending story with private media attachment before approval.",
        mediaAssetId: privateMediaId,
        moderationStatus: "PENDING",
      }),
      {}
    );
    expect(pendingMem.status).toBe(201);
    const pendingMemId = (await pendingMem.json()).data.item.id as string;

    expect(
      (
        await adminMemoriesPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/admin/memories/${pendingMemId}`,
            { moderationStatus: "APPROVED" }
          ),
          { params: Promise.resolve({ id: pendingMemId }) }
        )
      ).status
    ).toBe(400);

    // MAG-P1-DEF-005: Valid PUBLIC team event DTO & team registration rules
    const teamEvRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "choir-trio-contest",
        title: "Christmas Choir Trio",
        description: "Three-member festive vocal trio competition.",
        startsAt: "2026-12-05T14:00:00+05:30",
        endsAt: "2026-12-05T17:00:00+05:30",
        registrationOpensAt: "2026-11-20T09:00:00+05:30",
        registrationClosesAt: "2026-12-05T12:00:00+05:30",
        teamSizeMin: 3,
        teamSizeMax: 4,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        bannerMediaId: publicBannerId,
      }),
      {}
    );
    expect(teamEvRes.status).toBe(201);
    const teamEvId = (await teamEvRes.json()).data.event.id as string;

    // Guest GET /api/events and /api/events/[id] include DTO metadata
    clearMockSessionCookie();
    const pubList = await (
      await publicEventsGet(getRequest("http://127.0.0.1:3100/api/events"), {})
    ).json();
    const dto = pubList.data.events.find((e: { id: string }) => e.id === teamEvId);
    expect(dto.registrationOpensAt).toBeTruthy();
    expect(dto.registrationClosesAt).toBeTruthy();
    expect(dto.bannerMediaId).toBe(publicBannerId);

    const singleDto = (
      await (
        await publicEventByIdGet(
          getRequest(`http://127.0.0.1:3100/api/events/${teamEvId}`),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).json()
    ).data.event;
    expect(singleDto.registrationOpensAt).toBeTruthy();
    expect(singleDto.registrationClosesAt).toBeTruthy();
    expect(singleDto.bannerMediaId).toBe(publicBannerId);

    // Guest cannot fetch private asset
    const privFetch = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${privateMediaId}`),
      { params: Promise.resolve({ id: privateMediaId }) }
    );
    expect(privFetch.status).toBe(403);

    // Defense-in-depth: even if SQL updated a PUBLIC event to private banner, DTO redacts bannerMediaId to null
    await prisma.$executeRaw`
      UPDATE "Event" SET "bannerMediaId" = ${privateMediaId}::uuid WHERE "id" = ${teamEvId}::uuid
    `;
    const redactedDto = (
      await (
        await publicEventByIdGet(
          getRequest(`http://127.0.0.1:3100/api/events/${teamEvId}`),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).json()
    ).data.event;
    expect(redactedDto.bannerMediaId).toBeNull();

    // Solo registration, self-padding, oversized team, suspended teammate rejected (400)
    setMockSessionCookie(s1Token);
    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {}),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).status
    ).toBe(400);

    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {
            teamMemberIds: [students[0]!.id, students[0]!.id, students[1]!.id],
          }),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).status
    ).toBe(400);

    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {
            teamMemberIds: [
              students[1]!.id,
              students[2]!.id,
              students[3]!.id,
              students[4]!.id,
            ],
          }),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).status
    ).toBe(400);

    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {
            teamMemberIds: [students[1]!.id, students[4]!.id], // students[4] SUSPENDED
          }),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).status
    ).toBe(400);

    // Valid team of 3 succeeds (201)
    const okTeam = await registerEventPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {
        teamName: "Star Trio",
        teamMemberIds: [students[1]!.id, students[2]!.id],
      }),
      { params: Promise.resolve({ id: teamEvId }) }
    );
    expect(okTeam.status).toBe(201);
    const okBody = (await okTeam.json()).data.registration;
    expect(okBody.participants).toHaveLength(3);

    // Teammate student[1] cannot join a second team (409)
    setMockSessionCookie(s4Token);
    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${teamEvId}/register`, {
            teamMemberIds: [students[1]!.id, students[2]!.id],
          }),
          { params: Promise.resolve({ id: teamEvId }) }
        )
      ).status
    ).toBe(409);

    // DB SQL CHECK invariants block invalid raw writes
    await expect(
      prisma.$executeRaw`
        INSERT INTO "Event" ("id", "slug", "title", "description", "startsAt", "endsAt", "capacity", "ownerId", "updatedAt")
        VALUES (gen_random_uuid(), 'bad-cap', 'Bad Cap', 'Desc', NOW(), NOW() + interval '1 hour', 0, ${students[0]!.id}::uuid, NOW())
      `
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`
        INSERT INTO "Event" ("id", "slug", "title", "description", "startsAt", "endsAt", "teamSizeMin", "teamSizeMax", "ownerId", "updatedAt")
        VALUES (gen_random_uuid(), 'bad-team', 'Bad Team', 'Desc', NOW(), NOW() + interval '1 hour', 4, 2, ${students[0]!.id}::uuid, NOW())
      `
    ).rejects.toThrow();
  });

  it("prevents concurrent double scoring in Treasure Hunt verify and Participation sync (MAG-P2-DEF-003)", async () => {
    const { prisma, admin, students } = await seedActors();
    const adminToken = await loginAs("admin.rem@college.edu");
    setMockSessionCookie(adminToken);

    // Create hunt + clue + participant
    const huntId = (
      await (
        await adminHuntPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/treasure-hunt", {
            slug: "concurrent-hunt-2026",
            title: "Concurrent Hunt",
            description: "Concurrency check hunt.",
            isActive: true,
          }),
          {}
        )
      ).json()
    ).data.hunt.id as string;

    const clueId = (
      await (
        await adminHuntCluePost(
          jsonPostRequest(`http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}/clues`, {
            orderIndex: 1,
            title: "Bells",
            prompt: "Find the chapel bell.",
            clueType: "MANUAL_MARSHAL",
            answer: "SILVER-BELL",
            points: 50,
          }),
          { params: Promise.resolve({ id: huntId }) }
        )
      ).json()
    ).data.clue.id as string;

    const participant = await prisma.treasureHuntParticipant.create({
      data: { huntId, userId: students[0]!.id },
    });

    // 4-way parallel marshal verifications -> total awarded MUST equal 50
    const adminActor = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      status: "ACTIVE" as const,
      roles: ["ADMIN" as const],
      permissions: new Set(
        Object.values(
          (await import("@/lib/permissions/catalog")).PERMISSIONS
        )
      ),
      clubMemberships: [],
      eventAssignments: [],
    };
    const { marshalVerifyClue } = await import(
      "@/server/services/treasure-hunt.service"
    );

    const verifyResults = await Promise.all([
      marshalVerifyClue({
        actor: adminActor,
        huntId,
        payload: { clueId, participantId: participant.id, isCorrect: true },
      }),
      marshalVerifyClue({
        actor: adminActor,
        huntId,
        payload: { clueId, participantId: participant.id, isCorrect: true },
      }),
      marshalVerifyClue({
        actor: adminActor,
        huntId,
        payload: { clueId, participantId: participant.id, isCorrect: true },
      }),
      marshalVerifyClue({
        actor: adminActor,
        huntId,
        payload: { clueId, participantId: participant.id, isCorrect: true },
      }),
    ]);

    const sumAwarded = verifyResults.reduce((acc, r) => acc + r.pointsAwarded, 0);
    expect(sumAwarded).toBe(50);

    const finalParticipant = await prisma.treasureHuntParticipant.findUniqueOrThrow({
      where: { id: participant.id },
    });
    expect(finalParticipant.score).toBe(50);

    // SQL CHECK prevents negative score
    await expect(
      prisma.$executeRaw`
        UPDATE "TreasureHuntParticipant" SET "score" = -1 WHERE "id" = ${participant.id}::uuid
      `
    ).rejects.toThrow();

    // Admin Participation Sync & Create concurrency
    const evRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "sync-race-ev",
        title: "Sync Race Event",
        description: "Verify atomic event participation sync.",
        startsAt: "2026-12-06T10:00:00+05:30",
        endsAt: "2026-12-06T12:00:00+05:30",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
      }),
      {}
    );
    const evId = (await evRes.json()).data.event.id as string;

    const reg = await prisma.eventRegistration.create({
      data: {
        eventId: evId,
        userId: students[0]!.id,
        status: "CONFIRMED",
        checkInCode: "SYNC-RAC1",
        checkedInAt: new Date(),
        checkedInById: admin.id,
      },
    });
    expect(reg.status).toBe("CONFIRMED");

    const { syncCheckedInRegistrationsToParticipation } = await import(
      "@/server/services/participation.service"
    );
    const syncResults = await Promise.all([
      syncCheckedInRegistrationsToParticipation({
        actor: adminActor,
        payload: { eventId: evId, points: 20 },
      }),
      syncCheckedInRegistrationsToParticipation({
        actor: adminActor,
        payload: { eventId: evId, points: 20 },
      }),
      syncCheckedInRegistrationsToParticipation({
        actor: adminActor,
        payload: { eventId: evId, points: 20 },
      }),
    ]);
    const totalCreated = syncResults.reduce((a, r) => a + r.createdCount, 0);
    expect(totalCreated).toBe(1);

    const dbRecords = await prisma.participationRecord.findMany({
      where: { eventId: evId },
    });
    expect(dbRecords).toHaveLength(1);

    // Repeat sync via HTTP POST route confirms idempotent skippedCount = 1, createdCount = 0
    const repeatSyncHttp = await adminPartSyncPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/participation/sync", {
        eventId: evId,
        points: 20,
      }),
      {}
    );
    expect(repeatSyncHttp.status).toBe(200);
    expect((await repeatSyncHttp.json()).data).toEqual({
      createdCount: 0,
      skippedCount: 1,
    });

    // Simultaneous manual POST duplicate -> [201, 409]
    const [p1, p2] = await Promise.all([
      adminPartPost(
        jsonPostRequest("http://127.0.0.1:3100/api/admin/participation", {
          userId: students[1]!.id,
          eventId: evId,
          activityType: "stage_solo",
          points: 15,
        }),
        {}
      ),
      adminPartPost(
        jsonPostRequest("http://127.0.0.1:3100/api/admin/participation", {
          userId: students[1]!.id,
          eventId: evId,
          activityType: "stage_solo",
          points: 15,
        }),
        {}
      ),
    ]);
    expect([p1.status, p2.status].sort()).toEqual([201, 409]);

    // Verify hunt & clue verify HTTP endpoint also works after concurrency
    expect(
      (
        await adminHuntVerifyPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}/verify`, {
            clueId,
            participantId: participant.id,
            isCorrect: true,
          }),
          { params: Promise.resolve({ id: huntId }) }
        )
      ).status
    ).toBe(200);
  });

  it("enforces Admin registration capacity, check-in invariants (MAG-P2-DEF-005), schedule bounds/overlaps (MAG-P2-DEF-006), and RBAC (MAG-P2-DEF-009)", async () => {
    const { prisma, admin, clubMember, students } = await seedActors();
    const adminToken = await loginAs("admin.rem@college.edu");
    const clubToken = await loginAs(clubMember.email);
    const studentToken = await loginAs(students[0]!.email);

    // Create capacity=2 approval-optional event
    setMockSessionCookie(adminToken);
    const evRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "capacity-cap-2",
        title: "Limited Capacity Night",
        description: "Verify capacity lock and state machine checks.",
        startsAt: "2026-12-07T18:00:00+05:30",
        endsAt: "2026-12-07T21:00:00+05:30",
        capacity: 2,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
      }),
      {}
    );
    const evId = (await evRes.json()).data.event.id as string;

    // Create PENDING & WAITLISTED registrations directly
    const reg1 = await prisma.eventRegistration.create({
      data: {
        eventId: evId,
        userId: students[0]!.id,
        status: "CONFIRMED",
        checkInCode: "MAG-CAP1",
      },
    });
    const reg2Wait = await prisma.eventRegistration.create({
      data: {
        eventId: evId,
        userId: students[1]!.id,
        status: "WAITLISTED",
        checkInCode: "MAG-CAP2",
      },
    });
    const reg3Wait = await prisma.eventRegistration.create({
      data: {
        eventId: evId,
        userId: students[2]!.id,
        status: "WAITLISTED",
        checkInCode: "MAG-CAP3",
      },
    });

    // Reject check-in on CANCELLED or WAITLISTED or PENDING
    expect(
      (
        await adminRegPatch(
          jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
            registrationId: reg1.id,
            status: "CANCELLED",
            checkedIn: true,
          }),
          {}
        )
      ).status
    ).toBe(400);

    expect(
      (
        await adminRegPatch(
          jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
            registrationId: reg2Wait.id,
            checkedIn: true,
          }),
          {}
        )
      ).status
    ).toBe(400);

    // Repeated check-in on CONFIRMED preserves initial checkedInAt
    const firstCheck = await adminRegPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
        registrationId: reg1.id,
        checkedIn: true,
      }),
      {}
    );
    expect(firstCheck.status).toBe(200);
    const firstTs = (await firstCheck.json()).data.registration.checkedInAt;

    await new Promise((r) => setTimeout(r, 25));
    const repeatCheck = await adminRegPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
        registrationId: reg1.id,
        checkedIn: true,
      }),
      {}
    );
    expect((await repeatCheck.json()).data.registration.checkedInAt).toBe(firstTs);

    // Cancelling clears checkedInAt
    const cancelRes = await adminRegPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
        registrationId: reg1.id,
        status: "CANCELLED",
      }),
      {}
    );
    expect(cancelRes.status).toBe(200);
    expect((await cancelRes.json()).data.registration.checkedInAt).toBeNull();

    // Concurrent promotion of 2 waitlisted registrations when 2 slots open -> wait actually capacity=2 and reg1 cancelled so 0 CONFIRMED right now; add one CONFIRMED to make 1 slot remaining
    const reg4 = await prisma.eventRegistration.create({
      data: {
        eventId: evId,
        userId: students[3]!.id,
        status: "CONFIRMED",
        checkInCode: "MAG-CAP4",
      },
    });
    expect(reg4.status).toBe("CONFIRMED");

    const { adminUpdateRegistration } = await import(
      "@/server/services/event.service"
    );
    const adminActor = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      status: "ACTIVE" as const,
      roles: ["ADMIN" as const],
      permissions: new Set(
        Object.values(
          (await import("@/lib/permissions/catalog")).PERMISSIONS
        )
      ),
      clubMemberships: [],
      eventAssignments: [],
    };
    const promoteRaces = await Promise.allSettled([
      adminUpdateRegistration({
        actor: adminActor,
        payload: { registrationId: reg2Wait.id, status: "CONFIRMED" },
      }),
      adminUpdateRegistration({
        actor: adminActor,
        payload: { registrationId: reg3Wait.id, status: "CONFIRMED" },
      }),
    ]);
    expect(promoteRaces.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(promoteRaces.filter((r) => r.status === "rejected")).toHaveLength(1);

    // MAG-P2-DEF-006: Schedule bounds (Dec 1-12, 2026 IST) and venue overlap checks
    expect(
      (
        await adminSchedulePost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
            dayDate: "2026-11-30",
            startTime: "10:00",
            endTime: "11:00",
            title: "Too Early Slot",
            venue: "Main Stage",
          }),
          {}
        )
      ).status
    ).toBe(400);

    expect(
      (
        await adminSchedulePost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
            dayDate: "2026-12-12T18:30:00.000Z", // Dec 13 00:00 IST -> rejected
            startTime: "10:00",
            endTime: "11:00",
            title: "IST Midnight Overflow",
            venue: "Main Stage",
          }),
          {}
        )
      ).status
    ).toBe(400);

    // Dec 1 00:00 IST (`2026-11-30T18:30:00.000Z`) and Dec 12 23:59 IST (`2026-12-12T18:29:59.000Z`) accepted
    const dec1Res = await adminSchedulePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
        dayDate: "2026-11-30T18:30:00.000Z",
        startTime: "10:00",
        endTime: "11:30",
        title: "Opening Bell",
        venue: "Main Stage",
      }),
      {}
    );
    expect(dec1Res.status).toBe(201);
    const dec1SlotId = (await dec1Res.json()).data.item.id as string;

    expect(
      (
        await adminSchedulePost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
            dayDate: "2026-12-12T18:29:59.000Z",
            startTime: "18:00",
            endTime: "20:00",
            title: "Closing Carol",
            venue: "Main Stage",
          }),
          {}
        )
      ).status
    ).toBe(201);

    // Overlap case-insensitive rejected 409; adjacent allowed 201; update conflict rejected 409
    expect(
      (
        await adminSchedulePost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
            dayDate: "2026-12-01",
            startTime: "10:30",
            endTime: "12:00",
            title: "Overlap Choir",
            venue: " main stage ",
          }),
          {}
        )
      ).status
    ).toBe(409);

    const adjacentRes = await adminSchedulePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
        dayDate: "2026-12-01",
        startTime: "11:30",
        endTime: "12:30",
        title: "Adjacent Choir",
        venue: "Main Stage",
      }),
      {}
    );
    expect(adjacentRes.status).toBe(201);
    const adjId = (await adjacentRes.json()).data.item.id as string;

    expect(
      (
        await adminSchedulePatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/admin/schedule/${adjId}`, {
            startTime: "11:00",
          }),
          { params: Promise.resolve({ id: adjId }) }
        )
      ).status
    ).toBe(409);

    // Concurrent overlapping POSTs on schedule -> [fulfilled, rejected ConflictError]
    const { createScheduleItem } = await import(
      "@/server/services/schedule.service"
    );
    const schedRaces = await Promise.allSettled([
      createScheduleItem({
        actor: adminActor,
        payload: {
          dayDate: "2026-12-08",
          startTime: "14:00",
          endTime: "15:00",
          title: "Race Slot A",
          venue: "Chapel",
        },
      }),
      createScheduleItem({
        actor: adminActor,
        payload: {
          dayDate: "2026-12-08",
          startTime: "14:30",
          endTime: "15:30",
          title: "Race Slot B",
          venue: "Chapel",
        },
      }),
    ]);
    expect(schedRaces.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(schedRaces.filter((r) => r.status === "rejected")).toHaveLength(1);

    // Check ScheduleItem SQL CHECK invariant
    await expect(
      prisma.$executeRaw`
        UPDATE "ScheduleItem" SET "startTime" = '22:00', "endTime" = '21:00' WHERE "id" = ${dec1SlotId}::uuid
      `
    ).rejects.toThrow();

    // Unauthorized access checks for new/modified Admin routes (MAG-P2-DEF-009)
    setMockSessionCookie(studentToken);
    const stuLetter = await submitLetterPost(
      jsonPostRequest("http://127.0.0.1:3100/api/letters", {
        recipientLabel: "To Campus",
        body: "Happy Christmas 2026 to all friends on campus.",
      }),
      {}
    );
    const letterId = (await stuLetter.json()).data.letter.id as string;

    for (const token of [studentToken, clubToken]) {
      setMockSessionCookie(token);
      expect(
        (
          await deleteLetterAdmin(
            jsonDeleteRequest(`http://127.0.0.1:3100/api/admin/letters/${letterId}`, {}),
            { params: Promise.resolve({ id: letterId }) }
          )
        ).status
      ).toBe(403);

      expect(
        (
          await adminEventAssignDelete(
            jsonDeleteRequest(`http://127.0.0.1:3100/api/admin/events/${evId}/assignments`, {
              userId: clubMember.id,
            }),
            { params: Promise.resolve({ id: evId }) }
          )
        ).status
      ).toBe(403);

      expect(
        (
          await adminPartPatch(
            jsonPatchRequest(`http://127.0.0.1:3100/api/admin/participation/${evId}`, {
              points: 99,
            }),
            { params: Promise.resolve({ id: evId }) }
          )
        ).status
      ).toBe(403);

      expect(
        (
          await adminHuntPatch(
            jsonPatchRequest(`http://127.0.0.1:3100/api/admin/treasure-hunt/${evId}`, {
              title: "Hacked",
            }),
            { params: Promise.resolve({ id: evId }) }
          )
        ).status
      ).toBe(403);

      expect(
        (
          await adminHuntCluePatch(
            jsonPatchRequest(`http://127.0.0.1:3100/api/admin/treasure-hunt/${evId}/clues`, {
              clueId: evId,
              title: "Hacked",
            }),
            { params: Promise.resolve({ id: evId }) }
          )
        ).status
      ).toBe(403);
    }

    // Authorized Admin letter delete succeeds with audit log
    setMockSessionCookie(adminToken);
    const adminDelLetter = await deleteLetterAdmin(
      jsonDeleteRequest(`http://127.0.0.1:3100/api/admin/letters/${letterId}`, {}),
      { params: Promise.resolve({ id: letterId }) }
    );
    expect(adminDelLetter.status).toBe(200);
    const delAudit = await prisma.auditLog.findFirst({
      where: { action: "letter.deleted", targetId: letterId },
    });
    expect(delAudit).not.toBeNull();
  });
});

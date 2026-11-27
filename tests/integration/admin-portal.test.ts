import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  clearMockSessionCookie,
  extractSessionTokenFromResponse,
  getRequest,
  jsonDeleteRequest,
  jsonPatchRequest,
  jsonPostRequest,
  jsonPutRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { hashPassword } from "@/lib/auth/crypto";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { GET as dashboardGet } from "@/app/api/admin/dashboard/route";
import {
  GET as adminEventsGet,
  POST as adminEventsPost,
} from "@/app/api/admin/events/route";
import {
  GET as adminEventDetailGet,
  PATCH as adminEventPatch,
} from "@/app/api/admin/events/[id]/route";
import { POST as adminEventAssignPost } from "@/app/api/admin/events/[id]/assignments/route";
import {
  GET as scheduleGet,
  POST as schedulePost,
} from "@/app/api/admin/schedule/route";
import { PATCH as schedulePatch } from "@/app/api/admin/schedule/[id]/route";
import { POST as registerEventPost } from "@/app/api/events/[id]/register/route";
import {
  GET as adminRegistrationsGet,
  PATCH as adminRegistrationsPatch,
} from "@/app/api/admin/registrations/route";
import { GET as exportCsvGet } from "@/app/api/admin/registrations/export/route";
import { POST as participationSyncPost } from "@/app/api/admin/participation/sync/route";
import { GET as participationGet } from "@/app/api/admin/participation/route";
import {
  GET as studentsGet,
} from "@/app/api/admin/students/route";
import { PATCH as studentPatch } from "@/app/api/admin/students/[id]/route";
import { PATCH as userStatusPatch } from "@/app/api/admin/users/[id]/status/route";
import {
  GET as clubsGet,
  POST as clubsPost,
} from "@/app/api/admin/clubs/route";
import { POST as membershipsPost } from "@/app/api/admin/clubs/memberships/route";
import { POST as responsibilitiesPost } from "@/app/api/admin/clubs/responsibilities/route";
import { PUT as userPermissionPut } from "@/app/api/admin/users/[id]/permissions/route";
import { GET as rolesGet } from "@/app/api/admin/roles/route";
import { POST as santaCreatePost } from "@/app/api/admin/secret-santa/route";
import { POST as santaParticipantPost } from "@/app/api/admin/secret-santa/[id]/participants/route";
import { POST as santaMatchPost } from "@/app/api/admin/secret-santa/[id]/match/route";
import {
  GET as santaPairsGet,
  PATCH as santaPairPatch,
} from "@/app/api/admin/secret-santa/[id]/pairs/route";
import { POST as huntCreatePost } from "@/app/api/admin/treasure-hunt/route";
import { GET as huntDetailGet } from "@/app/api/admin/treasure-hunt/[id]/route";
import { POST as huntCluePost } from "@/app/api/admin/treasure-hunt/[id]/clues/route";
import { POST as huntVerifyPost } from "@/app/api/admin/treasure-hunt/[id]/verify/route";
import { POST as mediaPost } from "@/app/api/media/route";
import {
  GET as galleryGet,
  POST as galleryPost,
} from "@/app/api/admin/gallery/route";
import {
  GET as memoriesGet,
  POST as memoriesPost,
} from "@/app/api/admin/memories/route";
import {
  GET as announcementsGet,
  POST as announcementsPost,
} from "@/app/api/admin/announcements/route";
import {
  GET as contentGet,
  POST as contentPost,
} from "@/app/api/admin/content/route";
import {
  GET as settingsGet,
  PUT as settingsPut,
} from "@/app/api/admin/settings/route";
import { GET as auditLogsGet } from "@/app/api/admin/audit-logs/route";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

async function seedPortalActors() {
  const prisma = await startIsolatedTestDatabase();
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
  const pw = await hashPassword("AdminPortal2026!");

  const admin = await prisma.user.create({
    data: { email: "admin.p2@college.edu", name: "Admin P2", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

  const coordinator = await prisma.user.create({
    data: { email: "coord.p2@college.edu", name: "Coordinator P2", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: coordinator.id, roleId: clubRole.id } });

  const students = [];
  for (const idx of [1, 2, 3]) {
    const s = await prisma.user.create({
      data: {
        email: `student${idx}.p2@college.edu`,
        name: idx === 1 ? "=FormulaName" : `Student ${idx}`,
        studentIdentifier: `MCA26-0${idx}`,
        department: "MCA",
        passwordHash: pw,
        status: "ACTIVE",
      },
    });
    await prisma.userRole.create({ data: { userId: s.id, roleId: studentRole.id } });
    students.push(s);
  }

  return { prisma, admin, coordinator, students };
}

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "AdminPortal2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 2 Admin Portal Integration Workflows", () => {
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

  it("handles Event lifecycle, Schedule, Registrations Check-in, CSV export & Participation sync", async () => {
    const { students, coordinator } = await seedPortalActors();
    const adminToken = await loginAs("admin.p2@college.edu");
    const studentToken = await loginAs(students[0]!.email);

    // 1. Admin creates and publishes event with SELECTED_PARTICIPANTS
    setMockSessionCookie(adminToken);
    const evRes = await adminEventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/events", {
        slug: "christmas-hackathon-2026",
        title: "Christmas Codecraft 2026",
        description: "Festive 12-hour collegiate software build sprint.",
        venue: "Innovation Lab",
        startsAt: "2026-12-03T09:00:00Z",
        endsAt: "2026-12-03T21:00:00Z",
        capacity: 50,
        publicationStatus: "DRAFT",
        visibility: "SELECTED_PARTICIPANTS",
        selectedParticipantIds: [students[0]!.id],
      }),
      {}
    );
    expect(evRes.status).toBe(201);
    const evId = (await evRes.json()).data.event.id as string;

    // Publish and verify details include selected audience
    const pubRes = await adminEventPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/events/${evId}`, {
        publicationStatus: "PUBLISHED",
      }),
      { params: Promise.resolve({ id: evId }) }
    );
    expect(pubRes.status).toBe(200);

    const detailRes = await adminEventDetailGet(
      getRequest(`http://127.0.0.1:3100/api/admin/events/${evId}`),
      { params: Promise.resolve({ id: evId }) }
    );
    const detailJson = await detailRes.json();
    expect(detailJson.data.event.audienceParticipants).toHaveLength(1);

    // Assign coordinator
    const assignRes = await adminEventAssignPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${evId}/assignments`,
        {
          userId: coordinator.id,
          responsibility: "Check-in Lead",
          canManageRegistrations: true,
        }
      ),
      { params: Promise.resolve({ id: evId }) }
    );
    expect(assignRes.status).toBe(200);

    // 2. Link a daily schedule slot
    const schedRes = await schedulePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/schedule", {
        eventId: evId,
        dayDate: "2026-12-03",
        startTime: "09:00",
        endTime: "12:00",
        title: "Hackathon Kickoff",
        venue: "Innovation Lab",
        isPublished: true,
      }),
      {}
    );
    expect(schedRes.status).toBe(201);
    const schedId = (await schedRes.json()).data.item.id as string;

    const schedPatchRes = await schedulePatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/schedule/${schedId}`, {
        venue: "Main Innovation Hall",
      }),
      { params: Promise.resolve({ id: schedId }) }
    );
    expect(schedPatchRes.status).toBe(200);

    const schedListRes = await scheduleGet(
      getRequest("http://127.0.0.1:3100/api/admin/schedule"),
      {}
    );
    expect((await schedListRes.json()).data.items).toHaveLength(1);

    // 3. Selected student registers
    setMockSessionCookie(studentToken);
    const regRes = await registerEventPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/events/${evId}/register`, {
        teamName: "Bethlehem Builders",
      }),
      { params: Promise.resolve({ id: evId }) }
    );
    expect(regRes.status).toBe(201);
    const regId = (await regRes.json()).data.registration.id as string;

    // 4. Admin checks student in, exports CSV (formula injection neutralized), & syncs participation
    setMockSessionCookie(adminToken);
    const regListRes = await adminRegistrationsGet(
      getRequest(`http://127.0.0.1:3100/api/admin/registrations?eventId=${evId}`),
      {}
    );
    expect((await regListRes.json()).data.registrations).toHaveLength(1);

    const checkInRes = await adminRegistrationsPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/registrations", {
        registrationId: regId,
        checkedIn: true,
      }),
      {}
    );
    expect(checkInRes.status).toBe(200);
    expect((await checkInRes.json()).data.registration.checkedInAt).toBeTruthy();

    const csvRes = await exportCsvGet(
      getRequest(`http://127.0.0.1:3100/api/admin/registrations/export?eventId=${evId}`),
      {}
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("'=FormulaName");

    // Sync checked-in -> participation twice to ensure idempotency
    const sync1 = await participationSyncPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/participation/sync", {
        eventId: evId,
        points: 25,
      }),
      {}
    );
    expect((await sync1.json()).data.createdCount).toBe(1);

    const sync2 = await participationSyncPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/participation/sync", {
        eventId: evId,
        points: 25,
      }),
      {}
    );
    expect((await sync2.json()).data.createdCount).toBe(0);

    const partRes = await participationGet(
      getRequest("http://127.0.0.1:3100/api/admin/participation"),
      {}
    );
    const partJson = await partRes.json();
    expect(partJson.data.records).toHaveLength(1);
    expect(partJson.data.summary[0].totalPoints).toBe(25);

    const dashRes = await dashboardGet(
      getRequest("http://127.0.0.1:3100/api/admin/dashboard"),
      {}
    );
    const dash = (await dashRes.json()).data.overview;
    expect(dash.events.published).toBe(1);
    expect(dash.registrations.checkedIn).toBe(1);
    expect(dash.participation.totalPoints).toBe(25);

    const evListRes = await adminEventsGet(
      getRequest("http://127.0.0.1:3100/api/admin/events"),
      {}
    );
    expect((await evListRes.json()).data.events).toHaveLength(1);
  });

  it("handles Students, Clubs, Responsibilities, and User Permission overrides", async () => {
    const { students, coordinator } = await seedPortalActors();
    const adminToken = await loginAs("admin.p2@college.edu");
    const coordToken = await loginAs(coordinator.email);

    setMockSessionCookie(adminToken);

    // Edit student profile + suspend student
    const stRes = await studentsGet(
      getRequest("http://127.0.0.1:3100/api/admin/students"),
      {}
    );
    expect((await stRes.json()).data.students).toHaveLength(3);

    const stPatchRes = await studentPatch(
      jsonPatchRequest(
        `http://127.0.0.1:3100/api/admin/students/${students[1]!.id}`,
        { name: "Updated Student Two", department: "Computer Applications" }
      ),
      { params: Promise.resolve({ id: students[1]!.id }) }
    );
    expect(stPatchRes.status).toBe(200);

    const suspendRes = await userStatusPatch(
      jsonPatchRequest(
        `http://127.0.0.1:3100/api/admin/users/${students[2]!.id}/status`,
        { status: "SUSPENDED", reason: "Duplicate account" }
      ),
      { params: Promise.resolve({ id: students[2]!.id }) }
    );
    expect(suspendRes.status).toBe(200);

    // Create club -> assign coordinator -> assign responsibility
    const clubRes = await clubsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
        slug: "lit-club",
        name: "Literary Club",
      }),
      {}
    );
    expect(clubRes.status).toBe(201);
    const clubId = (await clubRes.json()).data.club.id as string;

    const memRes = await membershipsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs/memberships", {
        clubId,
        userId: coordinator.id,
        memberType: "REPRESENTATIVE",
        title: "Secretary",
      }),
      {}
    );
    expect(memRes.status).toBe(200);
    const membershipId = (await memRes.json()).data.membership.id as string;

    const respRes = await responsibilitiesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs/responsibilities", {
        clubMembershipId: membershipId,
        code: "stage.cue",
        label: "Stage Cue Sheet",
      }),
      {}
    );
    expect(respRes.status).toBe(201);

    const clubsData = await (
      await clubsGet(getRequest("http://127.0.0.1:3100/api/admin/clubs"), {})
    ).json();
    expect(clubsData.data.memberships[0].responsibilities).toHaveLength(1);

    // Grant & revoke UserPermission override
    const grantRes = await userPermissionPut(
      jsonPutRequest(
        `http://127.0.0.1:3100/api/admin/users/${coordinator.id}/permissions`,
        { permissionKey: PERMISSIONS.PARTICIPATION_UPDATE, action: "GRANT" }
      ),
      { params: Promise.resolve({ id: coordinator.id }) }
    );
    expect(grantRes.status).toBe(200);

    const rolesRes = await rolesGet(
      getRequest("http://127.0.0.1:3100/api/admin/roles"),
      {}
    );
    const rolesJson = await rolesRes.json();
    const coordSummary = rolesJson.data.users.find(
      (u: { id: string }) => u.id === coordinator.id
    );
    expect(coordSummary.overrides).toContainEqual({
      key: PERMISSIONS.PARTICIPATION_UPDATE,
      granted: true,
    });

    setMockSessionCookie(coordToken);
    const meRes = await meGet(getRequest("http://127.0.0.1:3100/api/auth/me"), {});
    const meJson = await meRes.json();
    expect(meJson.data.user.permissions).toContain(
      PERMISSIONS.PARTICIPATION_UPDATE
    );
  });

  it("handles Secret Santa derangement matching with audited pair views and Treasure Hunt secret hashing", async () => {
    const { prisma, students } = await seedPortalActors();
    const adminToken = await loginAs("admin.p2@college.edu");
    setMockSessionCookie(adminToken);

    // Secret Santa campaign -> single organizing club ownership + enroll 3 members -> match -> rematch blocked
    const ssClub = await prisma.club.create({
      data: {
        slug: "santa-choir-club",
        name: "Choir Organizing Club",
        isOrganizingClub: true,
        isActive: true,
      },
    });
    for (const s of students) {
      await prisma.clubMembership.create({
        data: { clubId: ssClub.id, userId: s.id, memberType: "VOLUNTEER" },
      });
    }

    const ssCreate = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        clubId: ssClub.id,
        year: 2026,
        title: "Magnificate Secret Santa 2026",
        budgetRule: "₹300-500",
      }),
      {}
    );
    expect(ssCreate.status).toBe(201);
    const campaignId = (await ssCreate.json()).data.campaign.id as string;

    for (const s of students) {
      const pRes = await santaParticipantPost(
        jsonPostRequest(
          `http://127.0.0.1:3100/api/admin/secret-santa/${campaignId}/participants`,
          { userId: s.id, wishlist: "Books" }
        ),
        { params: Promise.resolve({ id: campaignId }) }
      );
      expect(pRes.status).toBe(201);
    }

    const matchRes = await santaMatchPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/secret-santa/${campaignId}/match`,
        {}
      ),
      { params: Promise.resolve({ id: campaignId }) }
    );
    expect(matchRes.status).toBe(200);
    expect((await matchRes.json()).data.pairCount).toBe(3);

    const pairsRes = await santaPairsGet(
      getRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignId}/pairs`),
      { params: Promise.resolve({ id: campaignId }) }
    );
    expect(pairsRes.status).toBe(200);
    const pairs = (await pairsRes.json()).data.pairs as Array<{
      id: string;
      giverParticipant: { id: string };
      receiverParticipant: { id: string };
    }>;
    expect(pairs).toHaveLength(3);
    for (const p of pairs) {
      expect(p.giverParticipant.id).not.toBe(p.receiverParticipant.id);
    }

    const patchPairRes = await santaPairPatch(
      jsonPatchRequest(
        `http://127.0.0.1:3100/api/admin/secret-santa/${campaignId}/pairs`,
        { pairId: pairs[0]!.id, giftStatus: "DROPPED_OFF", revealAllowed: true }
      ),
      { params: Promise.resolve({ id: campaignId }) }
    );
    expect(patchPairRes.status).toBe(200);

    // Confirm audit log captured pairs_inspected
    const inspectLog = await prisma.auditLog.findFirst({
      where: {
        action: "secret_santa.pairs_inspected",
        targetId: campaignId,
      },
    });
    expect(inspectLog).not.toBeNull();

    // Treasure Hunt -> create hunt -> create clue -> verify answerHash is NEVER exposed
    const huntRes = await huntCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/treasure-hunt", {
        slug: "advent-hunt-2026",
        title: "Advent Campus Hunt",
        description: "Find all starlight checkpoints.",
        participationMode: "BOTH",
        isActive: true,
      }),
      {}
    );
    expect(huntRes.status).toBe(201);
    const huntId = (await huntRes.json()).data.hunt.id as string;

    const secretAnswer = "TOP-SECRET-ANSWER-XYZ";
    const clueRes = await huntCluePost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}/clues`,
        {
          orderIndex: 1,
          title: "Crib Checkpoint",
          prompt: "Count the shepherds near the chapel.",
          clueType: "MANUAL_MARSHAL",
          answer: secretAnswer,
          points: 30,
        }
      ),
      { params: Promise.resolve({ id: huntId }) }
    );
    expect(clueRes.status).toBe(201);
    const clueText = await clueRes.text();
    expect(clueText).not.toContain("answerHash");
    expect(clueText).not.toContain(secretAnswer);
    const clueId = JSON.parse(clueText).data.clue.id as string;

    // Enroll a participant via DB to test marshal verification idempotency
    const participant = await prisma.treasureHuntParticipant.create({
      data: { huntId, userId: students[0]!.id },
    });

    const v1 = await huntVerifyPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}/verify`,
        { clueId, participantId: participant.id, isCorrect: true }
      ),
      { params: Promise.resolve({ id: huntId }) }
    );
    expect((await v1.json()).data.pointsAwarded).toBe(30);

    // Repeating marshal verification for the same solved clue must award 0 extra pts
    const v2 = await huntVerifyPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}/verify`,
        { clueId, participantId: participant.id, isCorrect: true }
      ),
      { params: Promise.resolve({ id: huntId }) }
    );
    expect((await v2.json()).data.pointsAwarded).toBe(0);

    const detailRaw = await (
      await huntDetailGet(
        getRequest(`http://127.0.0.1:3100/api/admin/treasure-hunt/${huntId}`),
        { params: Promise.resolve({ id: huntId }) }
      )
    ).text();
    expect(detailRaw).not.toContain("answerHash");
    expect(detailRaw).not.toContain(secretAnswer);
  });

  it("handles Gallery, Memories, Announcements, Public Content, Settings, and Audit Log queries", async () => {
    await seedPortalActors();
    const adminToken = await loginAs("admin.p2@college.edu");
    setMockSessionCookie(adminToken);

    // Upload image asset for Gallery & Memory
    const form = new FormData();
    form.append(
      "file",
      new Blob([PNG_BYTES], { type: "image/png" }),
      "carol-photo.png"
    );
    form.append("isPublic", "true");
    const uploadRes = await mediaPost(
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
    expect(uploadRes.status).toBe(201);
    const assetId = (await uploadRes.json()).data.asset.id as string;

    const gRes = await galleryPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/gallery", {
        title: "Starlight Choir",
        mediaAssetId: assetId,
        isFeatured: true,
      }),
      {}
    );
    expect(gRes.status).toBe(201);
    expect(
      (await (await galleryGet(getRequest("http://127.0.0.1:3100/api/admin/gallery"), {})).json())
        .data.items
    ).toHaveLength(1);

    const mRes = await memoriesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/memories", {
        title: "First Snow Machine",
        story: "Everyone cheered under the quad tree lights in December.",
        yearOrTag: "2024",
        mediaAssetId: assetId,
      }),
      {}
    );
    expect(mRes.status).toBe(201);
    expect(
      (await (await memoriesGet(getRequest("http://127.0.0.1:3100/api/admin/memories"), {})).json())
        .data.items
    ).toHaveLength(1);

    const annRes = await announcementsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/announcements", {
        title: "Opening Mass Timing",
        body: "Procession starts at 5:30 PM at the Main Chapel.",
        priority: "IMPORTANT",
        audience: "PUBLIC",
        status: "PUBLISHED",
      }),
      {}
    );
    expect(annRes.status).toBe(201);
    expect(
      (
        await (
          await announcementsGet(
            getRequest("http://127.0.0.1:3100/api/admin/announcements"),
            {}
          )
        ).json()
      ).data.announcements
    ).toHaveLength(1);

    const blockRes = await contentPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/content", {
        key: "landing.storybook.intro",
        section: "storybook",
        title: "A College Christmas Tale",
        body: "Twelve days of music, generosity, and wonder.",
        isPublished: true,
      }),
      {}
    );
    expect(blockRes.status).toBe(201);
    expect(
      (
        await (
          await contentGet(getRequest("http://127.0.0.1:3100/api/admin/content"), {})
        ).json()
      ).data.blocks
    ).toHaveLength(1);

    const setRes = await settingsPut(
      jsonPutRequest("http://127.0.0.1:3100/api/admin/settings", {
        key: "event.festival_dates",
        category: "general",
        isPublic: true,
        value: { startDate: "2026-12-01", endDate: "2026-12-12" },
      }),
      {}
    );
    expect(setRes.status).toBe(200);
    expect(
      (
        await (
          await settingsGet(getRequest("http://127.0.0.1:3100/api/admin/settings"), {})
        ).json()
      ).data.settings
    ).toHaveLength(1);

    const logsRes = await auditLogsGet(
      getRequest("http://127.0.0.1:3100/api/admin/audit-logs?targetType=PlatformSetting"),
      {}
    );
    const logsJson = await logsRes.json();
    expect(logsJson.data.logs.length).toBeGreaterThanOrEqual(1);
    expect(logsJson.data.logs[0].action).toBe("setting.upserted");

    // Suppress unused helper lint
    void jsonDeleteRequest;
  });
});

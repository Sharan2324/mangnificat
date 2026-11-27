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
  jsonPatchRequest,
  jsonPostRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { hashPassword } from "@/lib/auth/crypto";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  POST as adminClubsPost,
} from "@/app/api/admin/clubs/route";
import { PATCH as adminClubPatch } from "@/app/api/admin/clubs/[id]/route";
import { PATCH as adminGalleryPatch } from "@/app/api/admin/gallery/[id]/route";
import { PATCH as adminMemoryPatch } from "@/app/api/admin/memories/[id]/route";
import { GET as clubDashboardGet } from "@/app/api/club/dashboard/route";
import { GET as clubTasksGet } from "@/app/api/club/tasks/route";
import { PATCH as clubTaskPatch } from "@/app/api/club/tasks/[id]/route";
import { GET as clubEventsGet } from "@/app/api/club/events/route";
import { PATCH as clubEventPatch } from "@/app/api/club/events/[id]/route";
import { GET as clubRegsGet } from "@/app/api/club/events/[id]/registrations/route";
import { POST as clubCheckInPost } from "@/app/api/club/check-in/route";
import { PATCH as clubRegPatch } from "@/app/api/club/registrations/[id]/route";
import {
  GET as clubPartGet,
  POST as clubPartPost,
} from "@/app/api/club/participation/route";
import { PATCH as clubPartPatch } from "@/app/api/club/participation/[id]/route";
import { POST as clubPartSyncPost } from "@/app/api/club/participation/sync/route";
import { GET as clubSubsGet } from "@/app/api/club/submissions/route";
import { POST as clubGalleryPost } from "@/app/api/club/submissions/gallery/route";
import { POST as clubMemoryPost } from "@/app/api/club/submissions/memories/route";
import { GET as clubAnnounceGet } from "@/app/api/club/announcements/route";
import { GET as clubActivityGet } from "@/app/api/club/activity/route";

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "ClubIntPass2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 3 Club Member Portal Full Integration Workflows", () => {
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

  it("enforces single organizing club constraint & runs all 8 club portal workflows end-to-end", async () => {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("ClubIntPass2026!");

    const admin = await prisma.user.create({
      data: { email: "admin.int3@college.edu", name: "Admin", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

    const organizer = await prisma.user.create({
      data: { email: "org.int3@college.edu", name: "Org Member", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: organizer.id, roleId: clubRole.id } });

    const studentA = await prisma.user.create({
      data: {
        email: "stu.a3@college.edu",
        name: "Alice Student",
        studentIdentifier: "MCA26-01",
        passwordHash: pw,
        status: "ACTIVE",
      },
    });
    const studentB = await prisma.user.create({
      data: {
        email: "stu.b3@college.edu",
        name: "Bob Student",
        studentIdentifier: "MCA26-02",
        passwordHash: pw,
        status: "ACTIVE",
      },
    });
    for (const s of [studentA, studentB]) {
      await prisma.userRole.create({ data: { userId: s.id, roleId: studentRole.id } });
    }

    // 1. Single Organizing Club DB partial unique constraint, rejection of non-organizing club creation, & clean Admin replacement
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    const rejectNonOrgRes = await adminClubsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
        slug: "stray-hobby-club",
        name: "Stray Hobby Club",
        isOrganizingClub: false,
      }),
      {}
    );
    expect(rejectNonOrgRes.status).toBe(400);

    const club1Res = await adminClubsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
        slug: "first-org-club",
        name: "First Org Club",
        isOrganizingClub: true,
      }),
      {}
    );
    expect(club1Res.status).toBe(201);
    const club1Id = (await club1Res.json()).data.club.id as string;

    const legacyClub2 = await prisma.club.create({
      data: {
        slug: "second-org-club",
        name: "Second Org Club",
        isOrganizingClub: false,
      },
    });
    const club2Id = legacyClub2.id;

    // Raw DB attempt to set BOTH clubs true simultaneously must be blocked by Club_isOrganizingClub_true_key
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE "Club" SET "isOrganizingClub" = true WHERE "id" = '${club2Id}'::uuid`
      )
    ).rejects.toThrow();

    // Service switch cleanly swaps organizing club
    const swapRes = await adminClubPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/clubs/${club2Id}`, {
        isOrganizingClub: true,
      }),
      { params: Promise.resolve({ id: club2Id }) }
    );
    expect(swapRes.status).toBe(200);
    const refreshedClub1 = await prisma.club.findUniqueOrThrow({ where: { id: club1Id } });
    expect(refreshedClub1.isOrganizingClub).toBe(false);

    // Seed membership, responsibility task, assigned event, registrations, announcements & asset
    const orgMembership = await prisma.clubMembership.create({
      data: {
        clubId: club2Id,
        userId: organizer.id,
        memberType: "ORGANIZING_TEAM",
        title: "Event Ops Coordinator",
        assignedById: admin.id,
      },
    });
    const task = await prisma.memberResponsibility.create({
      data: {
        clubMembershipId: orgMembership.id,
        code: "STAGE_SETUP",
        label: "Configure Main Auditorium Stage",
        notes: "Ensure mic check completes by 4 PM.",
        grantedById: admin.id,
      },
    });

    const event = await prisma.event.create({
      data: {
        slug: "winter-choir-night",
        title: "Winter Choir Night",
        description: "Choir evening with candlelights.",
        startsAt: new Date("2026-12-06T12:00:00Z"),
        endsAt: new Date("2026-12-06T15:00:00Z"),
        capacity: 1,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        ownerId: admin.id,
        clubId: club2Id,
      },
    });
    await prisma.eventAssignment.create({
      data: {
        eventId: event.id,
        userId: organizer.id,
        clubMembershipId: orgMembership.id,
        responsibility: "Choir Lead",
        canManageEvent: true,
        canManageRegistrations: true,
        canTrackParticipation: true,
        assignedById: admin.id,
      },
    });

    const [regA, regB] = await Promise.all([
      prisma.eventRegistration.create({
        data: {
          eventId: event.id,
          userId: studentA.id,
          status: "CONFIRMED",
          checkInCode: "CHOIR-A1",
        },
      }),
      prisma.eventRegistration.create({
        data: {
          eventId: event.id,
          userId: studentB.id,
          status: "WAITLISTED",
          checkInCode: "CHOIR-B2",
        },
      }),
    ]);

    await prisma.announcement.createMany({
      data: [
        {
          title: "Crew Briefing at 3 PM",
          body: "Meet backstage at 3 PM IST.",
          priority: "URGENT",
          audience: "CLUB_MEMBERS",
          status: "PUBLISHED",
          pinned: true,
          publishAt: new Date(Date.now() - 60_000),
          createdById: admin.id,
        },
        {
          title: "Students Only Promo",
          body: "Should not appear in club internal feed.",
          priority: "NORMAL",
          audience: "STUDENTS",
          status: "PUBLISHED",
          publishAt: new Date(Date.now() - 60_000),
          createdById: admin.id,
        },
        {
          title: "Draft Internal Note",
          body: "Unpublished draft.",
          priority: "NORMAL",
          audience: "ALL_INTERNAL",
          status: "DRAFT",
          createdById: admin.id,
        },
      ],
    });

    const memberToken = await loginAs(organizer.email);
    setMockSessionCookie(memberToken);

    const photoAsset = await prisma.mediaAsset.create({
      data: {
        storageProvider: "LOCAL",
        storageKey: "2026/11/choir-stage.png",
        originalFilename: "choir-stage.png",
        mimeType: "image/png",
        sizeBytes: 240,
        sha256: "choir-sha",
        uploadedById: organizer.id,
        isPublic: true,
      },
    });

    // Module 1: Dashboard
    const dashRes = await clubDashboardGet(
      getRequest("http://127.0.0.1:3100/api/club/dashboard"),
      {}
    );
    expect(dashRes.status).toBe(200);
    const dashJson = await dashRes.json();
    expect(dashJson.data.overview.club.id).toBe(club2Id);
    expect(dashJson.data.overview.taskSummary.pending).toBe(1);

    // Module 2: Tasks read + complete update
    const tasksRes = await clubTasksGet(
      getRequest("http://127.0.0.1:3100/api/club/tasks"),
      {}
    );
    expect((await tasksRes.json()).data.tasks).toHaveLength(1);
    const taskPatchRes = await clubTaskPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/club/tasks/${task.id}`, {
        status: "COMPLETED",
        memberNotes: "Mics tested.",
      }),
      { params: Promise.resolve({ id: task.id }) }
    );
    expect(taskPatchRes.status).toBe(200);
    expect((await taskPatchRes.json()).data.task.completedAt).toBeTruthy();

    // Module 3: Assigned Event Ops
    const evListRes = await clubEventsGet(
      getRequest("http://127.0.0.1:3100/api/club/events"),
      {}
    );
    expect((await evListRes.json()).data.events).toHaveLength(1);
    const evPatchRes = await clubEventPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/club/events/${event.id}`, {
        venue: "Main Auditorium Hall A",
      }),
      { params: Promise.resolve({ id: event.id }) }
    );
    expect(evPatchRes.status).toBe(200);
    expect((await evPatchRes.json()).data.event.venue).toBe("Main Auditorium Hall A");

    // Module 4: Check-in Desk + capacity protection
    const regsListRes = await clubRegsGet(
      getRequest(`http://127.0.0.1:3100/api/club/events/${event.id}/registrations`),
      { params: Promise.resolve({ id: event.id }) }
    );
    expect((await regsListRes.json()).data.registrations).toHaveLength(2);

    const checkInRes = await clubCheckInPost(
      jsonPostRequest("http://127.0.0.1:3100/api/club/check-in", {
        eventId: event.id,
        checkInCode: "choir-a1",
        checkedIn: true,
      }),
      {}
    );
    expect(checkInRes.status).toBe(200);
    expect((await checkInRes.json()).data.registration.checkedInAt).toBeTruthy();

    // Waitlisted student B cannot be confirmed past capacity = 1
    const capBlockedRes = await clubRegPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/club/registrations/${regB.id}`, {
        status: "CONFIRMED",
      }),
      { params: Promise.resolve({ id: regB.id }) }
    );
    expect(capBlockedRes.status).toBe(400);

    // Module 5: Participation record, edit, and concurrent locked sync
    const [syncA, syncB] = await Promise.all([
      clubPartSyncPost(
        jsonPostRequest("http://127.0.0.1:3100/api/club/participation/sync", {
          eventId: event.id,
          points: 25,
        }),
        {}
      ),
      clubPartSyncPost(
        jsonPostRequest("http://127.0.0.1:3100/api/club/participation/sync", {
          eventId: event.id,
          points: 25,
        }),
        {}
      ),
    ]);
    expect(syncA.status).toBe(200);
    expect(syncB.status).toBe(200);
    const totalRecords = await prisma.participationRecord.count({
      where: { eventId: event.id, userId: studentA.id },
    });
    expect(totalRecords).toBe(1);

    const createPartRes = await clubPartPost(
      jsonPostRequest("http://127.0.0.1:3100/api/club/participation", {
        eventId: event.id,
        userId: studentA.id,
        activityType: "solo_carol",
        status: "AWARDED",
        points: 50,
      }),
      {}
    );
    expect(createPartRes.status).toBe(201);
    const createdPartId = (await createPartRes.json()).data.record.id as string;

    const editPartRes = await clubPartPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/club/participation/${createdPartId}`, {
        points: 60,
        remarks: "Best vocal performance",
      }),
      { params: Promise.resolve({ id: createdPartId }) }
    );
    expect(editPartRes.status).toBe(200);
    expect((await editPartRes.json()).data.record.points).toBe(60);

    const partListRes = await clubPartGet(
      getRequest(`http://127.0.0.1:3100/api/club/participation?eventId=${event.id}`),
      {}
    );
    expect((await partListRes.json()).data.records).toHaveLength(2);

    // Module 6: Public gallery uploads are Admin-only (403 for CLUB_MEMBER); text-based memory submissions remain functional
    const galleryCountBefore = await prisma.galleryItem.count();
    const galSubRes = await clubGalleryPost(
      jsonPostRequest("http://127.0.0.1:3100/api/club/submissions/gallery", {
        title: "Soundcheck Lights",
        mediaAssetId: photoAsset.id,
        eventId: event.id,
        moderationStatus: "APPROVED",
        isFeatured: true,
      }),
      {}
    );
    expect(galSubRes.status).toBe(403);
    expect(await prisma.galleryItem.count()).toBe(galleryCountBefore);

    const memSubRes = await clubMemoryPost(
      jsonPostRequest("http://127.0.0.1:3100/api/club/submissions/memories", {
        title: "Choir Stage Prep",
        story: "Our team decorated the entire choir stage in snowfall ribbons.",
        moderationStatus: "APPROVED",
      }),
      {}
    );
    expect(memSubRes.status).toBe(201);
    const memJson = await memSubRes.json();
    expect(memJson.data.item.moderationStatus).toBe("PENDING");

    // Admin approves memory via existing Admin moderation endpoint
    setMockSessionCookie(adminToken);
    expect(
      (
        await adminMemoryPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/admin/memories/${memJson.data.item.id}`,
            { moderationStatus: "APPROVED" }
          ),
          { params: Promise.resolve({ id: memJson.data.item.id }) }
        )
      ).status
    ).toBe(200);

    setMockSessionCookie(memberToken);
    const subsGetJson = await (
      await clubSubsGet(getRequest("http://127.0.0.1:3100/api/club/submissions"), {})
    ).json();
    expect(subsGetJson.data.memoryItems[0].moderationStatus).toBe("APPROVED");
    void adminGalleryPatch;

    // Module 7: Internal Announcements strictly CLUB_MEMBERS / ALL_INTERNAL / PUBLIC
    const annJson = await (
      await clubAnnounceGet(
        getRequest("http://127.0.0.1:3100/api/club/announcements"),
        {}
      )
    ).json();
    expect(annJson.data.announcements).toHaveLength(1);
    expect(annJson.data.announcements[0].title).toBe("Crew Briefing at 3 PM");

    // Module 8: Personal Activity History strictly returns organizer actions
    const actJson = await (
      await clubActivityGet(getRequest("http://127.0.0.1:3100/api/club/activity"), {})
    ).json();
    const actions = (actJson.data.logs as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toContain("club.task_updated");
    expect(actions).toContain("club.event_updated");
    expect(actions).toContain("club.registration_checked_in");
    expect(actions).toContain("club.participation_synced");
    expect(actions).toContain("club.memory_submitted");
    expect(actions).not.toContain("club.gallery_submitted");
    expect(actions).not.toContain("club.created"); // Admin's action must NOT leak here
    void regA;
  });
});

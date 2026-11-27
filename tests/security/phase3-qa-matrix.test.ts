import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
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
import { GET as clubDashboardGet } from "@/app/api/club/dashboard/route";
import { GET as clubTasksGet } from "@/app/api/club/tasks/route";
import { PATCH as clubTaskPatch } from "@/app/api/club/tasks/[id]/route";
import { GET as clubEventsGet } from "@/app/api/club/events/route";
import {
  GET as clubEventGet,
  PATCH as clubEventPatch,
} from "@/app/api/club/events/[id]/route";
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
import { POST as clubMemoriesPost } from "@/app/api/club/submissions/memories/route";
import { GET as clubAnnounceGet } from "@/app/api/club/announcements/route";
import { GET as clubActivityGet } from "@/app/api/club/activity/route";
import { GET as mediaGet } from "@/app/api/media/[id]/route";

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "QaMatrixPass2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 3 QA — Full 11-Actor Authorization, 16-Route Matrix & Content Security", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  beforeEach(async () => {
    clearMockSessionCookie();
    await resetIsolatedTestDatabase();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await stopIsolatedTestDatabase();
  });

  async function seedFullQaWorld() {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("QaMatrixPass2026!");

    const [orgClub, legacyClub] = await Promise.all([
      prisma.club.create({
        data: {
          slug: "magnificate-organizing-club",
          name: "Magnificate Organizing Club",
          isOrganizingClub: true,
          isActive: true,
        },
      }),
      prisma.club.create({
        data: {
          slug: "legacy-non-organizing-club",
          name: "Legacy Club",
          isOrganizingClub: false,
          isActive: true,
        },
      }),
    ]);

    const makeUser = async (
      email: string,
      name: string,
      roleIds: string[],
      status: "ACTIVE" | "SUSPENDED" = "ACTIVE"
    ) => {
      const user = await prisma.user.create({
        data: { email, name, passwordHash: pw, status },
      });
      for (const roleId of roleIds) {
        await prisma.userRole.create({ data: { userId: user.id, roleId } });
      }
      return user;
    };

    const [
      student,
      nonMemberAdmin,
      memberAdmin,
      unclubbedMember,
      inactiveMember,
      suspendedMember,
      secondaryClubMember,
      volunteer,
      teamMember,
      representative,
    ] = await Promise.all([
      makeUser("qa.student@college.edu", "Student", [studentRole.id]),
      makeUser("qa.admin.nomem@college.edu", "Admin NoMem", [adminRole.id]),
      makeUser("qa.admin.member@college.edu", "Admin Member", [adminRole.id]),
      makeUser("qa.unclubbed@college.edu", "Unclubbed Member", [clubRole.id]),
      makeUser("qa.inactive.mem@college.edu", "Inactive Member", [clubRole.id]),
      makeUser("qa.suspended@college.edu", "Suspended Member", [clubRole.id]),
      makeUser("qa.secondary@college.edu", "Secondary Club Member", [clubRole.id]),
      makeUser("qa.volunteer@college.edu", "Org Volunteer", [clubRole.id]),
      makeUser("qa.team@college.edu", "Org Team", [clubRole.id]),
      makeUser("qa.rep@college.edu", "Org Representative", [clubRole.id]),
    ]);

    const [
      adminMem,
      _inactiveMem,
      suspendedMem,
      _secondaryMem,
      volMem,
      teamMem,
      repMem,
    ] = await Promise.all([
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: memberAdmin.id, memberType: "REPRESENTATIVE", isActive: true },
      }),
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: inactiveMember.id, memberType: "ORGANIZING_TEAM", isActive: false },
      }),
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: suspendedMember.id, memberType: "ORGANIZING_TEAM", isActive: true },
      }),
      prisma.clubMembership.create({
        data: { clubId: legacyClub.id, userId: secondaryClubMember.id, memberType: "REPRESENTATIVE", isActive: true },
      }),
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: volunteer.id, memberType: "VOLUNTEER", isActive: true },
      }),
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: teamMember.id, memberType: "ORGANIZING_TEAM", isActive: true },
      }),
      prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: representative.id, memberType: "REPRESENTATIVE", isActive: true },
      }),
    ]);
    void _inactiveMem;
    void _secondaryMem;
    void suspendedMem;

    const [volTask, teamTask, repTask] = await Promise.all([
      prisma.memberResponsibility.create({
        data: { clubMembershipId: volMem.id, code: "VOL_DESK", label: "Volunteer Desk", grantedById: nonMemberAdmin.id },
      }),
      prisma.memberResponsibility.create({
        data: { clubMembershipId: teamMem.id, code: "TEAM_OPS", label: "Team Event Ops", grantedById: nonMemberAdmin.id },
      }),
      prisma.memberResponsibility.create({
        data: { clubMembershipId: repMem.id, code: "REP_LEAD", label: "Rep Supervision", grantedById: nonMemberAdmin.id },
      }),
    ]);

    const [assignedEvent, unassignedEvent] = await Promise.all([
      prisma.event.create({
        data: {
          slug: "qa-assigned-gala",
          title: "QA Assigned Gala",
          description: "Assigned event for QA matrix verification.",
          startsAt: new Date("2026-12-03T10:00:00Z"),
          endsAt: new Date("2026-12-03T13:00:00Z"),
          capacity: 25,
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
          ownerId: nonMemberAdmin.id,
          clubId: orgClub.id,
        },
      }),
      prisma.event.create({
        data: {
          slug: "qa-unassigned-gala",
          title: "QA Unassigned Gala",
          description: "Unassigned event isolated from scoped coordinators.",
          startsAt: new Date("2026-12-04T10:00:00Z"),
          endsAt: new Date("2026-12-04T13:00:00Z"),
          capacity: 25,
          publicationStatus: "DRAFT",
          visibility: "CLUB_ONLY",
          ownerId: nonMemberAdmin.id,
          clubId: orgClub.id,
        },
      }),
    ]);

    for (const [uId, mId] of [
      [volunteer.id, volMem.id],
      [teamMember.id, teamMem.id],
      [representative.id, repMem.id],
      [memberAdmin.id, adminMem.id],
    ] as const) {
      await prisma.eventAssignment.create({
        data: {
          eventId: assignedEvent.id,
          userId: uId,
          clubMembershipId: mId,
          responsibility: "Assigned Gala Ops",
          canManageEvent: true,
          canManageRegistrations: true,
          canTrackParticipation: true,
          assignedById: nonMemberAdmin.id,
        },
      });
    }

    const [confirmedReg, pendingReg, cancelledReg, unassignedReg] = await Promise.all([
      prisma.eventRegistration.create({
        data: { eventId: assignedEvent.id, userId: student.id, status: "CONFIRMED", checkInCode: "QACONF1" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: assignedEvent.id, userId: teamMember.id, status: "PENDING", checkInCode: "QAPEND1" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: assignedEvent.id, userId: representative.id, status: "CANCELLED", checkInCode: "QACANC1" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: unassignedEvent.id, userId: student.id, status: "CONFIRMED", checkInCode: "QAUNAS1" },
      }),
    ]);

    const awardedRecord = await prisma.participationRecord.create({
      data: {
        userId: student.id,
        eventId: assignedEvent.id,
        activityType: "solo_prize",
        status: "AWARDED",
        points: 100,
        recordedById: teamMember.id,
      },
    });

    const [publicAsset, memberPrivateAsset, otherPrivateAsset] = await Promise.all([
      prisma.mediaAsset.create({
        data: {
          storageProvider: "LOCAL",
          storageKey: "2026/11/qa-public.png",
          originalFilename: "qa-public.png",
          mimeType: "image/png",
          sizeBytes: 120,
          sha256: "pubsha",
          uploadedById: teamMember.id,
          isPublic: true,
        },
      }),
      prisma.mediaAsset.create({
        data: {
          storageProvider: "LOCAL",
          storageKey: "2026/11/qa-member-private.png",
          originalFilename: "qa-member-private.png",
          mimeType: "image/png",
          sizeBytes: 120,
          sha256: "memprivsha",
          uploadedById: teamMember.id,
          isPublic: false,
        },
      }),
      prisma.mediaAsset.create({
        data: {
          storageProvider: "LOCAL",
          storageKey: "2026/11/qa-admin-private.png",
          originalFilename: "qa-admin-private.png",
          mimeType: "image/png",
          sizeBytes: 120,
          sha256: "admprivsha",
          uploadedById: nonMemberAdmin.id,
          isPublic: false,
        },
      }),
    ]);

    await prisma.announcement.create({
      data: {
        title: "QA Internal Notice",
        body: "Published to club members.",
        priority: "IMPORTANT",
        audience: "CLUB_MEMBERS",
        status: "PUBLISHED",
        publishAt: new Date(Date.now() - 60_000),
        createdById: nonMemberAdmin.id,
      },
    });

    return {
      prisma,
      orgClub,
      student,
      nonMemberAdmin,
      memberAdmin,
      unclubbedMember,
      inactiveMember,
      suspendedMember,
      secondaryClubMember,
      volunteer,
      teamMember,
      representative,
      volTask,
      teamTask,
      repTask,
      assignedEvent,
      unassignedEvent,
      confirmedReg,
      pendingReg,
      cancelledReg,
      unassignedReg,
      awardedRecord,
      publicAsset,
      memberPrivateAsset,
      otherPrivateAsset,
    };
  }

  async function callAll16Routes(
    w: Awaited<ReturnType<typeof seedFullQaWorld>>,
    ids: { taskId: string; eventId: string; regId: string; partId: string }
  ): Promise<Array<{ route: string; status: number }>> {
    const base = "http://127.0.0.1:3100";
    const calls = [
      ["GET /api/club/dashboard", () => clubDashboardGet(getRequest(`${base}/api/club/dashboard`), {})],
      ["GET /api/club/tasks", () => clubTasksGet(getRequest(`${base}/api/club/tasks`), {})],
      [
        "PATCH /api/club/tasks/[id]",
        () =>
          clubTaskPatch(
            jsonPatchRequest(`${base}/api/club/tasks/${ids.taskId}`, { status: "IN_PROGRESS" }),
            { params: Promise.resolve({ id: ids.taskId }) }
          ),
      ],
      ["GET /api/club/events", () => clubEventsGet(getRequest(`${base}/api/club/events`), {})],
      [
        "GET /api/club/events/[id]",
        () =>
          clubEventGet(getRequest(`${base}/api/club/events/${ids.eventId}`), {
            params: Promise.resolve({ id: ids.eventId }),
          }),
      ],
      [
        "PATCH /api/club/events/[id]",
        () =>
          clubEventPatch(
            jsonPatchRequest(`${base}/api/club/events/${ids.eventId}`, { venue: "Updated Venue" }),
            { params: Promise.resolve({ id: ids.eventId }) }
          ),
      ],
      [
        "GET /api/club/events/[id]/registrations",
        () =>
          clubRegsGet(getRequest(`${base}/api/club/events/${ids.eventId}/registrations`), {
            params: Promise.resolve({ id: ids.eventId }),
          }),
      ],
      [
        "POST /api/club/check-in",
        () =>
          clubCheckInPost(
            jsonPostRequest(`${base}/api/club/check-in`, {
              eventId: ids.eventId,
              registrationId: ids.regId,
              checkedIn: true,
            }),
            {}
          ),
      ],
      [
        "PATCH /api/club/registrations/[id]",
        () =>
          clubRegPatch(
            jsonPatchRequest(`${base}/api/club/registrations/${ids.regId}`, { status: "CONFIRMED" }),
            { params: Promise.resolve({ id: ids.regId }) }
          ),
      ],
      ["GET /api/club/participation", () => clubPartGet(getRequest(`${base}/api/club/participation`), {})],
      [
        "POST /api/club/participation",
        () =>
          clubPartPost(
            jsonPostRequest(`${base}/api/club/participation`, {
              eventId: ids.eventId,
              userId: w.student.id,
              activityType: `qa_act_${Math.random().toString(36).slice(2, 8)}`,
              status: "ATTENDED",
              points: 10,
            }),
            {}
          ),
      ],
      [
        "PATCH /api/club/participation/[id]",
        () =>
          clubPartPatch(
            jsonPatchRequest(`${base}/api/club/participation/${ids.partId}`, {
              remarks: "QA verified note",
            }),
            { params: Promise.resolve({ id: ids.partId }) }
          ),
      ],
      [
        "POST /api/club/participation/sync",
        () =>
          clubPartSyncPost(
            jsonPostRequest(`${base}/api/club/participation/sync`, {
              eventId: ids.eventId,
              points: 10,
            }),
            {}
          ),
      ],
      ["GET /api/club/submissions", () => clubSubsGet(getRequest(`${base}/api/club/submissions`), {})],
      [
        "POST /api/club/submissions/gallery",
        () =>
          clubGalleryPost(
            jsonPostRequest(`${base}/api/club/submissions/gallery`, {
              title: "QA Photo",
              mediaAssetId: w.publicAsset.id,
              eventId: ids.eventId,
            }),
            {}
          ),
      ],
      [
        "POST /api/club/submissions/memories",
        () =>
          clubMemoriesPost(
            jsonPostRequest(`${base}/api/club/submissions/memories`, {
              title: "QA Memory",
              story: "Warm campus lights during setup and rehearsal night.",
              mediaAssetId: w.publicAsset.id,
            }),
            {}
          ),
      ],
      ["GET /api/club/announcements", () => clubAnnounceGet(getRequest(`${base}/api/club/announcements`), {})],
      ["GET /api/club/activity", () => clubActivityGet(getRequest(`${base}/api/club/activity`), {})],
    ] as const;

    const results: Array<{ route: string; status: number }> = [];
    for (const [route, fn] of calls) {
      const res = await fn();
      results.push({ route, status: res.status });
    }
    return results;
  }

  it("tests all 16 /api/club/* routes against all 11 actors (denied actors 401/403 vs authorized org members & member-admin)", async () => {
    const w = await seedFullQaWorld();
    const targetIds = {
      taskId: w.teamTask.id,
      eventId: w.assignedEvent.id,
      regId: w.confirmedReg.id,
      partId: w.awardedRecord.id,
    };

    // 1. Unauthenticated GUEST -> 401 across all 16 route handlers
    clearMockSessionCookie();
    for (const row of await callAll16Routes(w, targetIds)) {
      expect(row.status, `Guest expected 401 on ${row.route}`).toBe(401);
    }

    // 2. Denied authenticated actors -> 403 across ALL 16 route handlers
    for (const email of [
      w.student.email,
      w.nonMemberAdmin.email,
      w.unclubbedMember.email,
      w.inactiveMember.email,
      w.secondaryClubMember.email,
    ]) {
      const tok = await loginAs(email);
      setMockSessionCookie(tok);
      for (const row of await callAll16Routes(w, targetIds)) {
        expect(row.status, `${email} expected 403 on ${row.route}`).toBe(403);
      }
    }

    // 3. Suspended user -> session invalidated / blocked (401) across ALL 16 route handlers
    const suspTok = await loginAs(w.suspendedMember.email);
    await w.prisma.user.update({
      where: { id: w.suspendedMember.id },
      data: { status: "SUSPENDED" },
    });
    setMockSessionCookie(suspTok);
    for (const row of await callAll16Routes(w, targetIds)) {
      expect(row.status, `Suspended user expected 401 on ${row.route}`).toBe(401);
    }

    // 4. Active ADMIN WITH active Organizing Club membership -> authorized (200/201) across all 16 route handlers
    const adminTask = await w.prisma.memberResponsibility.create({
      data: {
        clubMembershipId: (
          await w.prisma.clubMembership.findFirstOrThrow({ where: { userId: w.memberAdmin.id } })
        ).id,
        code: "ADM_CHECK",
        label: "Admin Check Task",
      },
    });
    const memAdminTok = await loginAs(w.memberAdmin.email);
    setMockSessionCookie(memAdminTok);
    for (const row of await callAll16Routes(w, {
      ...targetIds,
      taskId: adminTask.id,
    })) {
      expect([200, 201], `Member-Admin failed on ${row.route}: ${row.status}`).toContain(
        row.status
      );
    }

    // 5. ORGANIZING_TEAM and REPRESENTATIVE -> authorized (200/201) on own tasks & assigned event ops
    for (const [email, taskId] of [
      [w.teamMember.email, w.teamTask.id],
      [w.representative.email, w.repTask.id],
    ] as const) {
      const tok = await loginAs(email);
      setMockSessionCookie(tok);
      for (const row of await callAll16Routes(w, { ...targetIds, taskId })) {
        if (row.route === "POST /api/club/submissions/gallery") {
          expect(row.status, `${email} must be blocked from ${row.route}`).toBe(403);
        } else {
          expect([200, 201], `${email} failed on ${row.route}: ${row.status}`).toContain(row.status);
        }
      }
    }

    // Verify every mutating /api/club/* endpoint created a scoped AuditLog record
    const repActions = (
      await w.prisma.auditLog.findMany({
        where: { actorUserId: w.representative.id },
        select: { action: true },
      })
    ).map((a) => a.action);
    expect(repActions).toEqual(
      expect.arrayContaining([
        "club.task_updated",
        "club.event_updated",
        "club.registration_checkin_repeated",
        "club.registration_updated",
        "club.participation_recorded",
        "club.participation_updated",
        "club.participation_synced",
        "club.memory_submitted",
      ])
    );

    // 6. VOLUNTEER tier -> allowed read + desk check-in + 0-pt participation; blocked (403) on tier-restricted ops
    const volTok = await loginAs(w.volunteer.email);
    setMockSessionCookie(volTok);
    expect(
      (
        await clubTaskPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/club/tasks/${w.volTask.id}`, {
            status: "COMPLETED",
          }),
          { params: Promise.resolve({ id: w.volTask.id }) }
        )
      ).status
    ).toBe(200);
    expect(
      (
        await clubCheckInPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/check-in", {
            eventId: w.assignedEvent.id,
            registrationId: w.confirmedReg.id,
            checkedIn: false, // undo forbidden for VOLUNTEER
          }),
          {}
        )
      ).status
    ).toBe(403);
    // Volunteer CANNOT downgrade or edit existing scored/awarded participation record!
    expect(
      (
        await clubPartPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/club/participation/${w.awardedRecord.id}`,
            { status: "ATTENDED", points: 0 }
          ),
          { params: Promise.resolve({ id: w.awardedRecord.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await clubPartPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/club/participation/${w.awardedRecord.id}`,
            { remarks: "Tamper" }
          ),
          { params: Promise.resolve({ id: w.awardedRecord.id }) }
        )
      ).status
    ).toBe(403);
  });

  it("tests horizontal IDOR, malformed IDs, invalid/missing payloads, boundaries & DB error non-disclosure across routes", async () => {
    const w = await seedFullQaWorld();
    const teamTok = await loginAs(w.teamMember.email);
    setMockSessionCookie(teamTok);
    const base = "http://127.0.0.1:3100";

    // Horizontal IDOR: unassigned event & foreign task/reg/record -> 403/404
    expect(
      (
        await clubTaskPatch(
          jsonPatchRequest(`${base}/api/club/tasks/${w.repTask.id}`, { status: "COMPLETED" }),
          { params: Promise.resolve({ id: w.repTask.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await clubEventPatch(
          jsonPatchRequest(`${base}/api/club/events/${w.unassignedEvent.id}`, { venue: "Hijack" }),
          { params: Promise.resolve({ id: w.unassignedEvent.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await clubRegPatch(
          jsonPatchRequest(`${base}/api/club/registrations/${w.unassignedReg.id}`, {
            status: "CANCELLED",
          }),
          { params: Promise.resolve({ id: w.unassignedReg.id }) }
        )
      ).status
    ).toBe(403);

    // Malformed UUID params & missing/invalid payloads -> 400
    const invalidResponses = await Promise.all([
      clubTaskPatch(
        jsonPatchRequest(`${base}/api/club/tasks/bad-uuid`, { status: "COMPLETED" }),
        { params: Promise.resolve({ id: "bad-uuid" }) }
      ),
      clubEventGet(getRequest(`${base}/api/club/events/not-uuid`), {
        params: Promise.resolve({ id: "not-uuid" }),
      }),
      clubEventPatch(
        jsonPatchRequest(`${base}/api/club/events/${w.assignedEvent.id}`, {
          startsAt: "2026-12-05T10:00:00Z",
          endsAt: "2026-12-05T09:00:00Z",
        }),
        { params: Promise.resolve({ id: w.assignedEvent.id }) }
      ),
      clubRegsGet(getRequest(`${base}/api/club/events/${w.assignedEvent.id}/registrations?status=INVALID`), {
        params: Promise.resolve({ id: w.assignedEvent.id }),
      }),
      clubCheckInPost(
        jsonPostRequest(`${base}/api/club/check-in`, { eventId: w.assignedEvent.id }), // missing code/regId
        {}
      ),
      clubRegPatch(
        jsonPatchRequest(`${base}/api/club/registrations/bad`, { checkedIn: true }),
        { params: Promise.resolve({ id: "bad" }) }
      ),
      clubPartGet(getRequest(`${base}/api/club/participation?eventId=not-a-uuid`), {}),
      clubPartPost(
        jsonPostRequest(`${base}/api/club/participation`, {
          eventId: w.assignedEvent.id,
          userId: w.student.id,
          activityType: "x", // < 2 chars
          points: 99_999, // > 10000
        }),
        {}
      ),
      clubPartPatch(
        jsonPatchRequest(`${base}/api/club/participation/${w.awardedRecord.id}`, {}),
        { params: Promise.resolve({ id: w.awardedRecord.id }) }
      ),
      clubPartSyncPost(
        jsonPostRequest(`${base}/api/club/participation/sync`, { eventId: "bad", points: -5 }),
        {}
      ),
      clubMemoriesPost(
        jsonPostRequest(`${base}/api/club/submissions/memories`, {
          title: "X".repeat(200), // > 160
          story: "short",
        }),
        {}
      ),
    ]);
    for (const r of invalidResponses) {
      expect(r.status).toBe(400);
    }

    // Admin-only gallery submissions: CLUB_MEMBER is rejected with 403 even on malformed/valid payloads
    const galDenied = await clubGalleryPost(
      jsonPostRequest(`${base}/api/club/submissions/gallery`, {
        title: "Private Asset Leak Attempt",
        mediaAssetId: w.memberPrivateAsset.id,
      }),
      {}
    );
    expect(galDenied.status).toBe(403);

    const privateMem = await clubMemoriesPost(
      jsonPostRequest(`${base}/api/club/submissions/memories`, {
        title: "Private Memory Leak Attempt",
        story: "Trying to expose a private image asset through memory submissions.",
        mediaAssetId: w.otherPrivateAsset.id,
      }),
      {}
    );
    expect([400, 403]).toContain(privateMem.status);

    const xssTitle = '<script>alert("xss")</script> javascript:alert(1)';
    const spoofedMem = await clubMemoriesPost(
      jsonPostRequest(`${base}/api/club/submissions/memories`, {
        title: xssTitle,
        story: "Safe stored string story for memory moderation.",
        moderationStatus: "APPROVED",
        isFeatured: true,
        submittedById: w.nonMemberAdmin.id,
        moderatedById: w.nonMemberAdmin.id,
      }),
      {}
    );
    expect(spoofedMem.status).toBe(201);
    const spoofedItem = (await spoofedMem.json()).data.item;
    expect(spoofedItem.moderationStatus).toBe("PENDING");
    expect(spoofedItem.isFeatured).toBe(false);
    expect(spoofedItem.authorId).toBe(w.teamMember.id);
    expect(spoofedItem.moderatedById).toBeNull();

    // Switching CLUB_ONLY event with private banner -> PUBLIC without clearing banner must be rejected (400)
    await w.prisma.event.update({
      where: { id: w.assignedEvent.id },
      data: { visibility: "CLUB_ONLY", bannerMediaId: w.memberPrivateAsset.id },
    });
    const stayPrivateRes = await clubEventPatch(
      jsonPatchRequest(`${base}/api/club/events/${w.assignedEvent.id}`, {
        venue: "Updated While Club Only",
      }),
      { params: Promise.resolve({ id: w.assignedEvent.id }) }
    );
    expect(stayPrivateRes.status).toBe(200);

    const leakPublicBannerRes = await clubEventPatch(
      jsonPatchRequest(`${base}/api/club/events/${w.assignedEvent.id}`, {
        visibility: "PUBLIC",
      }),
      { params: Promise.resolve({ id: w.assignedEvent.id }) }
    );
    expect(leakPublicBannerRes.status).toBe(400);

    const recordedActions = (
      await w.prisma.auditLog.findMany({
        where: { actorUserId: w.teamMember.id },
        select: { action: true },
      })
    ).map((a) => a.action);
    expect(recordedActions).toEqual(
      expect.arrayContaining(["club.event_updated", "club.memory_submitted"])
    );

    // Confirm guest cannot access private media asset via public /api/media/[id]
    clearMockSessionCookie();
    const guestPrivateMediaRes = await mediaGet(
      getRequest(`${base}/api/media/${w.memberPrivateAsset.id}`),
      { params: Promise.resolve({ id: w.memberPrivateAsset.id }) }
    );
    expect(guestPrivateMediaRes.status).toBe(403);

    // Unexpected DB failure must emit clean 500 without leaking SQL/stack/secrets
    setMockSessionCookie(teamTok);
    const spy = vi
      .spyOn(w.prisma.announcement, "findMany")
      .mockRejectedValueOnce(new Error("ECONNREFUSED postgres://secret:pass@db/magnificate"));
    const dbErrRes = await clubAnnounceGet(getRequest(`${base}/api/club/announcements`), {});
    spy.mockRestore();
    expect(dbErrRes.status).toBe(500);
    const dbErrText = await dbErrRes.text();
    expect(dbErrText).toContain("INTERNAL_ERROR");
    expect(dbErrText).not.toContain("ECONNREFUSED");
    expect(dbErrText).not.toContain("secret:pass");
    expect(dbErrText).not.toContain("postgres://");
  });
});

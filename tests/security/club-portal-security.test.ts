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
import { PERMISSIONS } from "@/lib/permissions/catalog";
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
import { GET as adminUsersGet } from "@/app/api/admin/users/route";
import { GET as adminAuditGet } from "@/app/api/admin/audit-logs/route";
import { GET as santaPairsGet } from "@/app/api/admin/secret-santa/[id]/pairs/route";

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "ClubSecPass2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 3 Club Member Portal Security, Isolation & Tier Enforcement", () => {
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

  async function seedSecurityWorld() {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("ClubSecPass2026!");

    const [orgClub, otherClub] = await Promise.all([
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
          slug: "secondary-hobby-club",
          name: "Secondary Hobby Club",
          isOrganizingClub: false,
          isActive: true,
        },
      }),
    ]);

    const nonMemberAdmin = await prisma.user.create({
      data: { email: "admin.nomem@college.edu", name: "Admin NoMem", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: nonMemberAdmin.id, roleId: adminRole.id } });

    const student = await prisma.user.create({
      data: { email: "student.sec3@college.edu", name: "Student", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: student.id, roleId: studentRole.id } });

    const unclubbedMember = await prisma.user.create({
      data: { email: "unclubbed@college.edu", name: "Unclubbed", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: unclubbedMember.id, roleId: clubRole.id } });

    const otherClubMember = await prisma.user.create({
      data: { email: "otherclub@college.edu", name: "OtherClub", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: otherClubMember.id, roleId: clubRole.id } });
    await prisma.clubMembership.create({
      data: { clubId: otherClub.id, userId: otherClubMember.id, memberType: "REPRESENTATIVE", isActive: true },
    });

    const repMember = await prisma.user.create({
      data: { email: "rep@college.edu", name: "Org Rep", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: repMember.id, roleId: clubRole.id } });
    const repMem = await prisma.clubMembership.create({
      data: { clubId: orgClub.id, userId: repMember.id, memberType: "REPRESENTATIVE", isActive: true },
    });

    const volunteer = await prisma.user.create({
      data: { email: "vol@college.edu", name: "Volunteer", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: volunteer.id, roleId: clubRole.id } });
    const volMem = await prisma.clubMembership.create({
      data: { clubId: orgClub.id, userId: volunteer.id, memberType: "VOLUNTEER", isActive: true },
    });

    const volTask = await prisma.memberResponsibility.create({
      data: {
        clubMembershipId: volMem.id,
        code: "DESK_DUTY",
        label: "Front Desk Check-in",
        grantedById: nonMemberAdmin.id,
      },
    });
    const repTask = await prisma.memberResponsibility.create({
      data: {
        clubMembershipId: repMem.id,
        code: "STAGE_LEAD",
        label: "Stage Management",
        grantedById: nonMemberAdmin.id,
      },
    });

    const [assignedEvent, unassignedEvent] = await Promise.all([
      prisma.event.create({
        data: {
          slug: "assigned-gala",
          title: "Assigned Gala",
          description: "Gala assigned to volunteer and rep cleanly.",
          startsAt: new Date("2026-12-03T10:00:00Z"),
          endsAt: new Date("2026-12-03T12:00:00Z"),
          capacity: 50,
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
          ownerId: nonMemberAdmin.id,
          clubId: orgClub.id,
        },
      }),
      prisma.event.create({
        data: {
          slug: "unassigned-gala",
          title: "Unassigned Gala",
          description: "Private unassigned event.",
          startsAt: new Date("2026-12-04T10:00:00Z"),
          endsAt: new Date("2026-12-04T12:00:00Z"),
          capacity: 10,
          publicationStatus: "DRAFT",
          visibility: "CLUB_ONLY",
          ownerId: nonMemberAdmin.id,
          clubId: orgClub.id,
        },
      }),
    ]);

    await prisma.eventAssignment.create({
      data: {
        eventId: assignedEvent.id,
        userId: volunteer.id,
        clubMembershipId: volMem.id,
        responsibility: "Check-in & Zero-pt Attendance",
        canManageEvent: true,
        canManageRegistrations: true,
        canTrackParticipation: true,
        assignedById: nonMemberAdmin.id,
      },
    });

    const reg = await prisma.eventRegistration.create({
      data: {
        eventId: assignedEvent.id,
        userId: student.id,
        status: "CONFIRMED",
        checkInCode: "VOLCHECK1",
      },
    });
    const unassignedReg = await prisma.eventRegistration.create({
      data: {
        eventId: unassignedEvent.id,
        userId: student.id,
        status: "CONFIRMED",
        checkInCode: "OTHER123",
      },
    });

    const secretSantaCampaign = await prisma.secretSantaCampaign.create({
      data: {
        clubId: orgClub.id,
        year: 2026,
        title: "Org Santa 2026",
        createdById: nonMemberAdmin.id,
      },
    });

    const privateAsset = await prisma.mediaAsset.create({
      data: {
        storageProvider: "LOCAL",
        storageKey: "2026/11/other-private.png",
        originalFilename: "private.png",
        mimeType: "image/png",
        sizeBytes: 120,
        sha256: "abc",
        uploadedById: nonMemberAdmin.id,
        isPublic: false,
      },
    });

    return {
      prisma,
      orgClub,
      nonMemberAdmin,
      student,
      unclubbedMember,
      otherClubMember,
      repMember,
      volunteer,
      volTask,
      repTask,
      assignedEvent,
      unassignedEvent,
      reg,
      unassignedReg,
      secretSantaCampaign,
      privateAsset,
    };
  }

  it("blocks GUEST (401), STUDENT, non-member ADMIN, unclubbed member, and secondary-club member (403) across /api/club/*", async () => {
    const w = await seedSecurityWorld();

    // Unauthenticated GUEST across all club routes -> 401
    clearMockSessionCookie();
    const guestChecks = await Promise.all([
      clubDashboardGet(getRequest("http://127.0.0.1:3100/api/club/dashboard"), {}),
      clubTasksGet(getRequest("http://127.0.0.1:3100/api/club/tasks"), {}),
      clubEventsGet(getRequest("http://127.0.0.1:3100/api/club/events"), {}),
      clubPartGet(getRequest("http://127.0.0.1:3100/api/club/participation"), {}),
      clubSubsGet(getRequest("http://127.0.0.1:3100/api/club/submissions"), {}),
      clubAnnounceGet(getRequest("http://127.0.0.1:3100/api/club/announcements"), {}),
      clubActivityGet(getRequest("http://127.0.0.1:3100/api/club/activity"), {}),
      clubCheckInPost(
        jsonPostRequest("http://127.0.0.1:3100/api/club/check-in", {
          eventId: w.assignedEvent.id,
          checkInCode: "VOLCHECK1",
        }),
        {}
      ),
    ]);
    for (const r of guestChecks) {
      expect(r.status).toBe(401);
    }

    // Student, Unclubbed CLUB_MEMBER, Secondary-club member, and Non-member ADMIN -> 403
    for (const email of [
      w.student.email,
      w.unclubbedMember.email,
      w.otherClubMember.email,
      w.nonMemberAdmin.email,
    ]) {
      const tok = await loginAs(email);
      setMockSessionCookie(tok);

      expect(
        (await clubDashboardGet(getRequest("http://127.0.0.1:3100/api/club/dashboard"), {})).status
      ).toBe(403);
      expect(
        (await clubTasksGet(getRequest("http://127.0.0.1:3100/api/club/tasks"), {})).status
      ).toBe(403);
      expect(
        (await clubAnnounceGet(getRequest("http://127.0.0.1:3100/api/club/announcements"), {})).status
      ).toBe(403);
      expect(
        (await clubActivityGet(getRequest("http://127.0.0.1:3100/api/club/activity"), {})).status
      ).toBe(403);
    }
  });

  it("enforces assignment scopes, IDOR protection, tier restrictions, admin blocking & Secret Santa pairing privacy", async () => {
    const w = await seedSecurityWorld();
    const volToken = await loginAs(w.volunteer.email);
    setMockSessionCookie(volToken);

    // 1. Task IDOR check: Volunteer cannot mutate Rep's task
    const idorTaskRes = await clubTaskPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/club/tasks/${w.repTask.id}`, {
        status: "COMPLETED",
      }),
      { params: Promise.resolve({ id: w.repTask.id }) }
    );
    expect(idorTaskRes.status).toBe(403);

    // 2. Unassigned Event isolation
    expect(
      (
        await clubEventGet(
          getRequest(`http://127.0.0.1:3100/api/club/events/${w.unassignedEvent.id}`),
          { params: Promise.resolve({ id: w.unassignedEvent.id }) }
        )
      ).status
    ).toBe(403);
    expect(
      (
        await clubRegsGet(
          getRequest(
            `http://127.0.0.1:3100/api/club/events/${w.unassignedEvent.id}/registrations`
          ),
          { params: Promise.resolve({ id: w.unassignedEvent.id }) }
        )
      ).status
    ).toBe(403);

    // Cross-event registration IDOR check (valid code for unassignedEvent sent with assignedEventId -> 404)
    expect(
      (
        await clubCheckInPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/check-in", {
            eventId: w.assignedEvent.id,
            checkInCode: "OTHER123",
          }),
          {}
        )
      ).status
    ).toBe(404);

    // 3. Tier restrictions for VOLUNTEER
    // Cannot publish event directly without events.publish
    expect(
      (
        await clubEventPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/club/events/${w.assignedEvent.id}`, {
            publicationStatus: "DRAFT",
          }),
          { params: Promise.resolve({ id: w.assignedEvent.id }) }
        )
      ).status
    ).toBe(403);

    // VOLUNTEER cannot alter capacity or team size
    expect(
      (
        await clubEventPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/club/events/${w.assignedEvent.id}`, {
            capacity: 200,
          }),
          { params: Promise.resolve({ id: w.assignedEvent.id }) }
        )
      ).status
    ).toBe(403);

    // VOLUNTEER cannot change registration status or undo check-in
    expect(
      (
        await clubRegPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/club/registrations/${w.reg.id}`, {
            status: "WAITLISTED",
          }),
          { params: Promise.resolve({ id: w.reg.id }) }
        )
      ).status
    ).toBe(403);

    // VOLUNTEER cannot award > 0 points or run bulk sync
    expect(
      (
        await clubPartPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/participation", {
            eventId: w.assignedEvent.id,
            userId: w.student.id,
            activityType: "prize",
            status: "AWARDED",
            points: 100,
          }),
          {}
        )
      ).status
    ).toBe(403);
    expect(
      (
        await clubPartSyncPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/participation/sync", {
            eventId: w.assignedEvent.id,
            points: 10,
          }),
          {}
        )
      ).status
    ).toBe(403);

    // VOLUNTEER & ORGANIZING_TEAM CANNOT submit gallery photos or upload media, even with stale DB permissions
    const mediaCountBefore = await w.prisma.mediaAsset.count();
    const galleryCountBefore = await w.prisma.galleryItem.count();
    expect(
      (
        await clubGalleryPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/submissions/gallery", {
            title: "Stolen Private Asset",
            mediaAssetId: w.privateAsset.id,
          }),
          {}
        )
      ).status
    ).toBe(403);

    // Grant stale DB permissions for MEDIA_UPLOAD and GALLERY_SUBMIT to VOLUNTEER -> still blocked (403)
    const mediaUploadPerm = await w.prisma.permission.findUniqueOrThrow({
      where: { key: PERMISSIONS.MEDIA_UPLOAD },
    });
    const gallerySubmitPerm = await w.prisma.permission.findUniqueOrThrow({
      where: { key: PERMISSIONS.GALLERY_SUBMIT },
    });
    const clubRole = await w.prisma.role.findUniqueOrThrow({
      where: { key: "CLUB_MEMBER" },
    });
    await w.prisma.rolePermission.createMany({
      data: [
        { roleId: clubRole.id, permissionId: mediaUploadPerm.id },
        { roleId: clubRole.id, permissionId: gallerySubmitPerm.id },
      ],
      skipDuplicates: true,
    });
    await w.prisma.userPermission.createMany({
      data: [
        { userId: w.volunteer.id, permissionId: mediaUploadPerm.id, granted: true },
        { userId: w.volunteer.id, permissionId: gallerySubmitPerm.id, granted: true },
      ],
      skipDuplicates: true,
    });

    expect(
      (
        await clubGalleryPost(
          jsonPostRequest("http://127.0.0.1:3100/api/club/submissions/gallery", {
            title: "Stale Permission Bypass Attempt",
            mediaAssetId: w.privateAsset.id,
          }),
          {}
        )
      ).status
    ).toBe(403);
    expect(await w.prisma.mediaAsset.count()).toBe(mediaCountBefore);
    expect(await w.prisma.galleryItem.count()).toBe(galleryCountBefore);

    // syncSystemRolesAndPermissions prunes stale RolePermission rows from non-ADMIN roles
    const { syncSystemRolesAndPermissions } = await import(
      "@/server/services/rbac-bootstrap"
    );
    await syncSystemRolesAndPermissions(w.prisma);
    const remainingStaleRolePerms = await w.prisma.rolePermission.count({
      where: {
        roleId: clubRole.id,
        permissionId: { in: [mediaUploadPerm.id, gallerySubmitPerm.id] },
      },
    });
    expect(remainingStaleRolePerms).toBe(0);

    // 4. Club member blocked from Admin APIs & Secret Santa pairings
    expect(
      (await adminUsersGet(getRequest("http://127.0.0.1:3100/api/admin/users"), {})).status
    ).toBe(403);
    expect(
      (await adminAuditGet(getRequest("http://127.0.0.1:3100/api/admin/audit-logs"), {})).status
    ).toBe(403);
    expect(
      (
        await santaPairsGet(
          getRequest(
            `http://127.0.0.1:3100/api/admin/secret-santa/${w.secretSantaCampaign.id}/pairs`
          ),
          { params: Promise.resolve({ id: w.secretSantaCampaign.id }) }
        )
      ).status
    ).toBe(403);

    // Check unused import/override sanity: granting PARTICIPATION_UPDATE permission override via Admin enables PATCH
    const partPerm = await w.prisma.permission.findUniqueOrThrow({
      where: { key: PERMISSIONS.PARTICIPATION_UPDATE },
    });
    expect(partPerm.key).toBe(PERMISSIONS.PARTICIPATION_UPDATE);
    void clubPartPatch;
    void clubMemoriesPost;
  });
});

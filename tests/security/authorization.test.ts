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
import { listDevInvitationDeliveries } from "@/lib/auth/dev-mailbox";
import { GET as meGet } from "@/app/api/auth/me/route";
import {
  GET as adminUsersGet,
} from "@/app/api/admin/users/route";
import { GET as userByIdGet } from "@/app/api/users/[id]/route";
import { PATCH as userRolesPatch } from "@/app/api/admin/users/[id]/roles/route";
import { PATCH as userStatusPatch } from "@/app/api/admin/users/[id]/status/route";
import { POST as adminInvitesPost } from "@/app/api/admin/invitations/route";
import { POST as revokeInvitePost } from "@/app/api/admin/invitations/[id]/revoke/route";
import { POST as inviteAcceptPost } from "@/app/api/auth/invitations/accept/route";
import { GET as testInvitesGet } from "@/app/api/test/invitations/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  GET as eventsGet,
  POST as eventsPost,
} from "@/app/api/events/route";
import { GET as eventByIdGet } from "@/app/api/events/[id]/route";
import { GET as eventRegistrationsGet } from "@/app/api/events/[id]/registrations/route";
import { POST as registerEventPost } from "@/app/api/events/[id]/register/route";
import { POST as lettersPost } from "@/app/api/letters/route";
import { GET as adminLettersGet } from "@/app/api/admin/letters/route";
import { GET as auditLogsGet } from "@/app/api/admin/audit-logs/route";

async function seedActors() {
  const prisma = await startIsolatedTestDatabase();
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });

  const pw = await hashPassword("Password2026!");

  const admin = await prisma.user.create({
    data: { email: "admin.sec@college.edu", name: "Admin", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

  const club = await prisma.club.create({
    data: {
      slug: "christmas-choir",
      name: "Christmas Choir Club",
      isOrganizingClub: true,
      isActive: true,
    },
  });

  const clubMember = await prisma.user.create({
    data: { email: "member.sec@college.edu", name: "Club Member", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: clubMember.id, roleId: clubRole.id } });
  await prisma.clubMembership.create({
    data: { clubId: club.id, userId: clubMember.id, memberType: "ORGANIZING_TEAM" },
  });

  const studentA = await prisma.user.create({
    data: { email: "student.a@college.edu", name: "Student A", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: studentA.id, roleId: studentRole.id } });

  const studentB = await prisma.user.create({
    data: { email: "student.b@college.edu", name: "Student B", passwordHash: pw, status: "ACTIVE" },
  });
  await prisma.userRole.create({ data: { userId: studentB.id, roleId: studentRole.id } });

  return { prisma, admin, club, clubMember, studentA, studentB };
}

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "Password2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 1 Security & Authorization Boundaries", () => {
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

  it("blocks GUEST access to all protected routes", async () => {
    const { studentA } = await seedActors();
    clearMockSessionCookie();

    expect((await meGet(getRequest("http://127.0.0.1:3100/api/auth/me"), {})).status).toBe(401);
    expect((await adminUsersGet(getRequest("http://127.0.0.1:3100/api/admin/users"), {})).status).toBe(401);
    expect((await auditLogsGet(getRequest("http://127.0.0.1:3100/api/admin/audit-logs"), {})).status).toBe(401);
    expect((await adminLettersGet(getRequest("http://127.0.0.1:3100/api/admin/letters"), {})).status).toBe(401);
    expect(
      (
        await userByIdGet(getRequest(`http://127.0.0.1:3100/api/users/${studentA.id}`), {
          params: Promise.resolve({ id: studentA.id }),
        })
      ).status
    ).toBe(401);
    expect(
      (
        await lettersPost(
          jsonPostRequest("http://127.0.0.1:3100/api/letters", {
            recipientLabel: "To Santa",
            body: "Guests must not be allowed to submit letters.",
          }),
          {}
        )
      ).status
    ).toBe(401);
  });

  it("prevents STUDENT vertical privilege escalation and IDOR access", async () => {
    const { studentA, studentB } = await seedActors();
    const studentAToken = await loginAs(studentA.email);
    setMockSessionCookie(studentAToken);

    // Admin endpoints rejected (403)
    expect((await adminUsersGet(getRequest("http://127.0.0.1:3100/api/admin/users"), {})).status).toBe(403);
    expect((await auditLogsGet(getRequest("http://127.0.0.1:3100/api/admin/audit-logs"), {})).status).toBe(403);
    expect((await adminLettersGet(getRequest("http://127.0.0.1:3100/api/admin/letters"), {})).status).toBe(403);
    expect(
      (
        await adminInvitesPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
            email: "escalated@college.edu",
            roleKey: "ADMIN",
          }),
          {}
        )
      ).status
    ).toBe(403);

    // Cannot elevate own role
    expect(
      (
        await userRolesPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/admin/users/${studentA.id}/roles`, {
            roleKeys: ["ADMIN"],
          }),
          { params: Promise.resolve({ id: studentA.id }) }
        )
      ).status
    ).toBe(403);

    // IDOR: can read self, cannot read Student B
    expect(
      (
        await userByIdGet(getRequest(`http://127.0.0.1:3100/api/users/${studentA.id}`), {
          params: Promise.resolve({ id: studentA.id }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await userByIdGet(getRequest(`http://127.0.0.1:3100/api/users/${studentB.id}`), {
          params: Promise.resolve({ id: studentB.id }),
        })
      ).status
    ).toBe(403);
  });

  it("restricts CLUB_MEMBER to assigned event responsibilities only", async () => {
    const { prisma, admin, clubMember } = await seedActors();
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    const assignedRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "assigned-event",
        title: "Assigned Workshop",
        description: "Ornaments crafting booth managed by assigned desk team.",
        startsAt: "2026-12-04T10:00:00Z",
        endsAt: "2026-12-04T13:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
      }),
      {}
    );
    const assignedEventId = (await assignedRes.json()).data.event.id as string;

    const unassignedRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "unassigned-event",
        title: "Other Event",
        description: "Stage showcase managed by a separate crew.",
        startsAt: "2026-12-05T10:00:00Z",
        endsAt: "2026-12-05T13:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
      }),
      {}
    );
    const unassignedEventId = (await unassignedRes.json()).data.event.id as string;

    await prisma.eventAssignment.create({
      data: {
        eventId: assignedEventId,
        userId: clubMember.id,
        responsibility: "REGISTRATION_DESK",
        canManageEvent: false,
        canManageRegistrations: true,
        canTrackParticipation: false,
        assignedById: admin.id,
      },
    });

    const memberToken = await loginAs(clubMember.email);
    setMockSessionCookie(memberToken);

    // Allowed on assigned event registrations
    expect(
      (
        await eventRegistrationsGet(
          getRequest(`http://127.0.0.1:3100/api/events/${assignedEventId}/registrations`),
          { params: Promise.resolve({ id: assignedEventId }) }
        )
      ).status
    ).toBe(200);

    // Forbidden on unassigned event registrations and admin operations
    expect(
      (
        await eventRegistrationsGet(
          getRequest(`http://127.0.0.1:3100/api/events/${unassignedEventId}/registrations`),
          { params: Promise.resolve({ id: unassignedEventId }) }
        )
      ).status
    ).toBe(403);
    expect((await auditLogsGet(getRequest("http://127.0.0.1:3100/api/admin/audit-logs"), {})).status).toBe(403);
  });

  it("rejects reused, expired, and revoked invitations and ignores client role spoofing", async () => {
    const { prisma, admin } = await seedActors();
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    // Single-use & client role spoofing check
    await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "invitee1@college.edu",
        roleKey: "STUDENT",
      }),
      {}
    );
    const token1 = listDevInvitationDeliveries("invitee1@college.edu")[0]!.rawToken;

    clearMockSessionCookie();
    const firstAccept = await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: token1,
        name: "Invitee One",
        password: "Password2026!",
        roleKey: "ADMIN", // spoofed field must be ignored
        roles: ["ADMIN"],
      }),
      {}
    );
    expect(firstAccept.status).toBe(201);
    expect((await firstAccept.json()).data.user.roleKey).toBe("STUDENT");

    // Reuse attempt fails
    const reuseAccept = await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: token1,
        name: "Invitee One Again",
        password: "Password2026!",
      }),
      {}
    );
    expect(reuseAccept.status).toBe(409);

    // Revoked invitation fails
    setMockSessionCookie(adminToken);
    const revInviteRes = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "revoked@college.edu",
        roleKey: "STUDENT",
      }),
      {}
    );
    const revInviteId = (await revInviteRes.json()).data.invitation.id as string;
    const revToken = listDevInvitationDeliveries("revoked@college.edu")[0]!.rawToken;
    await revokeInvitePost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/invitations/${revInviteId}/revoke`,
        {}
      ),
      { params: Promise.resolve({ id: revInviteId }) }
    );

    clearMockSessionCookie();
    expect(
      (
        await inviteAcceptPost(
          jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
            token: revToken,
            name: "Revoked User",
            password: "Password2026!",
          }),
          {}
        )
      ).status
    ).toBe(400);

    // Expired invitation fails
    setMockSessionCookie(adminToken);
    const expInviteRes = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "expired@college.edu",
        roleKey: "STUDENT",
      }),
      {}
    );
    const expInviteId = (await expInviteRes.json()).data.invitation.id as string;
    const expToken = listDevInvitationDeliveries("expired@college.edu")[0]!.rawToken;
    await prisma.invitation.update({
      where: { id: expInviteId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    clearMockSessionCookie();
    expect(
      (
        await inviteAcceptPost(
          jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
            token: expToken,
            name: "Expired User",
            password: "Password2026!",
          }),
          {}
        )
      ).status
    ).toBe(400);
  });

  it("enforces backend event visibility rules and immediately invalidates suspended sessions", async () => {
    const { admin, club, clubMember, studentA, studentB } = await seedActors();
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    const draftRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "secret-draft",
        title: "Secret Draft",
        description: "Unpublished internal planning session.",
        startsAt: "2026-12-02T10:00:00Z",
        endsAt: "2026-12-02T12:00:00Z",
        publicationStatus: "DRAFT",
        visibility: "PUBLIC",
      }),
      {}
    );
    const draftId = (await draftRes.json()).data.event.id as string;

    const clubOnlyRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "club-rehearsal",
        title: "Choir Rehearsal",
        description: "Private rehearsal for choir club members.",
        startsAt: "2026-12-02T14:00:00Z",
        endsAt: "2026-12-02T16:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "CLUB_ONLY",
        clubId: club.id,
      }),
      {}
    );
    const clubOnlyId = (await clubOnlyRes.json()).data.event.id as string;

    const selectedRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "vip-gala",
        title: "Selected Participants Gala",
        description: "Finalists showcase for invited participants.",
        startsAt: "2026-12-12T17:00:00Z",
        endsAt: "2026-12-12T20:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "SELECTED_PARTICIPANTS",
        selectedParticipantIds: [studentA.id],
      }),
      {}
    );
    const selectedId = (await selectedRes.json()).data.event.id as string;

    // Guest sees none of the three
    clearMockSessionCookie();
    expect((await (await eventsGet(getRequest("http://127.0.0.1:3100/api/events"), {})).json()).data.events).toHaveLength(0);
    expect((await eventByIdGet(getRequest(`http://127.0.0.1:3100/api/events/${draftId}`), { params: Promise.resolve({ id: draftId }) })).status).toBe(404);
    expect((await eventByIdGet(getRequest(`http://127.0.0.1:3100/api/events/${clubOnlyId}`), { params: Promise.resolve({ id: clubOnlyId }) })).status).toBe(404);

    // Student B sees none and cannot register for club-only or selected events
    const studentBToken = await loginAs(studentB.email);
    setMockSessionCookie(studentBToken);
    expect((await (await eventsGet(getRequest("http://127.0.0.1:3100/api/events"), {})).json()).data.events).toHaveLength(0);
    expect(
      (
        await registerEventPost(
          jsonPostRequest(`http://127.0.0.1:3100/api/events/${selectedId}/register`, {}),
          { params: Promise.resolve({ id: selectedId }) }
        )
      ).status
    ).toBe(403);

    // Student A sees only selected-participants event
    const studentAToken = await loginAs(studentA.email);
    setMockSessionCookie(studentAToken);
    const aEvents = (await (await eventsGet(getRequest("http://127.0.0.1:3100/api/events"), {})).json()).data.events;
    expect(aEvents.map((e: { id: string }) => e.id)).toEqual([selectedId]);

    // Club member sees club-only event
    const memberToken = await loginAs(clubMember.email);
    setMockSessionCookie(memberToken);
    const mEvents = (await (await eventsGet(getRequest("http://127.0.0.1:3100/api/events"), {})).json()).data.events;
    expect(mEvents.map((e: { id: string }) => e.id)).toEqual([clubOnlyId]);

    // Suspending Student A immediately revokes active session
    setMockSessionCookie(adminToken);
    const suspendRes = await userStatusPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/users/${studentA.id}/status`, {
        status: "SUSPENDED",
        reason: "Policy violation test",
      }),
      { params: Promise.resolve({ id: studentA.id }) }
    );
    expect(suspendRes.status).toBe(200);

    setMockSessionCookie(studentAToken);
    expect((await meGet(getRequest("http://127.0.0.1:3100/api/auth/me"), {})).status).toBe(401);
  });

  it("hides /api/test/invitations when ENABLE_TEST_ENDPOINTS is disabled", async () => {
    const { admin } = await seedActors();
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    const prev = process.env.ENABLE_TEST_ENDPOINTS;
    process.env.ENABLE_TEST_ENDPOINTS = "false";
    try {
      const res = await testInvitesGet(
        getRequest("http://127.0.0.1:3100/api/test/invitations"),
        {}
      );
      expect(res.status).toBe(404);
    } finally {
      process.env.ENABLE_TEST_ENDPOINTS = prev;
    }
  });

  it("blocks malformed JSON with 400, blocks X-Forwarded-For rate-limit spoofing, and protects last admin and pre-assigned invite identity", async () => {
    const { prisma, admin } = await seedActors();

    // 1. Malformed JSON returns 400 (never 500)
    const malformedReq = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
        "x-requested-with": "fetch",
      },
      body: "{bad json",
    });
    const malformedRes = await loginPost(malformedReq, {});
    expect(malformedRes.status).toBe(400);

    // 2. X-Forwarded-For rotation cannot bypass account rate limiting when TRUST_PROXY is false
    for (let i = 0; i < 5; i++) {
      const req = new Request("http://127.0.0.1:3100/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://127.0.0.1:3100",
          host: "127.0.0.1:3100",
          "x-requested-with": "fetch",
          "x-forwarded-for": `203.0.113.${i + 1}`,
        },
        body: JSON.stringify({
          email: admin.email,
          password: "WrongPassword123!",
        }),
      });
      const r = await loginPost(req, {});
      expect(r.status).toBe(401);
    }
    const rateLimitedRes = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: admin.email,
        password: "Password2026!",
      }),
      {}
    );
    expect(rateLimitedRes.status).toBe(429);

    // Clear rate limit for admin login to continue remaining checks
    await prisma.rateLimitEntry.deleteMany({});
    const adminToken = await loginAs(admin.email);
    setMockSessionCookie(adminToken);

    // 3. Last active ADMIN cannot have ADMIN removed
    const secondAdmin = await prisma.user.create({
      data: {
        email: "second.admin@college.edu",
        name: "Second Admin",
        passwordHash: await hashPassword("Password2026!"),
        status: "ACTIVE",
      },
    });
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    await prisma.userRole.create({
      data: { userId: secondAdmin.id, roleId: adminRole.id },
    });
    // Demote secondAdmin works while first admin remains
    expect(
      (
        await userRolesPatch(
          jsonPatchRequest(
            `http://127.0.0.1:3100/api/admin/users/${secondAdmin.id}/roles`,
            { roleKeys: ["STUDENT"] }
          ),
          { params: Promise.resolve({ id: secondAdmin.id }) }
        )
      ).status
    ).toBe(200);

    // Self-demotion of last active admin is rejected
    expect(
      (
        await userRolesPatch(
          jsonPatchRequest(`http://127.0.0.1:3100/api/admin/users/${admin.id}/roles`, {
            roleKeys: ["STUDENT"],
          }),
          { params: Promise.resolve({ id: admin.id }) }
        )
      ).status
    ).toBe(400);

    // 4. Invitee cannot overwrite admin-assigned studentIdentifier or department
    await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "bound.student@college.edu",
        studentIdentifier: "MCA2026-BOUND",
        department: "MCA",
        roleKey: "STUDENT",
      }),
      {}
    );
    const boundToken = listDevInvitationDeliveries("bound.student@college.edu")[0]!.rawToken;
    clearMockSessionCookie();
    const acceptBound = await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: boundToken,
        name: "Bound Student",
        password: "Password2026!",
        studentIdentifier: "SPOOFED-ID",
        department: "SPOOFED-DEPT",
      }),
      {}
    );
    expect(acceptBound.status).toBe(201);
    const createdBound = await prisma.user.findUniqueOrThrow({
      where: { email: "bound.student@college.edu" },
    });
    expect(createdBound.studentIdentifier).toBe("MCA2026-BOUND");
    expect(createdBound.department).toBe("MCA");
  });
});

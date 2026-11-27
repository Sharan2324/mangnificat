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
import { GET as healthGet } from "@/app/api/health/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import {
  GET as adminInvitesGet,
  POST as adminInvitesPost,
} from "@/app/api/admin/invitations/route";
import { GET as inviteValidateGet } from "@/app/api/auth/invitations/validate/route";
import { POST as inviteAcceptPost } from "@/app/api/auth/invitations/accept/route";
import {
  GET as eventsGet,
  POST as eventsPost,
} from "@/app/api/events/route";
import { POST as registerEventPost } from "@/app/api/events/[id]/register/route";
import {
  GET as publicLettersGet,
  POST as lettersPost,
} from "@/app/api/letters/route";
import { PATCH as moderateLetterPatch } from "@/app/api/admin/letters/[id]/moderate/route";
import { GET as auditLogsGet } from "@/app/api/admin/audit-logs/route";
import { POST as mediaPost } from "@/app/api/media/route";
import { GET as mediaGet } from "@/app/api/media/[id]/route";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

async function createSeededAdmin() {
  const prisma = await startIsolatedTestDatabase();
  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { key: "ADMIN" },
  });
  const passwordHash = await hashPassword("AdminSecret2026!");
  const admin = await prisma.user.create({
    data: {
      email: "admin@college.edu",
      name: "Festival Admin",
      passwordHash,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.userRole.create({
    data: { userId: admin.id, roleId: adminRole.id },
  });
  return admin;
}

describe("Phase 1 Foundation Integration Suite", () => {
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

  it("verifies database health via /api/health", async () => {
    const res = await healthGet(getRequest("http://127.0.0.1:3100/api/health"), {});
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.data.database.connected).toBe(true);
  });

  it("runs full admin invitation -> student acceptance -> login -> logout -> session invalidation flow", async () => {
    const prisma = await startIsolatedTestDatabase();
    await createSeededAdmin();

    // 1. Admin logs in
    const loginRes = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "admin@college.edu",
        password: "AdminSecret2026!",
      }),
      {}
    );
    expect(loginRes.status).toBe(200);
    const adminCookie = extractSessionTokenFromResponse(loginRes);
    expect(adminCookie).toBeTruthy();

    setMockSessionCookie(adminCookie);

    // 2. Admin creates student invitation
    const inviteRes = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "student.one@college.edu",
        inviteeName: "Student One",
        studentIdentifier: "MCA2026-001",
        department: "MCA",
        yearOfStudy: 1,
        roleKey: "STUDENT",
      }),
      {}
    );
    const inviteJson = await inviteRes.json();
    expect(inviteRes.status).toBe(201);
    expect(inviteJson.data.invitation.email).toBe("student.one@college.edu");
    // Raw token must never leak in API response
    expect(JSON.stringify(inviteJson)).not.toContain("rawToken");

    const listInvitesRes = await adminInvitesGet(
      getRequest("http://127.0.0.1:3100/api/admin/invitations"),
      {}
    );
    expect(listInvitesRes.status).toBe(200);
    const listInvitesJson = await listInvitesRes.json();
    expect(listInvitesJson.data.invitations).toHaveLength(1);

    // Retrieve token from dev/test mailbox
    const deliveries = listDevInvitationDeliveries("student.one@college.edu");
    expect(deliveries).toHaveLength(1);
    const rawToken = deliveries[0]!.rawToken;

    // Raw token is not stored in DB
    const dbInvite = await prisma.invitation.findUniqueOrThrow({
      where: { id: inviteJson.data.invitation.id },
    });
    expect(dbInvite.tokenHash).not.toBe(rawToken);

    // 3. Validate and accept invitation as unauthenticated student
    clearMockSessionCookie();
    const validateRes = await inviteValidateGet(
      getRequest(
        `http://127.0.0.1:3100/api/auth/invitations/validate?token=${encodeURIComponent(rawToken)}`
      ),
      {}
    );
    expect(validateRes.status).toBe(200);

    const acceptRes = await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: rawToken,
        name: "Student One",
        password: "StudentPass2026!",
      }),
      {}
    );
    expect(acceptRes.status).toBe(201);
    const acceptJson = await acceptRes.json();
    expect(acceptJson.data.user.roleKey).toBe("STUDENT");

    // 4. Student signs in
    const studentLoginRes = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "student.one@college.edu",
        password: "StudentPass2026!",
      }),
      {}
    );
    expect(studentLoginRes.status).toBe(200);
    const studentCookie = extractSessionTokenFromResponse(studentLoginRes);
    setMockSessionCookie(studentCookie);

    const meRes = await meGet(getRequest("http://127.0.0.1:3100/api/auth/me"), {});
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.data.user.roles).toEqual(["STUDENT"]);

    // 5. Logout revokes session
    const logoutRes = await logoutPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/logout", {}),
      {}
    );
    expect(logoutRes.status).toBe(200);

    // Reusing old cookie fails with 401
    const meAfterLogout = await meGet(
      getRequest("http://127.0.0.1:3100/api/auth/me"),
      {}
    );
    expect(meAfterLogout.status).toBe(401);

    // 6. Verify audit logs recorded key actions without exposing secrets
    setMockSessionCookie(adminCookie);
    const auditRes = await auditLogsGet(
      getRequest("http://127.0.0.1:3100/api/admin/audit-logs"),
      {}
    );
    expect(auditRes.status).toBe(200);
    const auditJson = await auditRes.json();
    const actions = auditJson.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("invitation.created");
    expect(actions).toContain("invitation.accepted");
    expect(actions).toContain("auth.login_success");
    expect(actions).toContain("auth.logout");
    expect(JSON.stringify(auditJson)).not.toContain(rawToken);
    expect(JSON.stringify(auditJson)).not.toContain("AdminSecret2026!");
  });

  it("prevents duplicate event registration and enforces login rate limiting", async () => {
    await createSeededAdmin();

    // Create student directly via admin invitation
    const adminLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "admin@college.edu",
        password: "AdminSecret2026!",
      }),
      {}
    );
    setMockSessionCookie(extractSessionTokenFromResponse(adminLogin));

    // Create published public event
    const eventRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "starlight-carol",
        title: "Starlight Carol Evening",
        description: "Campus choir and acoustic carols under the winter lights.",
        startsAt: "2026-12-03T18:00:00Z",
        endsAt: "2026-12-03T20:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        capacity: 100,
      }),
      {}
    );
    expect(eventRes.status).toBe(201);
    const eventId = (await eventRes.json()).data.event.id as string;

    // Invite & activate student
    await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "carol.student@college.edu",
        roleKey: "STUDENT",
      }),
      {}
    );
    const token = listDevInvitationDeliveries("carol.student@college.edu")[0]!.rawToken;
    clearMockSessionCookie();
    await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token,
        name: "Carol Student",
        password: "StudentPass2026!",
      }),
      {}
    );

    const stuLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "carol.student@college.edu",
        password: "StudentPass2026!",
      }),
      {}
    );
    setMockSessionCookie(extractSessionTokenFromResponse(stuLogin));

    const visibleEvents = await eventsGet(
      getRequest("http://127.0.0.1:3100/api/events"),
      {}
    );
    expect((await visibleEvents.json()).data.events).toHaveLength(1);

    const firstReg = await registerEventPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/events/${eventId}/register`, {}),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(firstReg.status).toBe(201);

    const dupReg = await registerEventPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/events/${eventId}/register`, {}),
      { params: Promise.resolve({ id: eventId }) }
    );
    expect(dupReg.status).toBe(409);

    // Rate limit test on failed logins (AUTH_RATE_LIMIT_MAX_ATTEMPTS = 5 in vitest.setup.ts)
    clearMockSessionCookie();
    for (let i = 0; i < 5; i++) {
      const failRes = await loginPost(
        jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
          email: "carol.student@college.edu",
          password: "WrongPassword123!",
        }),
        {}
      );
      expect(failRes.status).toBe(401);
    }

    const blockedRes = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "carol.student@college.edu",
        password: "StudentPass2026!",
      }),
      {}
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("Retry-After")).toBeTruthy();
  });

  it("serializes Unsent Letters anonymously after moderation and uploads safe media", async () => {
    await createSeededAdmin();
    const adminLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "admin@college.edu",
        password: "AdminSecret2026!",
      }),
      {}
    );
    const adminCookie = extractSessionTokenFromResponse(adminLogin);
    setMockSessionCookie(adminCookie);

    await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "author@college.edu",
        inviteeName: "Secret Author",
        studentIdentifier: "MCA2026-999",
        roleKey: "STUDENT",
      }),
      {}
    );
    const token = listDevInvitationDeliveries("author@college.edu")[0]!.rawToken;
    clearMockSessionCookie();

    const accepted = await inviteAcceptPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token,
        name: "Secret Author",
        password: "AuthorPass2026!",
      }),
      {}
    );
    const authorId = (await accepted.json()).data.user.id as string;

    const stuLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "author@college.edu",
        password: "AuthorPass2026!",
      }),
      {}
    );
    setMockSessionCookie(extractSessionTokenFromResponse(stuLogin));

    const letterRes = await lettersPost(
      jsonPostRequest("http://127.0.0.1:3100/api/letters", {
        recipientLabel: "To the December Midnight Study Group",
        title: "Warm Coffee",
        body: "You carried me through algorithms and made winter feel bright.",
        moodTag: "grateful",
      }),
      {}
    );
    expect(letterRes.status).toBe(201);
    const letterId = (await letterRes.json()).data.letter.id as string;

    // Pending letter must NOT appear publicly
    clearMockSessionCookie();
    const beforeModRes = await publicLettersGet(
      getRequest("http://127.0.0.1:3100/api/letters"),
      {}
    );
    expect((await beforeModRes.json()).data.letters).toHaveLength(0);

    // Admin moderates -> APPROVED
    setMockSessionCookie(adminCookie);
    const modRes = await moderateLetterPatch(
      jsonPatchRequest(
        `http://127.0.0.1:3100/api/admin/letters/${letterId}/moderate`,
        { status: "APPROVED", moderationNotes: "Heartwarming and safe" }
      ),
      { params: Promise.resolve({ id: letterId }) }
    );
    expect(modRes.status).toBe(200);

    // Public view returns letter WITHOUT any author identity
    clearMockSessionCookie();
    const publicRes = await publicLettersGet(
      getRequest("http://127.0.0.1:3100/api/letters"),
      {}
    );
    const publicJson = await publicRes.json();
    expect(publicJson.data.letters).toHaveLength(1);
    const serialized = JSON.stringify(publicJson.data.letters[0]);
    expect(serialized).not.toContain(authorId);
    expect(serialized).not.toContain("Secret Author");
    expect(serialized).not.toContain("author@college.edu");
    expect(serialized).not.toContain("authorId");
    expect(serialized).not.toContain("moderationNotes");

    // Admin uploads safe PNG asset and retrieves it
    setMockSessionCookie(adminCookie);
    const form = new FormData();
    form.set("file", new File([PNG_BYTES], "tree.png", { type: "image/png" }));
    form.set("isPublic", "false");
    const uploadReq = new Request("http://127.0.0.1:3100/api/media", {
      method: "POST",
      headers: {
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
        "x-requested-with": "fetch",
      },
      body: form,
    });
    const uploadRes = await mediaPost(uploadReq, {});
    expect(uploadRes.status).toBe(201);
    const assetId = (await uploadRes.json()).data.asset.id as string;

    // Guest cannot fetch private media
    clearMockSessionCookie();
    const guestMedia = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${assetId}`),
      { params: Promise.resolve({ id: assetId }) }
    );
    expect(guestMedia.status).toBe(403);

    // Owner/admin can fetch private media with nosniff header
    setMockSessionCookie(adminCookie);
    const adminMedia = await mediaGet(
      getRequest(`http://127.0.0.1:3100/api/media/${assetId}`),
      { params: Promise.resolve({ id: assetId }) }
    );
    expect(adminMedia.status).toBe(200);
    expect(adminMedia.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(adminMedia.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; sandbox"
    );
  });

  it("serializes concurrent event registrations under capacity lock without overselling", async () => {
    const prisma = await startIsolatedTestDatabase();
    await createSeededAdmin();
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("StudentPass2026!");

    const [s1, s2] = await Promise.all([
      prisma.user.create({
        data: { email: "race1@college.edu", name: "Race 1", passwordHash: pw, status: "ACTIVE" },
      }),
      prisma.user.create({
        data: { email: "race2@college.edu", name: "Race 2", passwordHash: pw, status: "ACTIVE" },
      }),
    ]);
    await prisma.userRole.createMany({
      data: [
        { userId: s1.id, roleId: studentRole.id },
        { userId: s2.id, roleId: studentRole.id },
      ],
    });

    const adminLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "admin@college.edu",
        password: "AdminSecret2026!",
      }),
      {}
    );
    setMockSessionCookie(extractSessionTokenFromResponse(adminLogin));

    const eventRes = await eventsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/events", {
        slug: "single-seat-event",
        title: "Single Seat Event",
        description: "Strictly 1 seat to verify transactional capacity locking.",
        startsAt: "2026-12-08T10:00:00Z",
        endsAt: "2026-12-08T12:00:00Z",
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        capacity: 1,
      }),
      {}
    );
    const eventId = (await eventRes.json()).data.event.id as string;

    const { registerForEvent } = await import("@/server/services/event.service");
    const { DEFAULT_ROLE_PERMISSIONS } = await import("@/lib/permissions/catalog");

    const ctx1 = {
      id: s1.id,
      email: s1.email,
      name: s1.name,
      status: "ACTIVE" as const,
      roles: ["STUDENT" as const],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.STUDENT),
      clubMemberships: [],
      eventAssignments: [],
    };
    const ctx2 = {
      ...ctx1,
      id: s2.id,
      email: s2.email,
      name: s2.name,
    };

    const [reg1, reg2] = await Promise.all([
      registerForEvent({ actor: ctx1, payload: { eventId } }),
      registerForEvent({ actor: ctx2, payload: { eventId } }),
    ]);

    const statuses = [reg1.status, reg2.status].sort();
    expect(statuses).toEqual(["CONFIRMED", "WAITLISTED"]);
  });
});

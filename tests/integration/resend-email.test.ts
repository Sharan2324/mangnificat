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
  getRequest,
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
import { getPrisma } from "@/lib/db/prisma";
import { getEnv, resetEnvCacheForTesting } from "@/lib/env";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as acceptInvitePost } from "@/app/api/auth/invitations/accept/route";
import { POST as adminInvitesPost } from "@/app/api/admin/invitations/route";
import { POST as adminInviteResendPost } from "@/app/api/admin/invitations/[id]/resend/route";
import {
  GET as eventEmailPreviewGet,
  POST as eventEmailSendPost,
} from "@/app/api/admin/events/[id]/email-update/route";
import { GET as emailHistoryGet } from "@/app/api/admin/email-history/route";
import { POST as emailTestPost } from "@/app/api/admin/email-test/route";

const sentMockCalls: Array<{
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}> = [];

let mockSendHandler: (payload: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}) => Promise<{ data: { id: string } | null; error: { message: string } | null }> =
  async () => ({
    data: { id: `re_msg_${sentMockCalls.length}` },
    error: null,
  });

vi.mock("resend", () => {
  return {
    Resend: class MockResend {
      emails = {
        send: async (payload: {
          from: string;
          to: string;
          subject: string;
          html: string;
          text: string;
        }) => {
          sentMockCalls.push(payload);
          return mockSendHandler(payload);
        },
      };
    },
  };
});

async function createAndSignInUser(options: {
  email: string;
  name: string;
  roleKey: "ADMIN" | "CLUB_MEMBER" | "STUDENT";
}) {
  const prisma = getPrisma();
  const role = await prisma.role.findUniqueOrThrow({
    where: { key: options.roleKey },
  });
  const user = await prisma.user.create({
    data: {
      email: options.email,
      name: options.name,
      passwordHash: await hashPassword("ResendTestPass2026!"),
      status: "ACTIVE",
      userRoles: { create: { roleId: role.id } },
    },
  });

  const loginRes = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email: options.email,
      password: "ResendTestPass2026!",
    }),
    {}
  );
  expect(loginRes.status).toBe(200);
  const setCookie = loginRes.headers.get("set-cookie") ?? "";
  const match = setCookie.match(/magnificate_session=([^;]+)/);
  setMockSessionCookie(match?.[1]);
  return user;
}

describe("Resend Transactional Email Integration", () => {
  const prevApiKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.EMAIL_FROM;

  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetIsolatedTestDatabase();
    clearMockSessionCookie();
    sentMockCalls.length = 0;
    mockSendHandler = async () => ({
      data: { id: `re_msg_${sentMockCalls.length}` },
      error: null,
    });
    process.env.RESEND_API_KEY = "re_test_mock_key_12345";
    process.env.EMAIL_FROM = "Magnificate <no-reply@magnificate.test>";
    process.env.ENABLE_TEST_ENDPOINTS = "true";
    resetEnvCacheForTesting();
  });

  afterAll(async () => {
    clearMockSessionCookie();
    if (prevApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevApiKey;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
    resetEnvCacheForTesting();
    await stopIsolatedTestDatabase();
  });

  it("sends invitation emails via Resend, preserves invite on missing/failing config, rotates tokens on retry, and blocks accepted resend", async () => {
    await createAndSignInUser({
      email: "admin.invite@college.edu",
      name: "Invite Admin",
      roleKey: "ADMIN",
    });

    // 1. Successful invitation email
    const okRes = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "club.new@college.edu",
        inviteeName: "New Member",
        roleKey: "CLUB_MEMBER",
      }),
      {}
    );
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody.data.emailDelivery.status).toBe("ACCEPTED_BY_PROVIDER");
    expect(okBody.data.emailDelivery.providerMessageId).toBe("re_msg_1");
    expect(JSON.stringify(okBody)).not.toContain("re_test_mock_key_12345");
    expect(JSON.stringify(okBody)).not.toContain("rawToken");

    expect(sentMockCalls).toHaveLength(1);
    expect(sentMockCalls[0]!.to).toBe("club.new@college.edu");
    expect(sentMockCalls[0]!.html).toContain("/invite?token=");
    expect(sentMockCalls[0]!.html).toContain("New Member");

    // Duplicate resend without forceRotate must reject 409
    const dupResend = await adminInviteResendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/invitations/${okBody.data.invitation.id}/resend`,
        {}
      ),
      { params: Promise.resolve({ id: okBody.data.invitation.id }) }
    );
    expect(dupResend.status).toBe(409);

    // 2. Missing config preserves invitation as FAILED and allows safe retry
    delete process.env.RESEND_API_KEY;
    resetEnvCacheForTesting();
    const missingCfgRes = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "retry.member@college.edu",
        inviteeName: "Retry Member",
        roleKey: "CLUB_MEMBER",
      }),
      {}
    );
    expect(missingCfgRes.status).toBe(201);
    const missingBody = await missingCfgRes.json();
    expect(missingBody.data.emailDelivery.status).toBe("FAILED");
    expect(missingBody.data.emailDelivery.errorMessage).toContain("RESEND_API_KEY");

    const oldToken = listDevInvitationDeliveries("retry.member@college.edu")[0]!
      .rawToken;

    // 3. Simulated Resend API failure also preserves invitation as FAILED
    process.env.RESEND_API_KEY = "re_test_mock_key_12345";
    resetEnvCacheForTesting();
    mockSendHandler = async () => ({
      data: null,
      error: { message: "Resend temporary 429 rate limit" },
    });

    const apiFailRetry = await adminInviteResendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/invitations/${missingBody.data.invitation.id}/resend`,
        {}
      ),
      { params: Promise.resolve({ id: missingBody.data.invitation.id }) }
    );
    expect(apiFailRetry.status).toBe(200);
    const apiFailBody = await apiFailRetry.json();
    expect(apiFailBody.data.emailDelivery.status).toBe("FAILED");

    // 4. Successful retry rotates token (old token is invalidated, new token works once)
    mockSendHandler = async () => ({
      data: { id: "re_retry_ok" },
      error: null,
    });
    const okRetry = await adminInviteResendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/invitations/${missingBody.data.invitation.id}/resend`,
        {}
      ),
      { params: Promise.resolve({ id: missingBody.data.invitation.id }) }
    );
    expect(okRetry.status).toBe(200);
    const okRetryBody = await okRetry.json();
    expect(okRetryBody.data.emailDelivery.status).toBe("ACCEPTED_BY_PROVIDER");

    const newToken = listDevInvitationDeliveries("retry.member@college.edu")[0]!
      .rawToken;
    expect(newToken).not.toBe(oldToken);

    // Old token must fail
    const oldAccept = await acceptInvitePost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: oldToken,
        name: "Retry Member",
        password: "StrongPassword2026!",
      }),
      {}
    );
    expect(oldAccept.status).toBe(404);

    // New token succeeds once
    const validAccept = await acceptInvitePost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/invitations/accept", {
        token: newToken,
        name: "Retry Member",
        password: "StrongPassword2026!",
      }),
      {}
    );
    expect(validAccept.status).toBe(201);

    // Accepted invitation cannot be resent
    const acceptedResend = await adminInviteResendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/invitations/${missingBody.data.invitation.id}/resend`,
        { forceRotate: true }
      ),
      { params: Promise.resolve({ id: missingBody.data.invitation.id }) }
    );
    expect(acceptedResend.status).toBe(409);
  });

  it("enforces auth/RBAC, active organizing-club scoping, partial batch retry, and double-submit protection on event update emails", async () => {
    const prisma = getPrisma();
    const club = await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificate Organizing Club",
        isActive: true,
        isOrganizingClub: true,
      },
    });

    const adminUser = await createAndSignInUser({
      email: "admin.events@college.edu",
      name: "Events Admin",
      roleKey: "ADMIN",
    });

    const ev = await prisma.event.create({
      data: {
        slug: "christmas-choir-2026",
        title: "Christmas Choir 2026",
        description: "Annual choir performance.",
        venue: "Main Auditorium",
        startsAt: new Date("2026-12-05T18:00:00+05:30"),
        endsAt: new Date("2026-12-05T20:00:00+05:30"),
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        ownerId: adminUser.id,
        clubId: club.id,
      },
    });

    // Recipients: 2 active org members, 1 inactive membership, 1 suspended user, 1 unrelated student
    const memberRole = await prisma.role.findUniqueOrThrow({
      where: { key: "CLUB_MEMBER" },
    });
    const studentRole = await prisma.role.findUniqueOrThrow({
      where: { key: "STUDENT" },
    });

    const m1 = await prisma.user.create({
      data: {
        email: "active.one@college.edu",
        name: "Active One",
        status: "ACTIVE",
        userRoles: { create: { roleId: memberRole.id } },
      },
    });
    const m2 = await prisma.user.create({
      data: {
        email: "active.two@college.edu",
        name: "Active Two",
        status: "ACTIVE",
        userRoles: { create: { roleId: memberRole.id } },
      },
    });
    const inactiveMemUser = await prisma.user.create({
      data: {
        email: "inactive.mem@college.edu",
        name: "Inactive Mem",
        status: "ACTIVE",
        userRoles: { create: { roleId: memberRole.id } },
      },
    });
    const suspendedUser = await prisma.user.create({
      data: {
        email: "suspended.mem@college.edu",
        name: "Suspended Mem",
        status: "SUSPENDED",
        userRoles: { create: { roleId: memberRole.id } },
      },
    });
    await prisma.user.create({
      data: {
        email: "unrelated.student@college.edu",
        name: "Unrelated Student",
        status: "ACTIVE",
        userRoles: { create: { roleId: studentRole.id } },
      },
    });

    await prisma.clubMembership.createMany({
      data: [
        { clubId: club.id, userId: m1.id, memberType: "ORGANIZING_TEAM", isActive: true },
        { clubId: club.id, userId: m2.id, memberType: "VOLUNTEER", isActive: true },
        {
          clubId: club.id,
          userId: inactiveMemUser.id,
          memberType: "VOLUNTEER",
          isActive: false,
        },
        {
          clubId: club.id,
          userId: suspendedUser.id,
          memberType: "VOLUNTEER",
          isActive: true,
        },
      ],
    });

    // 1. Unauthenticated -> 401
    clearMockSessionCookie();
    const unauthRes = await eventEmailPreviewGet(
      getRequest(`http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(unauthRes.status).toBe(401);

    // 2. Unauthorized student -> 403
    await createAndSignInUser({
      email: "stu.denied@college.edu",
      name: "Denied Student",
      roleKey: "STUDENT",
    });
    const forbiddenRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Unauthorized update",
          message: "Should be blocked by RBAC.",
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(forbiddenRes.status).toBe(403);

    // Re-authenticate as Admin
    clearMockSessionCookie();
    const adminLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "admin.events@college.edu",
        password: "ResendTestPass2026!",
      }),
      {}
    );
    const adminCookie =
      adminLogin.headers
        .get("set-cookie")
        ?.match(/magnificate_session=([^;]+)/)?.[1] ?? "";
    setMockSessionCookie(adminCookie);

    // Preview shows exactly 2 eligible recipients
    const previewRes = await eventEmailPreviewGet(
      getRequest(`http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.data.recipientCount).toBe(2);

    // Invalid empty/short message -> 400
    const badPayloadRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        { subject: "Hi", message: "short" }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(badPayloadRes.status).toBe(400);

    // Partial failure: active.one succeeds, active.two fails
    mockSendHandler = async (payload) => {
      if (payload.to === "active.two@college.edu") {
        return { data: null, error: { message: "Simulated provider failure" } };
      }
      return { data: { id: `re_ok_${sentMockCalls.length}` }, error: null };
    };

    const idempKey = "batch-idemp-key-0001";
    const partialRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Choir Stage Call Time",
          message: "Please assemble backstage at 5:15 PM IST for mic checks.",
          idempotencyKey: idempKey,
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(partialRes.status).toBe(200);
    const partialBody = await partialRes.json();
    expect(partialBody.data.totalRecipients).toBe(2);
    expect(partialBody.data.acceptedCount).toBe(1);
    expect(partialBody.data.failedCount).toBe(1);
    expect(
      sentMockCalls.map((c) => c.to).sort()
    ).toEqual(["active.one@college.edu", "active.two@college.edu"]);

    // Double submission with same idempotencyKey -> 409
    const doubleRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Choir Stage Call Time",
          message: "Please assemble backstage at 5:15 PM IST for mic checks.",
          idempotencyKey: idempKey,
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(doubleRes.status).toBe(409);

    // Retry using batchKey skips active.one@college.edu and only sends to active.two@college.edu
    sentMockCalls.length = 0;
    mockSendHandler = async () => ({
      data: { id: "re_retry_two" },
      error: null,
    });

    const retryRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Choir Stage Call Time",
          message: "Please assemble backstage at 5:15 PM IST for mic checks.",
          batchKey: partialBody.data.batchKey,
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(retryRes.status).toBe(200);
    const retryBody = await retryRes.json();
    expect(retryBody.data.acceptedCount).toBe(1);
    expect(retryBody.data.failedCount).toBe(0);
    expect(retryBody.data.skippedCount).toBe(1);
    expect(sentMockCalls.map((c) => c.to)).toEqual(["active.two@college.edu"]);

    // History endpoint returns logs
    const historyRes = await emailHistoryGet(
      getRequest(
        `http://127.0.0.1:3100/api/admin/email-history?eventId=${ev.id}`
      ),
      {}
    );
    expect(historyRes.status).toBe(200);
    const historyBody = await historyRes.json();
    expect(historyBody.data.logs.length).toBe(2);
  });

  it("enforces shared daily quota across invitations and event updates, records exhaustion for later retry, and supports single-recipient admin test email", async () => {
    delete process.env.EMAIL_DAILY_QUOTA;
    resetEnvCacheForTesting();
    expect(getEnv().EMAIL_DAILY_QUOTA).toBe(80);

    process.env.EMAIL_DAILY_QUOTA = "2";
    resetEnvCacheForTesting();

    const prisma = getPrisma();
    const club = await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificate Organizing Club",
        isActive: true,
        isOrganizingClub: true,
      },
    });

    const adminUser = await createAndSignInUser({
      email: "admin.quota@college.edu",
      name: "Quota Admin",
      roleKey: "ADMIN",
    });

    const ev = await prisma.event.create({
      data: {
        slug: "quota-test-event",
        title: "Quota Test Event",
        description: "Testing daily quota.",
        venue: "Chapel Hall",
        startsAt: new Date("2026-12-06T10:00:00+05:30"),
        endsAt: new Date("2026-12-06T12:00:00+05:30"),
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        ownerId: adminUser.id,
        clubId: club.id,
      },
    });

    const memberRole = await prisma.role.findUniqueOrThrow({
      where: { key: "CLUB_MEMBER" },
    });
    const m1 = await prisma.user.create({
      data: {
        email: "quota.one@college.edu",
        name: "Quota One",
        passwordHash: await hashPassword("MemberPass2026!"),
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: memberRole.id } },
        clubMemberships: {
          create: { clubId: club.id, memberType: "ORGANIZING_TEAM", isActive: true },
        },
      },
    });
    const m2 = await prisma.user.create({
      data: {
        email: "quota.two@college.edu",
        name: "Quota Two",
        passwordHash: await hashPassword("MemberPass2026!"),
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: memberRole.id } },
        clubMemberships: {
          create: { clubId: club.id, memberType: "VOLUNTEER", isActive: true },
        },
      },
    });
    expect(m1.id).not.toBe(m2.id);

    // 1. Invitation consumes 1 of 2 daily slots
    const inv1Res = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "quota.invitee@college.edu",
        inviteeName: "Quota Invitee",
        roleKey: "STUDENT",
      }),
      {}
    );
    expect(inv1Res.status).toBe(201);
    expect(sentMockCalls).toHaveLength(1);

    // 2. Preview shows 1/2 remaining for 2 recipients
    const previewRes = await eventEmailPreviewGet(
      getRequest(`http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.data.recipientCount).toBe(2);
    expect(previewBody.data.quota.dailyLimit).toBe(2);
    expect(previewBody.data.quota.usedToday).toBe(1);
    expect(previewBody.data.quota.remainingToday).toBe(1);

    // 3. Event update sends 1st recipient and marks 2nd as quota-exhausted FAILED
    const batchRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Quota Check Update",
          message: "Verifying shared daily quota behavior for event updates.",
          idempotencyKey: "quota-batch-key-1",
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(batchRes.status).toBe(200);
    const batchBody = await batchRes.json();
    expect(batchBody.data.acceptedCount).toBe(1);
    expect(batchBody.data.failedCount).toBe(1);
    expect(batchBody.data.quotaExhaustedCount).toBe(1);
    expect(batchBody.data.quota.remainingToday).toBe(0);
    expect(sentMockCalls).toHaveLength(2);

    // 4. Subsequent invitation is blocked cleanly by shared quota without calling Resend
    const inv2Res = await adminInvitesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
        email: "quota.blocked@college.edu",
        inviteeName: "Quota Blocked",
        roleKey: "STUDENT",
      }),
      {}
    );
    expect(inv2Res.status).toBe(201);
    const inv2Body = await inv2Res.json();
    expect(inv2Body.data.emailDelivery.status).toBe("FAILED");
    expect(inv2Body.data.emailDelivery.errorMessage).toContain("Daily email quota exhausted");
    expect(sentMockCalls).toHaveLength(2);

    // 5. Simulate next day / increased quota and retry remaining recipient
    process.env.EMAIL_DAILY_QUOTA = "10";
    resetEnvCacheForTesting();

    const retryBatchRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Quota Check Update",
          message: "Verifying shared daily quota behavior for event updates.",
          batchKey: batchBody.data.batchKey,
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(retryBatchRes.status).toBe(200);
    const retryBatchBody = await retryBatchRes.json();
    expect(retryBatchBody.data.acceptedCount).toBe(1);
    expect(retryBatchBody.data.skippedCount).toBe(1);
    expect(retryBatchBody.data.failedCount).toBe(0);
    expect(sentMockCalls).toHaveLength(3);

    // 6. Single-recipient admin test email (unauthenticated -> 401, admin -> 200 single send)
    clearMockSessionCookie();
    const unauthTestRes = await emailTestPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/email-test", {
        recipientEmail: "admin.only@college.edu",
        templateType: "INVITATION",
      }),
      {}
    );
    expect(unauthTestRes.status).toBe(401);

    await createAndSignInUser({
      email: "admin.tester@college.edu",
      name: "Admin Tester",
      roleKey: "ADMIN",
    });
    sentMockCalls.length = 0;

    const testInviteEmailRes = await emailTestPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/email-test", {
        recipientEmail: "admin.only@college.edu",
        templateType: "INVITATION",
      }),
      {}
    );
    expect(testInviteEmailRes.status).toBe(200);
    const testInviteBody = await testInviteEmailRes.json();
    expect(testInviteBody.data.recipientEmail).toBe("admin.only@college.edu");
    expect(testInviteBody.data.senderAddress).toBe("no-reply@magnificate.test");
    expect(testInviteBody.data.senderDomain).toBe("magnificate.test");
    expect(sentMockCalls).toHaveLength(1);
    expect(sentMockCalls[0]!.to).toBe("admin.only@college.edu");
    expect(sentMockCalls[0]!.html).toContain("/invite?token=test-preview-token-not-valid");

    // 7. New batchKey cannot bypass exhausted quota (returns 429, sends 0 emails)
    process.env.EMAIL_DAILY_QUOTA = "1";
    resetEnvCacheForTesting();
    sentMockCalls.length = 0;

    const bypassRes = await eventEmailSendPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`,
        {
          subject: "Bypass Attempt",
          message: "Attempting to bypass exhausted quota with a new batch.",
          idempotencyKey: "quota-bypass-attempt-key",
        }
      ),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(bypassRes.status).toBe(429);
    expect(sentMockCalls).toHaveLength(0);

    // 8. Abandoned PENDING reservation older than 5 minutes does not permanently consume quota
    await prisma.emailDeliveryLog.deleteMany({});
    await prisma.emailDeliveryLog.create({
      data: {
        emailType: "EVENT_UPDATE",
        recipientEmail: "stale.pending@college.edu",
        subject: "Stale Pending",
        status: "PENDING",
        attemptCount: 1,
        attemptedAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    });
    const afterStalePreview = await eventEmailPreviewGet(
      getRequest(`http://127.0.0.1:3100/api/admin/events/${ev.id}/email-update`),
      { params: Promise.resolve({ id: ev.id }) }
    );
    expect(afterStalePreview.status).toBe(200);
    const afterStaleBody = await afterStalePreview.json();
    expect(afterStaleBody.data.quota.usedToday).toBe(0);
    expect(afterStaleBody.data.quota.remainingToday).toBe(1);

    // 9. Concurrent requests cannot reserve more than EMAIL_DAILY_QUOTA (2)
    process.env.EMAIL_DAILY_QUOTA = "2";
    resetEnvCacheForTesting();
    sentMockCalls.length = 0;
    const concurrentResults = await Promise.all(
      [1, 2, 3, 4].map((idx) =>
        adminInvitesPost(
          jsonPostRequest("http://127.0.0.1:3100/api/admin/invitations", {
            email: `concurrent.${idx}@college.edu`,
            inviteeName: `Concurrent ${idx}`,
            roleKey: "STUDENT",
          }),
          {}
        )
      )
    );
    const concurrentBodies = await Promise.all(
      concurrentResults.map((r) => r.json())
    );
    const acceptedConcurrent = concurrentBodies.filter(
      (b) => b.data.emailDelivery.status === "ACCEPTED_BY_PROVIDER"
    );
    const blockedConcurrent = concurrentBodies.filter(
      (b) => b.data.emailDelivery.status === "FAILED"
    );
    expect(acceptedConcurrent).toHaveLength(2);
    expect(blockedConcurrent).toHaveLength(2);
    expect(sentMockCalls).toHaveLength(2);

    delete process.env.EMAIL_DAILY_QUOTA;
    resetEnvCacheForTesting();
  });
});

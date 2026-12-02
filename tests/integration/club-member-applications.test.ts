import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearMockSessionCookie, extractSessionTokenFromResponse, getRequest, jsonPatchRequest, jsonPostRequest, setMockSessionCookie } from "../setup/route-test-helpers";
import { resetIsolatedTestDatabase, startIsolatedTestDatabase, stopIsolatedTestDatabase } from "../setup/test-db";
import { POST as signupPost } from "@/app/api/auth/club-member-applications/route";
import {
  GET as applicationsGet,
  PATCH as applicationsPatch,
} from "@/app/api/admin/club-member-applications/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { getPrisma } from "@/lib/db/prisma";

async function seedAdmin() {
  const prisma = getPrisma();
  const role = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const admin = await prisma.user.create({
    data: { email: "application-admin@college.edu", name: "Application Admin", passwordHash: null },
  });
  await prisma.userRole.create({ data: { userId: admin.id, roleId: role.id } });
  await prisma.club.create({
    data: {
      slug: "cms-organizing-team",
      name: "Christ Music Society",
      isActive: true,
      isOrganizingClub: true,
    },
  });
}

async function createAdminSession() {
  const prisma = getPrisma();
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "application-admin@college.edu" } });
  const { createSessionForUser } = await import("@/lib/auth/session");
  const session = await createSessionForUser(admin.id);
  return session.rawToken;
}

describe("club member signup and approval workflow", () => {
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

  it("keeps applicants locked out until an admin approves and provisions their membership", async () => {
    const prisma = getPrisma();
    await seedAdmin();

    const signup = await signupPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/club-member-applications", {
        name: "CMS Member",
        email: "new.member@college.edu",
        password: "ChristmasMember2026",
      }),
      {}
    );
    expect(signup.status).toBe(202);
    expect(await prisma.user.findUnique({ where: { email: "new.member@college.edu" } })).toBeNull();

    const application = await prisma.clubMemberApplication.findUniqueOrThrow({
      where: { email: "new.member@college.edu" },
    });
    expect(application.status).toBe("PENDING");
    expect(application.passwordHash).toMatch(/^scrypt\$/);

    const pendingLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "new.member@college.edu",
        password: "ChristmasMember2026",
      }),
      {}
    );
    expect(pendingLogin.status).toBe(401);

    setMockSessionCookie(await createAdminSession());
    const pendingList = await applicationsGet(getRequest("http://127.0.0.1:3100/api/admin/club-member-applications"), {});
    expect((await pendingList.json()).data.applications).toHaveLength(1);

    const review = await applicationsPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/club-member-applications", {
        applicationId: application.id,
        decision: "APPROVE",
      }),
      {}
    );
    expect(review.status).toBe(200);
    expect((await review.json()).data.status).toBe("APPROVED");

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "new.member@college.edu" },
      include: { userRoles: { include: { role: true } }, clubMemberships: true },
    });
    expect(user.userRoles.map((item) => item.role.key)).toContain("CLUB_MEMBER");
    expect(user.clubMemberships).toHaveLength(1);
    expect((await prisma.clubMemberApplication.findUniqueOrThrow({ where: { id: application.id } })).passwordHash).toBeNull();

    clearMockSessionCookie();
    const memberLogin = await loginPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
        email: "new.member@college.edu",
        password: "ChristmasMember2026",
      }),
      {}
    );
    expect(memberLogin.status).toBe(200);
    expect(extractSessionTokenFromResponse(memberLogin)).toBeTruthy();
  });

  it("rejects an application without creating an account and clears its password hash", async () => {
    const prisma = getPrisma();
    await seedAdmin();
    await signupPost(
      jsonPostRequest("http://127.0.0.1:3100/api/auth/club-member-applications", {
        name: "Declined Applicant",
        email: "declined@college.edu",
        password: "ChristmasMember2026",
      }),
      {}
    );
    const application = await prisma.clubMemberApplication.findUniqueOrThrow({ where: { email: "declined@college.edu" } });
    setMockSessionCookie(await createAdminSession());
    const review = await applicationsPatch(
      jsonPatchRequest("http://127.0.0.1:3100/api/admin/club-member-applications", {
        applicationId: application.id,
        decision: "REJECT",
      }),
      {}
    );
    expect(review.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { email: application.email } })).toBeNull();
    const rejected = await prisma.clubMemberApplication.findUniqueOrThrow({ where: { id: application.id } });
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.passwordHash).toBeNull();
    expect(rejected.reviewedById).toBeTruthy();
  });
});

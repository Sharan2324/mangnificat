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
  jsonPostRequest,
  setMockSessionCookie,
} from "../setup/route-test-helpers";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { hashPassword, hashSecretToken } from "@/lib/auth/crypto";
import { disconnectPrisma, getPrisma } from "@/lib/db/prisma";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";

describe("Login API HTTP 500 & Full Authentication Lifecycle Regression", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetIsolatedTestDatabase();
    clearMockSessionCookie();
  });

  afterAll(async () => {
    clearMockSessionCookie();
    await stopIsolatedTestDatabase();
  });

  it("returns 500 INTERNAL_ERROR without leaking env secrets when required env configuration is missing", async () => {
    const prevSecret = process.env.SESSION_SECRET;
    delete process.env.SESSION_SECRET;

    try {
      const res = await loginPost(
        jsonPostRequest("http://localhost:3000/api/auth/login", {
          email: "admin@college.edu",
          password: "AdminPassword2026!",
        }),
        {}
      );
      const raw = await res.text();
      const body = JSON.parse(raw);

      expect(res.status).toBe(500);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("INTERNAL_ERROR");
      expect(body.error.message).toBe("An unexpected internal error occurred");
      expect(raw).not.toContain("SESSION_SECRET");
      expect(raw).not.toContain("DATABASE_URL");
    } finally {
      if (prevSecret !== undefined) {
        process.env.SESSION_SECRET = prevSecret;
      }
    }
  });

  it("returns 500 INTERNAL_ERROR without leaking DATABASE_URL when PostgreSQL is unreachable", async () => {
    const prevDbUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL =
      "postgresql://postgres:supersecret_db_pass@127.0.0.1:59999/postgres?sslmode=disable";

    try {
      const res = await loginPost(
        jsonPostRequest("http://localhost:3000/api/auth/login", {
          email: "admin@college.edu",
          password: "AdminPassword2026!",
        }),
        {}
      );
      const raw = await res.text();
      const body = JSON.parse(raw);

      expect(res.status).toBe(500);
      expect(body.ok).toBe(false);
      expect(body.error.code).toBe("INTERNAL_ERROR");
      expect(body.error.message).toBe("An unexpected internal error occurred");
      expect(raw).not.toContain("supersecret_db_pass");
      expect(raw).not.toContain("59999");
    } finally {
      await disconnectPrisma();
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });

  it("verifies successful login, session DB persistence, /api/auth/me, wrong password, nonexistent email, and inactive accounts", async () => {
    const prisma = getPrisma();
    const studentRole = await prisma.role.findUniqueOrThrow({
      where: { key: "STUDENT" },
    });
    const passwordHash = await hashPassword("LoginTestPass2026!");

    const activeUser = await prisma.user.create({
      data: {
        email: "active.login@college.edu",
        name: "Active Student",
        passwordHash,
        status: "ACTIVE",
        userRoles: { create: { roleId: studentRole.id } },
      },
    });

    await prisma.user.create({
      data: {
        email: "pending.login@college.edu",
        name: "Pending Student",
        passwordHash,
        status: "PENDING_SETUP",
        userRoles: { create: { roleId: studentRole.id } },
      },
    });

    await prisma.user.create({
      data: {
        email: "suspended.login@college.edu",
        name: "Suspended Student",
        passwordHash,
        status: "SUSPENDED",
        userRoles: { create: { roleId: studentRole.id } },
      },
    });

    // 1. Incorrect password -> 401
    const wrongPassRes = await loginPost(
      jsonPostRequest("http://localhost:3000/api/auth/login", {
        email: "active.login@college.edu",
        password: "WrongPassword999!",
      }),
      {}
    );
    expect(wrongPassRes.status).toBe(401);
    const wrongPassBody = await wrongPassRes.json();
    expect(wrongPassBody.error.code).toBe("UNAUTHORIZED");

    // 2. Nonexistent account -> 401
    const unknownRes = await loginPost(
      jsonPostRequest("http://localhost:3000/api/auth/login", {
        email: "missing.user@college.edu",
        password: "LoginTestPass2026!",
      }),
      {}
    );
    expect(unknownRes.status).toBe(401);
    const unknownBody = await unknownRes.json();
    expect(unknownBody.error.code).toBe("UNAUTHORIZED");

    // 3. Inactive accounts (PENDING_SETUP and SUSPENDED) -> 403
    for (const inactiveEmail of [
      "pending.login@college.edu",
      "suspended.login@college.edu",
    ]) {
      const inactiveRes = await loginPost(
        jsonPostRequest("http://localhost:3000/api/auth/login", {
          email: inactiveEmail,
          password: "LoginTestPass2026!",
        }),
        {}
      );
      expect(inactiveRes.status).toBe(403);
      const inactiveBody = await inactiveRes.json();
      expect(inactiveBody.error.code).toBe("FORBIDDEN");
    }

    // 4. Successful login -> 200, Set-Cookie, DB Session persistence, /api/auth/me
    const successRes = await loginPost(
      jsonPostRequest("http://localhost:3000/api/auth/login", {
        email: "ACTIVE.LOGIN@college.edu",
        password: "LoginTestPass2026!",
      }),
      {}
    );
    expect(successRes.status).toBe(200);
    const successBody = await successRes.json();
    expect(successBody.ok).toBe(true);
    expect(successBody.data.user).toEqual({
      id: activeUser.id,
      email: "active.login@college.edu",
      name: "Active Student",
      roles: ["STUDENT"],
    });

    const setCookieHeader = successRes.headers.get("set-cookie") ?? "";
    expect(setCookieHeader.toLowerCase()).toContain("httponly");
    expect(setCookieHeader.toLowerCase()).toContain("samesite=lax");

    const sessionToken = extractSessionTokenFromResponse(successRes);
    expect(sessionToken).toBeTruthy();

    const tokenHash = hashSecretToken(sessionToken!, "session");
    const persistedSession = await prisma.session.findUnique({
      where: { tokenHash },
    });
    expect(persistedSession).not.toBeNull();
    expect(persistedSession?.userId).toBe(activeUser.id);
    expect(persistedSession?.revokedAt).toBeNull();
    expect(persistedSession?.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const refreshedUser = await prisma.user.findUniqueOrThrow({
      where: { id: activeUser.id },
      select: { lastLoginAt: true },
    });
    expect(refreshedUser.lastLoginAt).not.toBeNull();

    setMockSessionCookie(sessionToken!);
    const meRes = await meGet(getRequest("http://localhost:3000/api/auth/me"), {});
    expect(meRes.status).toBe(200);
    const meBody = await meRes.json();
    expect(meBody.data.user.id).toBe(activeUser.id);
    expect(meBody.data.user.roles).toEqual(["STUDENT"]);
  });
});

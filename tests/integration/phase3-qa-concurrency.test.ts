import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { Pool } from "pg";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import {
  buildMinimalIsolatedChildEnv,
  createIsolatedTestServerTarget,
  normalizeLoopbackDatabaseUrl,
  runIsolatedPrismaMigrateDeploy,
  withVerifiedIsolatedPgClient,
} from "../setup/db-isolation-guard";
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
import { POST as adminClubsPost } from "@/app/api/admin/clubs/route";
import { PATCH as adminClubPatch } from "@/app/api/admin/clubs/[id]/route";
import { GET as clubDashboardGet } from "@/app/api/club/dashboard/route";
import { PATCH as clubTaskPatch } from "@/app/api/club/tasks/[id]/route";
import { PATCH as clubEventPatch } from "@/app/api/club/events/[id]/route";
import { POST as clubCheckInPost } from "@/app/api/club/check-in/route";
import { PATCH as clubRegPatch } from "@/app/api/club/registrations/[id]/route";
import { POST as clubPartPost } from "@/app/api/club/participation/route";
import { POST as clubPartSyncPost } from "@/app/api/club/participation/sync/route";
import { POST as santaCreatePost } from "@/app/api/admin/secret-santa/route";

function runAsyncNode(args: string[], env: Record<string, string | undefined>): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      stdio: "pipe",
      shell: false,
      env: buildMinimalIsolatedChildEnv(process.env, env),
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function loginAs(email: string): Promise<string> {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password: "QaConcurrency2026!",
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Phase 3 QA — Single Organizing Club & Concurrency / Transaction Integrity", () => {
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

  it("enforces single active organizing club guarantees across empty, concurrent, replacement & deactivation cases", async () => {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const pw = await hashPassword("QaConcurrency2026!");

    const admin = await prisma.user.create({
      data: { email: "qa.conc.admin@college.edu", name: "QA Admin", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

    const member = await prisma.user.create({
      data: { email: "qa.conc.mem@college.edu", name: "QA Member", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: member.id, roleId: clubRole.id } });

    // Case 4: No organizing club designated -> member blocked, Secret Santa creation cleanly rejects (400)
    const adminTok = await loginAs(admin.email);
    setMockSessionCookie(adminTok);
    const noClubSanta = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        year: 2026,
        title: "Missing Org Club Santa",
      }),
      {}
    );
    expect(noClubSanta.status).toBe(400);

    // Case 6 & 7: Attempt to create isOrganizingClub=false blocked (400); concurrent creations serialize cleanly
    const badCreate = await adminClubsPost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
        slug: "stray-club",
        name: "Stray Club",
        isOrganizingClub: false,
      }),
      {}
    );
    expect(badCreate.status).toBe(400);

    const [c1Res, c2Res] = await Promise.all([
      adminClubsPost(
        jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
          slug: "org-concurrent-a",
          name: "Organizing Club A",
        }),
        {}
      ),
      adminClubsPost(
        jsonPostRequest("http://127.0.0.1:3100/api/admin/clubs", {
          slug: "org-concurrent-b",
          name: "Organizing Club B",
        }),
        {}
      ),
    ]);
    expect(c1Res.status).toBe(201);
    expect(c2Res.status).toBe(201);

    const activeOrgClubs = await prisma.club.findMany({
      where: { isOrganizingClub: true },
    });
    expect(activeOrgClubs).toHaveLength(1);
    const currentOrg = activeOrgClubs[0]!;
    expect(currentOrg.isActive).toBe(true);

    // Sole active organizing club CANNOT be deactivated or unset via PATCH (400)
    const deactivateRes = await adminClubPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/clubs/${currentOrg.id}`, {
        isActive: false,
      }),
      { params: Promise.resolve({ id: currentOrg.id }) }
    );
    expect(deactivateRes.status).toBe(400);

    const unsetRes = await adminClubPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/clubs/${currentOrg.id}`, {
        isOrganizingClub: false,
      }),
      { params: Promise.resolve({ id: currentOrg.id }) }
    );
    expect(unsetRes.status).toBe(400);

    // Case 8: Admin replacement swaps organizing club cleanly & immediately switches member access
    await prisma.clubMembership.create({
      data: { clubId: currentOrg.id, userId: member.id, memberType: "ORGANIZING_TEAM", isActive: true },
    });
    const memTok = await loginAs(member.email);
    setMockSessionCookie(memTok);
    expect(
      (await clubDashboardGet(getRequest("http://127.0.0.1:3100/api/club/dashboard"), {})).status
    ).toBe(200);

    const otherClub = await prisma.club.findFirstOrThrow({
      where: { id: { not: currentOrg.id } },
    });
    setMockSessionCookie(adminTok);
    const replaceRes = await adminClubPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/clubs/${otherClub.id}`, {
        isOrganizingClub: true,
      }),
      { params: Promise.resolve({ id: otherClub.id }) }
    );
    expect(replaceRes.status).toBe(200);

    setMockSessionCookie(memTok);
    expect(
      (await clubDashboardGet(getRequest("http://127.0.0.1:3100/api/club/dashboard"), {})).status
    ).toBe(403);
  });

  it("guarantees idempotent repeated seed execution on fresh PostgreSQL database", async () => {
    const baseRoot = path.resolve(process.cwd(), ".prisma-dev", "qa-fresh-seed");
    fs.mkdirSync(baseRoot, { recursive: true });
    process.env.LOCALAPPDATA = path.join(baseRoot, "local");
    process.env.APPDATA = path.join(baseRoot, "roaming");

    const { startPrismaDevServer } = await import("@prisma/dev");
    const serverName = `magnificate-fresh-seed-${process.pid}-${Date.now()}`;
    const server = await startPrismaDevServer({
      name: serverName,
      persistenceMode: "stateless",
    });
    let serverOpen = true;
    const dbUrl = normalizeLoopbackDatabaseUrl(
      server.database.connectionString,
      "server.database.connectionString"
    );
    const shadowUrl = normalizeLoopbackDatabaseUrl(
      server.shadowDatabase.connectionString,
      "server.shadowDatabase.connectionString"
    );
    const freshSeedTarget = createIsolatedTestServerTarget({
      serverName,
      connectionString: dbUrl,
      shadowConnectionString: shadowUrl,
      isPrismaDevEmbedded: true,
    });
    const pool = new Pool({ connectionString: dbUrl, max: 1 });

    try {
      await runIsolatedPrismaMigrateDeploy({
        databaseUrl: dbUrl,
        shadowDatabaseUrl: shadowUrl,
        activeTarget: freshSeedTarget,
        isServerActive: () => serverOpen,
        stdio: "pipe",
      });

      const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
      for (let i = 0; i < 2; i++) {
        await withVerifiedIsolatedPgClient(
          { pool, targetUrl: dbUrl, activeTarget: freshSeedTarget },
          async () => undefined
        );
        const seedExit = await runAsyncNode([tsxCli, "prisma/seed.ts"], {
          DATABASE_URL: dbUrl,
          NODE_ENV: "test",
          SEED_ADMIN_EMAIL: "",
          SEED_ADMIN_PASSWORD: "",
        });
        expect(seedExit).toBe(0);
      }

      const clubs = await pool.query(
        `SELECT "slug", "isOrganizingClub", "isActive" FROM "Club" WHERE "isOrganizingClub" = true`
      );
      expect(clubs.rows).toHaveLength(1);
      expect(clubs.rows[0].slug).toBe("magnificate-organizing-club");
      expect(clubs.rows[0].isActive).toBe(true);
    } finally {
      serverOpen = false;
      await pool.end();
      await server.close();
    }
  }, 60_000);

  it("handles simultaneous check-ins, cancel vs check-in races, capacity locks, duplicate participation & failed tx rollbacks", async () => {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("QaConcurrency2026!");

    const [admin, organizer, stu1, stu2, stu3] = await Promise.all([
      prisma.user.create({ data: { email: "c.adm@college.edu", name: "Admin", passwordHash: pw, status: "ACTIVE" } }),
      prisma.user.create({ data: { email: "c.org@college.edu", name: "Organizer", passwordHash: pw, status: "ACTIVE" } }),
      prisma.user.create({ data: { email: "c.stu1@college.edu", name: "Student 1", passwordHash: pw, status: "ACTIVE" } }),
      prisma.user.create({ data: { email: "c.stu2@college.edu", name: "Student 2", passwordHash: pw, status: "ACTIVE" } }),
      prisma.user.create({ data: { email: "c.stu3@college.edu", name: "Student 3", passwordHash: pw, status: "ACTIVE" } }),
    ]);
    await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });
    await prisma.userRole.create({ data: { userId: organizer.id, roleId: clubRole.id } });
    for (const s of [stu1, stu2, stu3]) {
      await prisma.userRole.create({ data: { userId: s.id, roleId: studentRole.id } });
    }

    const orgClub = await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificate Organizing Club",
        isOrganizingClub: true,
        isActive: true,
      },
    });
    const mem = await prisma.clubMembership.create({
      data: { clubId: orgClub.id, userId: organizer.id, memberType: "ORGANIZING_TEAM", isActive: true },
    });
    const task = await prisma.memberResponsibility.create({
      data: { clubMembershipId: mem.id, code: "GATE_A", label: "Gate A Check-in" },
    });
    const event = await prisma.event.create({
      data: {
        slug: "capacity-one-gala",
        title: "Capacity One Gala",
        description: "Strict single-seat event for race testing.",
        startsAt: new Date("2026-12-08T10:00:00Z"),
        endsAt: new Date("2026-12-08T12:00:00Z"),
        capacity: 1,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        ownerId: admin.id,
        clubId: orgClub.id,
      },
    });
    await prisma.eventAssignment.create({
      data: {
        eventId: event.id,
        userId: organizer.id,
        clubMembershipId: mem.id,
        responsibility: "Desk Lead",
        canManageEvent: true,
        canManageRegistrations: true,
        canTrackParticipation: true,
        assignedById: admin.id,
      },
    });

    const [reg1, reg2, reg3, pendingReg] = await Promise.all([
      prisma.eventRegistration.create({
        data: { eventId: event.id, userId: stu1.id, status: "CONFIRMED", checkInCode: "RACE1" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: event.id, userId: stu2.id, status: "WAITLISTED", checkInCode: "RACE2" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: event.id, userId: stu3.id, status: "WAITLISTED", checkInCode: "RACE3" },
      }),
      prisma.eventRegistration.create({
        data: { eventId: event.id, userId: organizer.id, status: "PENDING", checkInCode: "RACEPEND" },
      }),
    ]);

    const tok = await loginAs(organizer.email);
    setMockSessionCookie(tok);
    const base = "http://127.0.0.1:3100";

    // 1. Unapproved PENDING registration CANNOT check in (400)
    const pendCheckIn = await clubCheckInPost(
      jsonPostRequest(`${base}/api/club/check-in`, {
        eventId: event.id,
        registrationId: pendingReg.id,
        checkedIn: true,
      }),
      {}
    );
    expect(pendCheckIn.status).toBe(400);

    // 2. Simultaneous / repeated check-ins preserve original timestamp safely
    const [ciA, ciB] = await Promise.all([
      clubCheckInPost(
        jsonPostRequest(`${base}/api/club/check-in`, {
          eventId: event.id,
          checkInCode: "RACE1",
          checkedIn: true,
        }),
        {}
      ),
      clubCheckInPost(
        jsonPostRequest(`${base}/api/club/check-in`, {
          eventId: event.id,
          checkInCode: "RACE1",
          checkedIn: true,
        }),
        {}
      ),
    ]);
    expect(ciA.status).toBe(200);
    expect(ciB.status).toBe(200);
    const reg1Db = await prisma.eventRegistration.findUniqueOrThrow({ where: { id: reg1.id } });
    expect(reg1Db.checkedInAt).not.toBeNull();

    // 3. Check-in undo cleanly clears timestamp, then simultaneous cancel vs check-in NEVER creates CANCELLED + checkedIn
    const undoRes = await clubCheckInPost(
      jsonPostRequest(`${base}/api/club/check-in`, {
        eventId: event.id,
        registrationId: reg1.id,
        checkedIn: false,
      }),
      {}
    );
    expect(undoRes.status).toBe(200);

    await Promise.all([
      clubCheckInPost(
        jsonPostRequest(`${base}/api/club/check-in`, {
          eventId: event.id,
          registrationId: reg1.id,
          checkedIn: true,
        }),
        {}
      ),
      clubRegPatch(
        jsonPatchRequest(`${base}/api/club/registrations/${reg1.id}`, {
          status: "CANCELLED",
        }),
        { params: Promise.resolve({ id: reg1.id }) }
      ),
    ]);
    const finalReg1 = await prisma.eventRegistration.findUniqueOrThrow({ where: { id: reg1.id } });
    expect(finalReg1.status).toBe("CANCELLED");
    expect(finalReg1.checkedInAt).toBeNull();

    // 4. Capacity 1 under concurrent confirmation (stu2 & stu3 both WAITLISTED -> strictly [200, 400])
    const [conf2, conf3] = await Promise.all([
      clubRegPatch(
        jsonPatchRequest(`${base}/api/club/registrations/${reg2.id}`, { status: "CONFIRMED" }),
        { params: Promise.resolve({ id: reg2.id }) }
      ),
      clubRegPatch(
        jsonPatchRequest(`${base}/api/club/registrations/${reg3.id}`, { status: "CONFIRMED" }),
        { params: Promise.resolve({ id: reg3.id }) }
      ),
    ]);
    expect([conf2.status, conf3.status].sort()).toEqual([200, 400]);
    const confirmedTotal = await prisma.eventRegistration.count({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    expect(confirmedTotal).toBe(1);

    // Check-in confirmed winner for participation sync test
    const confirmedWinner = await prisma.eventRegistration.findFirstOrThrow({
      where: { eventId: event.id, status: "CONFIRMED" },
    });
    expect(
      (
        await clubCheckInPost(
          jsonPostRequest(`${base}/api/club/check-in`, {
            eventId: event.id,
            registrationId: confirmedWinner.id,
            checkedIn: true,
          }),
          {}
        )
      ).status
    ).toBe(200);

    // 5. Concurrent duplicate participation creation (POST /api/club/participation) -> [201, 409]
    const [part1, part2] = await Promise.all([
      clubPartPost(
        jsonPostRequest(`${base}/api/club/participation`, {
          eventId: event.id,
          userId: stu1.id,
          activityType: "backstage_prep",
          status: "ATTENDED",
          points: 20,
        }),
        {}
      ),
      clubPartPost(
        jsonPostRequest(`${base}/api/club/participation`, {
          eventId: event.id,
          userId: stu1.id,
          activityType: "backstage_prep",
          status: "ATTENDED",
          points: 20,
        }),
        {}
      ),
    ]);
    expect([part1.status, part2.status].sort()).toEqual([201, 409]);

    // 6. Concurrent participation sync -> creates exactly 1 row for confirmed checked-in user
    const [sync1, sync2] = await Promise.all([
      clubPartSyncPost(
        jsonPostRequest(`${base}/api/club/participation/sync`, { eventId: event.id, points: 15 }),
        {}
      ),
      clubPartSyncPost(
        jsonPostRequest(`${base}/api/club/participation/sync`, { eventId: event.id, points: 15 }),
        {}
      ),
    ]);
    expect(sync1.status).toBe(200);
    expect(sync2.status).toBe(200);
    expect(
      await prisma.participationRecord.count({
        where: { eventId: event.id, userId: confirmedWinner.userId },
      })
    ).toBe(1);

    // 7. Concurrent task & event updates + failed tx leaves zero partial mutation
    const [t1, t2] = await Promise.all([
      clubTaskPatch(
        jsonPatchRequest(`${base}/api/club/tasks/${task.id}`, { status: "IN_PROGRESS" }),
        { params: Promise.resolve({ id: task.id }) }
      ),
      clubTaskPatch(
        jsonPatchRequest(`${base}/api/club/tasks/${task.id}`, { status: "COMPLETED" }),
        { params: Promise.resolve({ id: task.id }) }
      ),
    ]);
    expect([t1.status, t2.status]).toEqual([200, 200]);

    const privateAsset = await prisma.mediaAsset.create({
      data: {
        storageProvider: "LOCAL",
        storageKey: "2026/11/fail-tx-private.png",
        originalFilename: "fail.png",
        mimeType: "image/png",
        sizeBytes: 10,
        sha256: "f",
        uploadedById: organizer.id,
        isPublic: false,
      },
    });
    const logsBeforeFail = await prisma.auditLog.count({
      where: { action: "club.event_updated", targetId: event.id },
    });
    const failedEventPatch = await clubEventPatch(
      jsonPatchRequest(`${base}/api/club/events/${event.id}`, {
        venue: "SHOULD_NOT_PERSIST",
        bannerMediaId: privateAsset.id, // PUBLIC event rejects private banner inside tx
      }),
      { params: Promise.resolve({ id: event.id }) }
    );
    expect(failedEventPatch.status).toBe(400);
    const eventAfterFail = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(eventAfterFail.venue).not.toBe("SHOULD_NOT_PERSIST");
    expect(
      await prisma.auditLog.count({
        where: { action: "club.event_updated", targetId: event.id },
      })
    ).toBe(logsBeforeFail);
    void clubEventPatch;
  });
});

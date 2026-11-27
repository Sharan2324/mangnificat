import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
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
import { ForbiddenError } from "@/lib/errors/app-error";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  GET as santaListGet,
  POST as santaCreatePost,
} from "@/app/api/admin/secret-santa/route";
import {
  GET as santaDetailGet,
  PATCH as santaPatch,
} from "@/app/api/admin/secret-santa/[id]/route";
import { POST as santaParticipantPost } from "@/app/api/admin/secret-santa/[id]/participants/route";
import { POST as santaMatchPost } from "@/app/api/admin/secret-santa/[id]/match/route";
import { GET as santaPairsGet } from "@/app/api/admin/secret-santa/[id]/pairs/route";
import {
  getMySecretSantaAssignment,
  getSecretSantaAssignmentForParticipant,
} from "@/server/services/secret-santa.service";

function spawnSqlFile(dbUrl: string, sql: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = `
      const { Pool } = require("pg");
      const fs = require("node:fs");
      (async () => {
        const pool = new Pool({ connectionString: process.env.TARGET_DB_URL });
        try {
          const sql = fs.readFileSync(process.env.TARGET_SQL_FILE, "utf8");
          await pool.query(sql);
        } finally {
          await pool.end();
        }
      })().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
    `;
    const tmpFile = path.resolve(
      process.cwd(),
      ".prisma-dev",
      `mig-test-${Date.now()}.sql`
    );
    fs.mkdirSync(path.dirname(tmpFile), { recursive: true });
    fs.writeFileSync(tmpFile, sql, "utf8");

    const child = spawn(process.execPath, ["-e", script], {
      stdio: "inherit",
      shell: false,
      env: {
        ...process.env,
        TARGET_DB_URL: dbUrl,
        TARGET_SQL_FILE: tmpFile,
      },
    });
    child.on("error", (err) => {
      fs.rmSync(tmpFile, { force: true });
      reject(err);
    });
    child.on("exit", (code) => {
      fs.rmSync(tmpFile, { force: true });
      if (code === 0) resolve();
      else reject(new Error(`SQL runner exited with code ${code}`));
    });
  });
}

async function loginAs(email: string, password = "ClubSanta2026!") {
  clearMockSessionCookie();
  const res = await loginPost(
    jsonPostRequest("http://127.0.0.1:3100/api/auth/login", {
      email,
      password,
    }),
    {}
  );
  const token = extractSessionTokenFromResponse(res);
  if (!token) throw new Error(`Login failed for ${email}`);
  return token;
}

describe("Club-Specific Secret Santa Architecture, Authorization, Privacy & Migration", () => {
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

  it("enforces exclusive organizing-club ownership, (clubId, year) uniqueness, active club eligibility & rematch lock", async () => {
    const prisma = await startIsolatedTestDatabase();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("ClubSanta2026!");

    const admin = await prisma.user.create({
      data: { email: "admin.ss@college.edu", name: "Admin SS", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: admin.id, roleId: adminRole.id } });

    const [organizingClub, secondaryClub] = await Promise.all([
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
          slug: "legacy-hobby-club",
          name: "Legacy Hobby Club",
          isOrganizingClub: false,
          isActive: true,
        },
      }),
    ]);

    const alice = await prisma.user.create({
      data: { email: "alice.ss@college.edu", name: "Alice", passwordHash: pw, status: "ACTIVE" },
    });
    const bob = await prisma.user.create({
      data: { email: "bob.ss@college.edu", name: "Bob", passwordHash: pw, status: "ACTIVE" },
    });
    const carol = await prisma.user.create({
      data: { email: "carol.ss@college.edu", name: "Carol", passwordHash: pw, status: "ACTIVE" },
    });

    for (const u of [alice, bob, carol]) {
      await prisma.userRole.create({ data: { userId: u.id, roleId: studentRole.id } });
    }

    // Alice & Bob belong to Organizing Club; Carol belongs ONLY to non-organizing Legacy Hobby Club
    await prisma.clubMembership.createMany({
      data: [
        { clubId: organizingClub.id, userId: alice.id, memberType: "VOLUNTEER" },
        { clubId: organizingClub.id, userId: bob.id, memberType: "VOLUNTEER" },
        { clubId: secondaryClub.id, userId: carol.id, memberType: "VOLUNTEER" },
      ],
    });

    const adminToken = await loginAs("admin.ss@college.edu");
    setMockSessionCookie(adminToken);

    // Non-organizing club cannot own a Secret Santa campaign (400)
    const rejectSecondary = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        clubId: secondaryClub.id,
        year: 2026,
        title: "Forbidden Hobby Club Santa",
      }),
      {}
    );
    expect(rejectSecondary.status).toBe(400);

    // Active Organizing Club campaign succeeds (even if clubId omitted, auto-resolves)
    const resOrg = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        year: 2026,
        title: "Organizing Club Secret Santa 2026",
      }),
      {}
    );
    expect(resOrg.status).toBe(201);
    const campaignAId = (await resOrg.json()).data.campaign.id as string;

    // Duplicate (clubId, year) within the Organizing Club fails with 409 Conflict
    const dupA = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        clubId: organizingClub.id,
        year: 2026,
        title: "Duplicate Organizing Club 2026",
      }),
      {}
    );
    expect(dupA.status).toBe(409);

    // Non-organizing club member Carol CANNOT join Organizing Club's Secret Santa
    const crossEnroll = await santaParticipantPost(
      jsonPostRequest(
        `http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/participants`,
        { userId: carol.id }
      ),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(crossEnroll.status).toBe(403);

    // Eligible organizing-club members enroll
    for (const u of [alice, bob]) {
      const ok = await santaParticipantPost(
        jsonPostRequest(
          `http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/participants`,
          { userId: u.id, wishlist: `${u.name} wishlist` }
        ),
        { params: Promise.resolve({ id: campaignAId }) }
      );
      expect(ok.status).toBe(201);
    }

    // Concurrent matching executes transactionally with FOR UPDATE lock -> strictly [200, 409]
    const [match1, match2] = await Promise.all([
      santaMatchPost(
        jsonPostRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/match`, {}),
        { params: Promise.resolve({ id: campaignAId }) }
      ),
      santaMatchPost(
        jsonPostRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/match`, {}),
        { params: Promise.resolve({ id: campaignAId }) }
      ),
    ]);
    expect([match1.status, match2.status].sort()).toEqual([200, 409]);

    const listRes = await santaListGet(
      getRequest("http://127.0.0.1:3100/api/admin/secret-santa"),
      {}
    );
    const listJson = await listRes.json();
    expect(listJson.data.campaigns).toHaveLength(1);
    expect(listJson.data.campaigns[0].clubId).toBe(organizingClub.id);
  });

  it("blocks non-organizing coordinators & enforces strict participant pairing IDOR isolation", async () => {
    const prisma = await startIsolatedTestDatabase();
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const manageSantaPerm = await prisma.permission.findUniqueOrThrow({
      where: { key: PERMISSIONS.SECRET_SANTA_MANAGE },
    });
    const pw = await hashPassword("ClubSanta2026!");

    const [orgClub, legacyClub] = await Promise.all([
      prisma.club.create({
        data: {
          slug: "organizing-club",
          name: "Organizing Club",
          isOrganizingClub: true,
          isActive: true,
        },
      }),
      prisma.club.create({
        data: {
          slug: "legacy-club",
          name: "Legacy Non-Organizing Club",
          isOrganizingClub: false,
          isActive: true,
        },
      }),
    ]);

    // Delegated coordinator for Organizing Club ONLY (explicitly granted secret_santa.manage)
    const coordOrg = await prisma.user.create({
      data: { email: "coord.org@college.edu", name: "Coord Org", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: coordOrg.id, roleId: clubRole.id } });
    await prisma.userPermission.create({
      data: { userId: coordOrg.id, permissionId: manageSantaPerm.id, granted: true },
    });
    await prisma.clubMembership.create({
      data: { clubId: orgClub.id, userId: coordOrg.id, memberType: "REPRESENTATIVE" },
    });

    // User holding membership ONLY in legacy non-organizing club with override still blocked
    const coordLegacy = await prisma.user.create({
      data: { email: "coord.leg@college.edu", name: "Coord Legacy", passwordHash: pw, status: "ACTIVE" },
    });
    await prisma.userRole.create({ data: { userId: coordLegacy.id, roleId: clubRole.id } });
    await prisma.userPermission.create({
      data: { userId: coordLegacy.id, permissionId: manageSantaPerm.id, granted: true },
    });
    await prisma.clubMembership.create({
      data: { clubId: legacyClub.id, userId: coordLegacy.id, memberType: "REPRESENTATIVE" },
    });

    // Organizing Club members Alice & Bob
    const alice = await prisma.user.create({
      data: { email: "alice.priv@college.edu", name: "Alice Priv", passwordHash: pw, status: "ACTIVE" },
    });
    const bob = await prisma.user.create({
      data: { email: "bob.priv@college.edu", name: "Bob Priv", passwordHash: pw, status: "ACTIVE" },
    });
    for (const s of [alice, bob]) {
      await prisma.userRole.create({ data: { userId: s.id, roleId: studentRole.id } });
      await prisma.clubMembership.create({
        data: { clubId: orgClub.id, userId: s.id, memberType: "VOLUNTEER" },
      });
    }

    // 1. Coord Org creates & matches Organizing Club's campaign (coordOrg + alice + bob)
    const tokenOrg = await loginAs("coord.org@college.edu");
    setMockSessionCookie(tokenOrg);

    const createRes = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        clubId: orgClub.id,
        year: 2026,
        title: "Organizing Exchange 2026",
      }),
      {}
    );
    expect(createRes.status).toBe(201);
    const campaignAId = (await createRes.json()).data.campaign.id as string;

    const enrolledIds: Record<string, string> = {};
    for (const u of [coordOrg, alice, bob]) {
      const pRes = await santaParticipantPost(
        jsonPostRequest(
          `http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/participants`,
          { userId: u.id, wishlist: `${u.name} secret gift wish` }
        ),
        { params: Promise.resolve({ id: campaignAId }) }
      );
      expect(pRes.status).toBe(201);
      enrolledIds[u.email] = (await pRes.json()).data.participant.id as string;
    }

    const matchRes = await santaMatchPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/match`, {}),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(matchRes.status).toBe(200);

    // Subsequent rematch attempt returns 409 Conflict
    const rematchBlocked = await santaMatchPost(
      jsonPostRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/match`, {}),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(rematchBlocked.status).toBe(409);

    // 2. Legacy club coordinator CANNOT create, read, update, or view pairs on Organizing Club
    const tokenLeg = await loginAs("coord.leg@college.edu");
    setMockSessionCookie(tokenLeg);

    const listLegRes = await santaListGet(
      getRequest("http://127.0.0.1:3100/api/admin/secret-santa"),
      {}
    );
    expect(listLegRes.status).toBe(200);
    expect((await listLegRes.json()).data.campaigns).toHaveLength(0);

    const createLegRes = await santaCreatePost(
      jsonPostRequest("http://127.0.0.1:3100/api/admin/secret-santa", {
        clubId: orgClub.id,
        year: 2027,
        title: "Unauthorized Legacy Member Campaign",
      }),
      {}
    );
    expect(createLegRes.status).toBe(403);

    const detailCross = await santaDetailGet(
      getRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}`),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(detailCross.status).toBe(403);

    const patchCross = await santaPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}`, {
        title: "Hijacked Title",
      }),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(patchCross.status).toBe(403);

    const pairsCross = await santaPairsGet(
      getRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/pairs`),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(pairsCross.status).toBe(403);

    // 3. Enrolled student participant Alice CANNOT inspect pairings or call coordinator routes
    const aliceToken = await loginAs("alice.priv@college.edu");
    setMockSessionCookie(aliceToken);

    const alicePairsRes = await santaPairsGet(
      getRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}/pairs`),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(alicePairsRes.status).toBe(403);

    const aliceDetailRes = await santaDetailGet(
      getRequest(`http://127.0.0.1:3100/api/admin/secret-santa/${campaignAId}`),
      { params: Promise.resolve({ id: campaignAId }) }
    );
    expect(aliceDetailRes.status).toBe(403);

    // 4. Shared domain service privacy check: Alice sees ONLY her own recipient, NEVER Bob's assignment
    const aliceActor = {
      id: alice.id,
      email: alice.email,
      name: alice.name,
      status: "ACTIVE" as const,
      roles: ["STUDENT" as const],
      permissions: new Set<string>(),
      clubMemberships: [],
      eventAssignments: [],
    };

    const ownAssignment = await getMySecretSantaAssignment({
      actor: aliceActor,
      campaignId: campaignAId,
    });
    expect(ownAssignment.assignedRecipient).not.toBeNull();
    expect(ownAssignment.assignedRecipient?.id).not.toBe(
      enrolledIds[alice.email]
    );

    await expect(
      getSecretSantaAssignmentForParticipant({
        actor: aliceActor,
        campaignId: campaignAId,
        targetParticipantId: enrolledIds[bob.email]!,
      })
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("safely migrates pre-existing Phase 2 SecretSantaCampaign data without data loss when applying club ownership migration", async () => {
    const baseRoot = path.resolve(process.cwd(), ".prisma-dev", "mig-preserve");
    fs.mkdirSync(baseRoot, { recursive: true });
    process.env.LOCALAPPDATA = path.join(baseRoot, "local");
    process.env.APPDATA = path.join(baseRoot, "roaming");

    const { startPrismaDevServer } = await import("@prisma/dev");
    const server = await startPrismaDevServer({
      name: `magnificate-mig-preserve-${process.pid}-${Date.now()}`,
      persistenceMode: "stateless",
    });

    const dbUrl = server.database.connectionString.replace("localhost", "127.0.0.1");
    const pool = new Pool({ connectionString: dbUrl });

    try {
      const mig1 = fs.readFileSync(
        path.resolve(process.cwd(), "prisma/migrations/20261125190834_init/migration.sql"),
        "utf8"
      );
      const mig2 = fs.readFileSync(
        path.resolve(
          process.cwd(),
          "prisma/migrations/20261125195440_phase2_admin_models/migration.sql"
        ),
        "utf8"
      );
      const mig3 = fs.readFileSync(
        path.resolve(
          process.cwd(),
          "prisma/migrations/20261126020500_secret_santa_club_ownership/migration.sql"
        ),
        "utf8"
      );

      const mig4 = fs.readFileSync(
        path.resolve(
          process.cwd(),
          "prisma/migrations/20261126080500_phase3_club_member_portal/migration.sql"
        ),
        "utf8"
      );
      const mig5 = fs.readFileSync(
        path.resolve(
          process.cwd(),
          "prisma/migrations/20261126093000_phase3_single_organizing_club_and_integrity/migration.sql"
        ),
        "utf8"
      );

      // Apply baseline Phase 1 + Phase 2 schemas (when SecretSantaCampaign had global unique year, no clubId)
      await spawnSqlFile(dbUrl, mig1);
      await spawnSqlFile(dbUrl, mig2);

      // Seed legacy Phase 2 users, campaign, participants, and pairs (intentionally with NO Club rows yet)
      await pool.query(`
        INSERT INTO "User" ("id", "email", "name", "status", "updatedAt") VALUES
          ('11111111-1111-4111-8111-111111111111', 'creator@college.edu', 'Creator', 'ACTIVE', NOW()),
          ('22222222-2222-4222-8222-222222222222', 'u1@college.edu', 'User One', 'ACTIVE', NOW()),
          ('33333333-3333-4333-8333-333333333333', 'u2@college.edu', 'User Two', 'ACTIVE', NOW());

        INSERT INTO "SecretSantaCampaign" ("id", "year", "title", "status", "createdById", "updatedAt") VALUES
          ('44444444-4444-4444-8444-444444444444', 2026, 'Legacy 2026 Campaign', 'MATCHED', '11111111-1111-4111-8111-111111111111', NOW());

        INSERT INTO "SecretSantaParticipant" ("id", "campaignId", "userId", "updatedAt") VALUES
          ('55555555-5555-4555-8555-555555555555', '44444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', NOW()),
          ('66666666-6666-4666-8666-666666666666', '44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', NOW());

        INSERT INTO "SecretSantaPair" ("id", "campaignId", "giverParticipantId", "receiverParticipantId") VALUES
          ('77777777-7777-4777-8777-777777777777', '44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666'),
          ('88888888-8888-4888-8888-888888888888', '44444444-4444-4444-8444-444444444444', '66666666-6666-4666-8666-666666666666', '55555555-5555-4555-8555-555555555555');
      `);

      // Run migrations 3 -> 4 -> 5 cleanly onto live legacy campaign data
      await spawnSqlFile(dbUrl, mig3);
      await spawnSqlFile(dbUrl, mig4);
      await spawnSqlFile(dbUrl, mig5);

      // Verify campaign, participants, and pairs are preserved and linked to the promoted active Organizing Club
      const res = await pool.query(`
        SELECT c."id" AS campaign_id, c."year", c."title", c."clubId", cl."slug" AS club_slug,
               cl."isOrganizingClub", cl."isActive"
        FROM "SecretSantaCampaign" c
        JOIN "Club" cl ON cl."id" = c."clubId"
      `);
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0].title).toBe("Legacy 2026 Campaign");
      expect(res.rows[0].clubId).toBeTruthy();
      expect(res.rows[0].isOrganizingClub).toBe(true);
      expect(res.rows[0].isActive).toBe(true);

      const pairCount = await pool.query(`SELECT COUNT(*)::int AS cnt FROM "SecretSantaPair"`);
      expect(pairCount.rows[0].cnt).toBe(2);

      // DB constraint prevents self-match inserts as well
      await expect(
        pool.query(`
          INSERT INTO "SecretSantaPair" ("id", "campaignId", "giverParticipantId", "receiverParticipantId")
          VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555')
        `)
      ).rejects.toThrow();
    } finally {
      await pool.end();
      await server.close();
    }
  }, 45_000);
});

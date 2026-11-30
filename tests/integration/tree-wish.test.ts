/**
 * Tree Wish Integration Tests — Magnificat Phase 3
 *
 * Executed against isolated @prisma/dev PostgreSQL with all migrations applied.
 *
 * Coverage:
 *  - Authorization (ADMIN, organizing-club CLUB_MEMBER, STUDENT, guest, inactive)
 *  - Validation (message length, displayName length, ornamentType, default displayName)
 *  - Slot allocation and idempotency (one wish per user, permanent slot)
 *  - Capacity enforcement (150-slot hard cap, hidden wishes do not free slots)
 *  - Privacy (public DTO never exposes authorId, email, or moderationReason)
 *  - Moderation (ADMIN can hide/publish, audit log entry created, slot unchanged)
 *  - Eligibility status (getMyWishStatus covers all branches including CAPACITY_FULL)
 *  - Concurrency (parallel distinct users, parallel same-user duplicate, parallel 150-cap boundary)
 *  - HTTP API Route Handlers (/api/tree-wishes, /api/tree-wishes/my, /api/admin/tree-wishes, /api/admin/tree-wishes/[id])
 */

import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import { getPrisma } from "@/lib/db/prisma";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors/app-error";
import { type AuthUserContext } from "@/lib/permissions/policy";
import {
  ORNAMENT_TYPES,
  TREE_WISH_DEFAULT_DISPLAY_NAME,
  TREE_WISH_MAX_CAPACITY,
  createTreeWishSchema,
} from "@/lib/validation/tree-wish-schemas";
import {
  getMyWishStatus,
  getPublicTreeWishes,
  getTreeCapacityStatus,
  listAllTreeWishesAdmin,
  moderateTreeWish,
  submitTreeWish,
} from "@/server/services/tree-wish.service";
import { POST as loginPost } from "@/app/api/auth/login/route";
import {
  GET as treeWishesGet,
  POST as treeWishesPost,
} from "@/app/api/tree-wishes/route";
import { GET as myTreeWishGet } from "@/app/api/tree-wishes/my/route";
import { GET as adminTreeWishesGet } from "@/app/api/admin/tree-wishes/route";
import { PATCH as adminTreeWishPatch } from "@/app/api/admin/tree-wishes/[id]/route";

// ============================================================================
// Helpers
// ============================================================================

const ORG_CLUB_ID = crypto.randomUUID();
const OTHER_CLUB_ID = crypto.randomUUID();

function makeUser(
  overrides: Partial<AuthUserContext> & { id: string }
): AuthUserContext {
  return {
    email: `${overrides.id}@test.magnificat`,
    name: "Test User",
    status: "ACTIVE",
    roles: [],
    permissions: new Set<string>(),
    clubMemberships: [],
    eventAssignments: [],
    ...overrides,
  };
}

function makeAdmin(id: string): AuthUserContext {
  return makeUser({
    id,
    roles: ["ADMIN"],
    permissions: new Set([
      "users.read",
      "audit.read",
      "community.moderate",
      "settings.manage",
    ]),
  });
}

function makeOrganizingMember(id: string): AuthUserContext {
  return makeUser({
    id,
    roles: ["CLUB_MEMBER"],
    clubMemberships: [
      {
        clubId: ORG_CLUB_ID,
        clubSlug: "cms-core",
        clubName: "CMS Core",
        clubIsActive: true,
        isOrganizingClub: true,
        memberType: "ORGANIZING_TEAM",
        title: "Member",
        isActive: true,
        responsibilities: [],
      },
    ],
  });
}

function makeStudent(id: string): AuthUserContext {
  return makeUser({
    id,
    roles: ["STUDENT"],
    permissions: new Set(["registrations.create_own"]),
  });
}

function makeInactiveOrganizingMember(id: string): AuthUserContext {
  return makeUser({
    id,
    roles: ["CLUB_MEMBER"],
    clubMemberships: [
      {
        clubId: ORG_CLUB_ID,
        clubSlug: "cms-core",
        clubName: "CMS Core",
        clubIsActive: true,
        isOrganizingClub: true,
        memberType: "ORGANIZING_TEAM",
        title: "Member",
        isActive: false,
        responsibilities: [],
      },
    ],
  });
}

function makeNonOrganizingMember(id: string): AuthUserContext {
  return makeUser({
    id,
    roles: ["CLUB_MEMBER"],
    clubMemberships: [
      {
        clubId: OTHER_CLUB_ID,
        clubSlug: "drama-club",
        clubName: "Drama Club",
        clubIsActive: true,
        isOrganizingClub: false,
        memberType: "ORGANIZING_TEAM",
        title: "Member",
        isActive: true,
        responsibilities: [],
      },
    ],
  });
}

const BASE_PAYLOAD = {
  ornamentType: "HEART" as const,
  message: "Merry Christmas from Magnificat 2026!",
  displayName: "CMS Choral Member",
};

async function seedUser(
  id: string,
  role: "ADMIN" | "CLUB_MEMBER" | "STUDENT" = "CLUB_MEMBER"
) {
  const prisma = getPrisma();
  const roleRow = await prisma.role.findUniqueOrThrow({
    where: { key: role },
    select: { id: true },
  });

  await prisma.user.create({
    data: {
      id,
      email: `${id}@test.magnificat`,
      name: `Test User ${id.slice(0, 8)}`,
      status: "ACTIVE",
      userRoles: {
        create: {
          roleId: roleRow.id,
        },
      },
    },
  });
}

async function seedWishesDirectly(count: number) {
  const prisma = getPrisma();
  const clubRole = await prisma.role.findUniqueOrThrow({
    where: { key: "CLUB_MEMBER" },
    select: { id: true },
  });

  for (let i = 1; i <= count; i++) {
    const userId = crypto.randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        email: `bulk-${i}-${userId.slice(0, 8)}@test.magnificat`,
        name: `Bulk Member ${i}`,
        status: "ACTIVE",
        userRoles: { create: { roleId: clubRole.id } },
      },
    });
    await prisma.treeWish.create({
      data: {
        authorId: userId,
        slotIndex: i,
        ornamentType: "CLASSIC_BAUBLE",
        message: `Bulk wish #${i}`,
        moderationStatus: "PUBLISHED",
      },
    });
  }

  await prisma.treeConfiguration.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", wishCount: count },
    update: { wishCount: count },
  });
}

async function loginAs(email: string, password: string): Promise<string> {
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

// ============================================================================
// Test lifecycle
// ============================================================================

beforeAll(async () => {
  await startIsolatedTestDatabase();
}, 60_000);

beforeEach(async () => {
  clearMockSessionCookie();
  await resetIsolatedTestDatabase();
});

afterAll(async () => {
  await stopIsolatedTestDatabase();
});

// ============================================================================
// 1. Authorization
// ============================================================================

describe("Authorization", () => {
  it("guest (null actor) returns NOT_ELIGIBLE for getMyWishStatus", async () => {
    const status = await getMyWishStatus(null);
    expect(status.eligibilityStatus).toBe("NOT_ELIGIBLE");
    expect(status.hasWish).toBe(false);
  });

  it("inactive ADMIN is rejected for submitTreeWish, moderateTreeWish, and getMyWishStatus", async () => {
    const inactiveAdminId = crypto.randomUUID();
    await seedUser(inactiveAdminId, "ADMIN");
    const inactiveAdmin: AuthUserContext = {
      ...makeAdmin(inactiveAdminId),
      status: "SUSPENDED",
    };

    expect((await getMyWishStatus(inactiveAdmin)).eligibilityStatus).toBe("NOT_ELIGIBLE");

    await expect(
      submitTreeWish({ actor: inactiveAdmin, payload: BASE_PAYLOAD })
    ).rejects.toThrow(ForbiddenError);

    await expect(
      moderateTreeWish({
        actor: inactiveAdmin,
        wishId: crypto.randomUUID(),
        payload: { moderationStatus: "HIDDEN_BY_MODERATOR" },
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("ADMIN can submit a wish", async () => {
    const id = crypto.randomUUID();
    const admin = makeAdmin(id);
    await seedUser(id, "ADMIN");

    const wish = await submitTreeWish({ actor: admin, payload: BASE_PAYLOAD });
    expect(wish.slotIndex).toBeGreaterThanOrEqual(1);
    expect(wish.slotIndex).toBeLessThanOrEqual(150);
    expect(wish.message).toBe(BASE_PAYLOAD.message);
  });

  it("active organizing-club CLUB_MEMBER can submit a wish", async () => {
    const id = crypto.randomUUID();
    const member = makeOrganizingMember(id);
    await seedUser(id, "CLUB_MEMBER");

    const wish = await submitTreeWish({ actor: member, payload: BASE_PAYLOAD });
    expect(wish.id).toBeTruthy();
  });

  it("STUDENT is rejected with ForbiddenError", async () => {
    const id = crypto.randomUUID();
    const student = makeStudent(id);
    await seedUser(id, "STUDENT");

    await expect(
      submitTreeWish({ actor: student, payload: BASE_PAYLOAD })
    ).rejects.toThrow(ForbiddenError);
  });

  it("inactive organizing-club member is rejected with ForbiddenError", async () => {
    const id = crypto.randomUUID();
    const inactive = makeInactiveOrganizingMember(id);
    await seedUser(id, "CLUB_MEMBER");

    await expect(
      submitTreeWish({ actor: inactive, payload: BASE_PAYLOAD })
    ).rejects.toThrow(ForbiddenError);
  });

  it("non-organizing-club CLUB_MEMBER is rejected with ForbiddenError", async () => {
    const id = crypto.randomUUID();
    const nonOrg = makeNonOrganizingMember(id);
    await seedUser(id, "CLUB_MEMBER");

    await expect(
      submitTreeWish({ actor: nonOrg, payload: BASE_PAYLOAD })
    ).rejects.toThrow(ForbiddenError);
  });

  it("non-ADMIN cannot call moderateTreeWish", async () => {
    const memberId = crypto.randomUUID();
    const rogueId = crypto.randomUUID();
    const member = makeOrganizingMember(memberId);
    const rogue = makeOrganizingMember(rogueId);
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(rogueId, "CLUB_MEMBER");

    const wish = await submitTreeWish({ actor: member, payload: BASE_PAYLOAD });

    await expect(
      moderateTreeWish({
        actor: rogue,
        wishId: wish.id,
        payload: { moderationStatus: "HIDDEN_BY_MODERATOR" },
      })
    ).rejects.toThrow(ForbiddenError);
  });
});

// ============================================================================
// 2. Validation
// ============================================================================

describe("Validation", () => {
  it("rejects empty message", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    await expect(
      submitTreeWish({
        actor: makeOrganizingMember(id),
        payload: { ...BASE_PAYLOAD, message: "" },
      })
    ).rejects.toThrow();
  });

  it("rejects message exceeding 500 characters", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    await expect(
      submitTreeWish({
        actor: makeOrganizingMember(id),
        payload: { ...BASE_PAYLOAD, message: "A".repeat(501) },
      })
    ).rejects.toThrow();
  });

  it("accepts message of exactly 500 characters", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    const wish = await submitTreeWish({
      actor: makeOrganizingMember(id),
      payload: { ...BASE_PAYLOAD, message: "B".repeat(500) },
    });
    expect(wish.message).toHaveLength(500);
  });

  it("rejects displayName exceeding 100 characters", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    await expect(
      submitTreeWish({
        actor: makeOrganizingMember(id),
        payload: { ...BASE_PAYLOAD, displayName: "X".repeat(101) },
      })
    ).rejects.toThrow();
  });

  it("rejects invalid ornamentType", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    await expect(
      submitTreeWish({
        actor: makeOrganizingMember(id),
        payload: { ...BASE_PAYLOAD, ornamentType: "INVALID_TYPE" },
      })
    ).rejects.toThrow();
  });

  it("accepts all 14 valid ornament types", () => {
    expect(ORNAMENT_TYPES).toHaveLength(14);
    for (const type of ORNAMENT_TYPES) {
      expect(() =>
        createTreeWishSchema.parse({ ...BASE_PAYLOAD, ornamentType: type })
      ).not.toThrow();
    }
  });

  it("omitting displayName uses TREE_WISH_DEFAULT_DISPLAY_NAME in public DTO", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    const wish = await submitTreeWish({
      actor: makeOrganizingMember(id),
      payload: { ornamentType: "STAR", message: "Hello tree!" },
    });
    expect(wish.displayName).toBe(TREE_WISH_DEFAULT_DISPLAY_NAME);
  });
});

// ============================================================================
// 3. Slot allocation and idempotency
// ============================================================================

describe("Slot allocation", () => {
  it("first wish gets a valid slot between 1 and 150", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    const wish = await submitTreeWish({
      actor: makeOrganizingMember(id),
      payload: BASE_PAYLOAD,
    });
    expect(wish.slotIndex).toBeGreaterThanOrEqual(1);
    expect(wish.slotIndex).toBeLessThanOrEqual(150);
  });

  it("second wish by same user is rejected with ConflictError", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    const member = makeOrganizingMember(id);

    await submitTreeWish({ actor: member, payload: BASE_PAYLOAD });

    await expect(
      submitTreeWish({
        actor: member,
        payload: { ...BASE_PAYLOAD, message: "Second wish" },
      })
    ).rejects.toThrow(ConflictError);
  });

  it("two different users receive different slots", async () => {
    const idA = crypto.randomUUID();
    const idB = crypto.randomUUID();
    await seedUser(idA, "CLUB_MEMBER");
    await seedUser(idB, "CLUB_MEMBER");

    const wishA = await submitTreeWish({
      actor: makeOrganizingMember(idA),
      payload: BASE_PAYLOAD,
    });
    const wishB = await submitTreeWish({
      actor: makeOrganizingMember(idB),
      payload: BASE_PAYLOAD,
    });

    expect(wishA.slotIndex).not.toBe(wishB.slotIndex);
  });

  it("slot indices are assigned in ascending order (smallest available first)", async () => {
    const slots: number[] = [];
    for (let i = 0; i < 3; i++) {
      const id = crypto.randomUUID();
      await seedUser(id, "CLUB_MEMBER");
      const wish = await submitTreeWish({
        actor: makeOrganizingMember(id),
        payload: BASE_PAYLOAD,
      });
      slots.push(wish.slotIndex);
    }
    expect(slots).toEqual([1, 2, 3]);
  });
});

// ============================================================================
// 4. Capacity enforcement (150-slot cap)
// ============================================================================

describe("Capacity enforcement", () => {
  it("capacity status reflects submitted wishes", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");

    const before = await getTreeCapacityStatus();
    expect(before.filled).toBe(0);

    await submitTreeWish({
      actor: makeOrganizingMember(id),
      payload: BASE_PAYLOAD,
    });

    const after = await getTreeCapacityStatus();
    expect(after.filled).toBe(1);
    expect(after.remaining).toBe(TREE_WISH_MAX_CAPACITY - 1);
  });

  it("hiding a wish does NOT free its slot (slot is permanent)", async () => {
    const memberId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    const member2Id = crypto.randomUUID();
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");
    await seedUser(member2Id, "CLUB_MEMBER");

    const wish = await submitTreeWish({
      actor: makeOrganizingMember(memberId),
      payload: BASE_PAYLOAD,
    });

    await moderateTreeWish({
      actor: makeAdmin(adminId),
      wishId: wish.id,
      payload: {
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Test hide",
      },
    });

    const wish2 = await submitTreeWish({
      actor: makeOrganizingMember(member2Id),
      payload: BASE_PAYLOAD,
    });

    expect(wish2.slotIndex).not.toBe(wish.slotIndex);
    const cap = await getTreeCapacityStatus();
    expect(cap.filled).toBe(2);
  });

  it("rejects the 151st wish with ConflictError when 150 wishes exist", async () => {
    await seedWishesDirectly(150);

    const extraId = crypto.randomUUID();
    await seedUser(extraId, "CLUB_MEMBER");
    const extraActor = makeOrganizingMember(extraId);

    const status = await getMyWishStatus(extraActor);
    expect(status.eligibilityStatus).toBe("CAPACITY_FULL");

    await expect(
      submitTreeWish({ actor: extraActor, payload: BASE_PAYLOAD })
    ).rejects.toThrow(ConflictError);

    const prisma = getPrisma();
    const count = await prisma.treeWish.count();
    expect(count).toBe(150);
  }, 30_000);
});

// ============================================================================
// 5. Privacy (public DTO)
// ============================================================================

describe("Privacy — public DTO", () => {
  it("GET public wishes never exposes authorId, email, or moderationReason", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    await submitTreeWish({
      actor: makeOrganizingMember(id),
      payload: BASE_PAYLOAD,
    });

    const wishes = await getPublicTreeWishes();
    expect(wishes.length).toBe(1);

    for (const w of wishes) {
      expect(w).not.toHaveProperty("authorId");
      expect(w).not.toHaveProperty("author");
      expect(w).not.toHaveProperty("email");
      expect(w).not.toHaveProperty("moderationReason");
      expect(w).not.toHaveProperty("moderatedById");
      expect(Object.keys(w).sort()).toEqual([
        "createdAt",
        "displayName",
        "id",
        "message",
        "ornamentType",
        "slotIndex",
      ]);
    }
  });

  it("HIDDEN_BY_MODERATOR wishes are excluded from public results", async () => {
    const memberId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");

    const wish = await submitTreeWish({
      actor: makeOrganizingMember(memberId),
      payload: BASE_PAYLOAD,
    });
    await moderateTreeWish({
      actor: makeAdmin(adminId),
      wishId: wish.id,
      payload: { moderationStatus: "HIDDEN_BY_MODERATOR" },
    });

    const publicWishes = await getPublicTreeWishes();
    expect(publicWishes.map((w) => w.id)).not.toContain(wish.id);
  });

  it("admin list includes HIDDEN wishes with full detail", async () => {
    const memberId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");

    const wish = await submitTreeWish({
      actor: makeOrganizingMember(memberId),
      payload: BASE_PAYLOAD,
    });
    await moderateTreeWish({
      actor: makeAdmin(adminId),
      wishId: wish.id,
      payload: {
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Inappropriate",
      },
    });

    const adminList = await listAllTreeWishesAdmin(makeAdmin(adminId));
    const found = adminList.find((w) => w.id === wish.id);
    expect(found).toBeDefined();
    expect(found?.moderationStatus).toBe("HIDDEN_BY_MODERATOR");
    expect(found?.moderationReason).toBe("Inappropriate");
    expect(found?.author).toHaveProperty("email");
  });
});

// ============================================================================
// 6. Moderation
// ============================================================================

describe("Moderation", () => {
  it("ADMIN can hide, re-publish, preserve slotIndex, and record AuditLog", async () => {
    const memberId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");
    const admin = makeAdmin(adminId);

    const wish = await submitTreeWish({
      actor: makeOrganizingMember(memberId),
      payload: BASE_PAYLOAD,
    });

    const hidden = await moderateTreeWish({
      actor: admin,
      wishId: wish.id,
      payload: {
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Spam",
      },
    });

    expect(hidden.moderationStatus).toBe("HIDDEN_BY_MODERATOR");
    expect(hidden.moderationReason).toBe("Spam");
    expect(hidden.slotIndex).toBe(wish.slotIndex);
    expect(hidden.moderatedBy?.id).toBe(adminId);

    const prisma = getPrisma();
    const hideLog = await prisma.auditLog.findFirst({
      where: { targetId: wish.id, action: "tree_wish.hidden" },
    });
    expect(hideLog).toBeTruthy();
    expect(hideLog?.actorUserId).toBe(adminId);

    const republished = await moderateTreeWish({
      actor: admin,
      wishId: wish.id,
      payload: { moderationStatus: "PUBLISHED" },
    });
    expect(republished.moderationStatus).toBe("PUBLISHED");
    expect(republished.slotIndex).toBe(wish.slotIndex);

    const publicWishes = await getPublicTreeWishes();
    expect(publicWishes.map((w) => w.id)).toContain(wish.id);
  });

  it("moderation on non-existent wishId throws NotFoundError", async () => {
    const adminId = crypto.randomUUID();
    await seedUser(adminId, "ADMIN");

    await expect(
      moderateTreeWish({
        actor: makeAdmin(adminId),
        wishId: crypto.randomUUID(),
        payload: { moderationStatus: "HIDDEN_BY_MODERATOR" },
      })
    ).rejects.toThrow(NotFoundError);
  });
});

// ============================================================================
// 7. getMyWishStatus
// ============================================================================

describe("getMyWishStatus", () => {
  it("returns ELIGIBLE, NOT_ELIGIBLE, and ALREADY_HAS_WISH accurately", async () => {
    const memberId = crypto.randomUUID();
    const studentId = crypto.randomUUID();
    await seedUser(memberId, "CLUB_MEMBER");
    await seedUser(studentId, "STUDENT");

    const member = makeOrganizingMember(memberId);
    const student = makeStudent(studentId);

    expect((await getMyWishStatus(null)).eligibilityStatus).toBe("NOT_ELIGIBLE");
    expect((await getMyWishStatus(student)).eligibilityStatus).toBe("NOT_ELIGIBLE");
    expect((await getMyWishStatus(member)).eligibilityStatus).toBe("ELIGIBLE");

    await submitTreeWish({ actor: member, payload: BASE_PAYLOAD });
    const after = await getMyWishStatus(member);
    expect(after.eligibilityStatus).toBe("ALREADY_HAS_WISH");
    expect(after.hasWish).toBe(true);
    expect(after.wish?.slotIndex).toBe(1);
    expect(after.wish?.moderationStatus).toBe("PUBLISHED");
  });

  it("member can view their own HIDDEN_BY_MODERATOR wish with moderationStatus, excluding private moderationReason/moderator/authorId, and another member cannot see it", async () => {
    const memberAId = crypto.randomUUID();
    const memberBId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    await seedUser(memberAId, "CLUB_MEMBER");
    await seedUser(memberBId, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");

    const memberA = makeOrganizingMember(memberAId);
    const memberB = makeOrganizingMember(memberBId);
    const admin = makeAdmin(adminId);

    const wishA = await submitTreeWish({ actor: memberA, payload: BASE_PAYLOAD });
    await moderateTreeWish({
      actor: admin,
      wishId: wishA.id,
      payload: {
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Internal moderator note — must not leak",
      },
    });

    // Member A sees their own hidden wish and its moderationStatus, without private fields
    const statusA = await getMyWishStatus(memberA);
    expect(statusA.hasWish).toBe(true);
    expect(statusA.eligibilityStatus).toBe("ALREADY_HAS_WISH");
    expect(statusA.wish?.id).toBe(wishA.id);
    expect(statusA.wish?.moderationStatus).toBe("HIDDEN_BY_MODERATOR");
    expect(statusA.wish).not.toHaveProperty("moderationReason");
    expect(statusA.wish).not.toHaveProperty("moderatedById");
    expect(statusA.wish).not.toHaveProperty("moderatedBy");
    expect(statusA.wish).not.toHaveProperty("authorId");

    // Member B cannot access Member A's hidden wish
    const statusB = await getMyWishStatus(memberB);
    expect(statusB.hasWish).toBe(false);
    expect(statusB.eligibilityStatus).toBe("ELIGIBLE");
    expect(statusB.wish).toBeNull();

    // Public list excludes hidden wish
    const publicWishes = await getPublicTreeWishes();
    expect(publicWishes.map((w) => w.id)).not.toContain(wishA.id);
  });

  it("slot-permanence regression: hiding wish #2 keeps wishes #1 and #3 at their exact slots, and republishing restores #2 to slot 2", async () => {
    const id1 = crypto.randomUUID();
    const id2 = crypto.randomUUID();
    const id3 = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    for (const id of [id1, id2, id3]) await seedUser(id, "CLUB_MEMBER");
    await seedUser(adminId, "ADMIN");

    const w1 = await submitTreeWish({ actor: makeOrganizingMember(id1), payload: { ...BASE_PAYLOAD, message: "Wish 1" } });
    const w2 = await submitTreeWish({ actor: makeOrganizingMember(id2), payload: { ...BASE_PAYLOAD, message: "Wish 2" } });
    const w3 = await submitTreeWish({ actor: makeOrganizingMember(id3), payload: { ...BASE_PAYLOAD, message: "Wish 3" } });

    expect([w1.slotIndex, w2.slotIndex, w3.slotIndex]).toEqual([1, 2, 3]);

    // Hide w2
    await moderateTreeWish({
      actor: makeAdmin(adminId),
      wishId: w2.id,
      payload: { moderationStatus: "HIDDEN_BY_MODERATOR" },
    });

    const pubWhileHidden = await getPublicTreeWishes();
    expect(pubWhileHidden.map((w) => ({ id: w.id, slotIndex: w.slotIndex }))).toEqual([
      { id: w1.id, slotIndex: 1 },
      { id: w3.id, slotIndex: 3 },
    ]);

    // Republish w2
    await moderateTreeWish({
      actor: makeAdmin(adminId),
      wishId: w2.id,
      payload: { moderationStatus: "PUBLISHED" },
    });

    const pubAfterRepublish = await getPublicTreeWishes();
    expect(pubAfterRepublish.map((w) => ({ id: w.id, slotIndex: w.slotIndex }))).toEqual([
      { id: w1.id, slotIndex: 1 },
      { id: w2.id, slotIndex: 2 },
      { id: w3.id, slotIndex: 3 },
    ]);
  });
});

// ============================================================================
// 8. Real Concurrency Tests
// ============================================================================

describe("Concurrency", () => {
  it("N=10 parallel submissions from distinct users yield 10 unique slots with 0 conflicts", async () => {
    const N = 10;
    const userIds = Array.from({ length: N }, () => crypto.randomUUID());
    for (const id of userIds) {
      await seedUser(id, "CLUB_MEMBER");
    }

    const results = await Promise.allSettled(
      userIds.map((id) =>
        submitTreeWish({
          actor: makeOrganizingMember(id),
          payload: BASE_PAYLOAD,
        })
      )
    );

    const fulfilled = results.filter(
      (
        r
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<typeof submitTreeWish>>
      > => r.status === "fulfilled"
    );
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(N);
    expect(rejected).toHaveLength(0);

    const slots = fulfilled.map((r) => r.value.slotIndex);
    expect(new Set(slots).size).toBe(N);

    const cap = await getTreeCapacityStatus();
    expect(cap.filled).toBe(N);
  }, 30_000);

  it("5 parallel submissions from the SAME user yield exactly 1 wish and 4 ConflictErrors", async () => {
    const id = crypto.randomUUID();
    await seedUser(id, "CLUB_MEMBER");
    const actor = makeOrganizingMember(id);

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        submitTreeWish({ actor, payload: BASE_PAYLOAD })
      )
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(ConflictError);
    }

    const prisma = getPrisma();
    expect(await prisma.treeWish.count()).toBe(1);
    expect((await getTreeCapacityStatus()).filled).toBe(1);
  }, 30_000);

  it("capacity boundary: 148 existing wishes + 5 parallel submissions -> exactly 2 succeed, 3 fail, total = 150 (never 151)", async () => {
    await seedWishesDirectly(148);

    const racerIds = Array.from({ length: 5 }, () => crypto.randomUUID());
    for (const id of racerIds) {
      await seedUser(id, "CLUB_MEMBER");
    }

    const results = await Promise.allSettled(
      racerIds.map((id) =>
        submitTreeWish({
          actor: makeOrganizingMember(id),
          payload: BASE_PAYLOAD,
        })
      )
    );

    const fulfilled = results.filter(
      (
        r
      ): r is PromiseFulfilledResult<
        Awaited<ReturnType<typeof submitTreeWish>>
      > => r.status === "fulfilled"
    );
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(2);
    expect(rejected).toHaveLength(3);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(ConflictError);
    }

    const slots = fulfilled.map((r) => r.value.slotIndex).sort((a, b) => a - b);
    expect(slots).toEqual([149, 150]);

    const prisma = getPrisma();
    expect(await prisma.treeWish.count()).toBe(150);
    expect((await getTreeCapacityStatus()).filled).toBe(150);
  }, 30_000);
});

// ============================================================================
// 9. HTTP API Route Handlers (End-to-End Route + Session Integration)
// ============================================================================

describe("HTTP API Route Handlers", () => {
  it("enforces auth, eligibility, privacy, and moderation across all 4 TreeWish endpoints", async () => {
    const prisma = getPrisma();
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });
    const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: "STUDENT" } });
    const pw = await hashPassword("TreeWishPass2026!");

    const orgClub = await prisma.club.create({
      data: {
        slug: "magnificate-organizing-club",
        name: "Magnificat Organizing Club",
        isActive: true,
        isOrganizingClub: true,
      },
    });

    const [adminUser, orgMemberUser, studentUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: "tree-admin@test.magnificat",
          name: "Tree Admin",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: adminRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "tree-member@test.magnificat",
          name: "Tree Member",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
          clubMemberships: {
            create: {
              clubId: orgClub.id,
              memberType: "ORGANIZING_TEAM",
              isActive: true,
            },
          },
        },
      }),
      prisma.user.create({
        data: {
          email: "tree-student@test.magnificat",
          name: "Tree Student",
          passwordHash: pw,
          status: "ACTIVE",
          userRoles: { create: { roleId: studentRole.id } },
        },
      }),
    ]);

    // 1. Unauthenticated POST /api/tree-wishes -> 401
    clearMockSessionCookie();
    const unauthPost = await treeWishesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/tree-wishes", BASE_PAYLOAD),
      {}
    );
    expect(unauthPost.status).toBe(401);

    // 2. Unauthenticated GET /api/tree-wishes/my -> 401
    const unauthMy = await myTreeWishGet(
      getRequest("http://127.0.0.1:3100/api/tree-wishes/my"),
      {}
    );
    expect(unauthMy.status).toBe(401);

    // 3. Student POST /api/tree-wishes -> 403
    const studentToken = await loginAs(studentUser.email, "TreeWishPass2026!");
    setMockSessionCookie(studentToken);
    const studentPost = await treeWishesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/tree-wishes", BASE_PAYLOAD),
      {}
    );
    expect(studentPost.status).toBe(403);

    // 4. Organizing-club member GET /api/tree-wishes/my -> 200 ELIGIBLE, then POST -> 201
    const memberToken = await loginAs(orgMemberUser.email, "TreeWishPass2026!");
    setMockSessionCookie(memberToken);
    const myBefore = await myTreeWishGet(
      getRequest("http://127.0.0.1:3100/api/tree-wishes/my"),
      {}
    );
    expect(myBefore.status).toBe(200);
    const myBeforeBody = await myBefore.json();
    expect(myBeforeBody.data.eligibilityStatus).toBe("ELIGIBLE");

    const memberPost = await treeWishesPost(
      jsonPostRequest("http://127.0.0.1:3100/api/tree-wishes", BASE_PAYLOAD),
      {}
    );
    expect(memberPost.status).toBe(201);
    const memberPostBody = await memberPost.json();
    const wishId = memberPostBody.data.id as string;

    // 5. Public GET /api/tree-wishes -> 200, no auth, safe DTO
    clearMockSessionCookie();
    const publicGet = await treeWishesGet(
      getRequest("http://127.0.0.1:3100/api/tree-wishes"),
      {}
    );
    expect(publicGet.status).toBe(200);
    const publicBody = await publicGet.json();
    expect(publicBody.data).toHaveLength(1);
    expect(publicBody.data[0]).not.toHaveProperty("authorId");

    // 6. Non-admin GET /api/admin/tree-wishes -> 403
    setMockSessionCookie(memberToken);
    const nonAdminGet = await adminTreeWishesGet(
      getRequest("http://127.0.0.1:3100/api/admin/tree-wishes"),
      {}
    );
    expect(nonAdminGet.status).toBe(403);

    // 7. Admin GET /api/admin/tree-wishes & PATCH /api/admin/tree-wishes/[id] -> 200
    const adminToken = await loginAs(adminUser.email, "TreeWishPass2026!");
    setMockSessionCookie(adminToken);

    const adminGet = await adminTreeWishesGet(
      getRequest("http://127.0.0.1:3100/api/admin/tree-wishes"),
      {}
    );
    expect(adminGet.status).toBe(200);
    const adminGetBody = await adminGet.json();
    expect(adminGetBody.data).toHaveLength(1);
    expect(adminGetBody.data[0].author.email).toBe(orgMemberUser.email);

    const adminPatch = await adminTreeWishPatch(
      jsonPatchRequest(`http://127.0.0.1:3100/api/admin/tree-wishes/${wishId}`, {
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Route test hide",
      }),
      { params: Promise.resolve({ id: wishId }) }
    );
    expect(adminPatch.status).toBe(200);
    const adminPatchBody = await adminPatch.json();
    expect(adminPatchBody.data.moderationStatus).toBe("HIDDEN_BY_MODERATOR");

    // 8. Public GET /api/tree-wishes now returns 0 items
    clearMockSessionCookie();
    const publicAfterHide = await treeWishesGet(
      getRequest("http://127.0.0.1:3100/api/tree-wishes"),
      {}
    );
    const publicAfterBody = await publicAfterHide.json();
    expect(publicAfterBody.data).toHaveLength(0);
  });
});

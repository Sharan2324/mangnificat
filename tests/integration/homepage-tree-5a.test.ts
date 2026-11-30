import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";
import { getPrisma } from "@/lib/db/prisma";
import { SITE_TREE_HERO_MODE_SETTING_KEY } from "@/lib/validation/tree-wish-schemas";
import { getPublicHomepageSnapshot } from "@/server/services/public-site.service";
import * as treeWishService from "@/server/services/tree-wish.service";

describe("Phase 5A — Homepage Snapshot Tree Wishes Integration", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  }, 60_000);

  afterAll(async () => {
    await stopIsolatedTestDatabase();
  });

  beforeEach(async () => {
    await resetIsolatedTestDatabase();
    vi.restoreAllMocks();
  });

  it("defaults to legacy when site.tree_hero_mode is missing and performs zero TreeWish queries", async () => {
    const spy = vi.spyOn(treeWishService, "getPublicTreeWishes");

    const snapshot = await getPublicHomepageSnapshot(null);
    expect(snapshot.treeHeroMode).toBe("legacy");
    expect(snapshot.treeWishes).toEqual([]);
    expect(snapshot.treeWishError).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it("treats invalid values as legacy and performs zero TreeWish queries", async () => {
    const prisma = getPrisma();
    const spy = vi.spyOn(treeWishService, "getPublicTreeWishes");

    await prisma.platformSetting.upsert({
      where: { key: SITE_TREE_HERO_MODE_SETTING_KEY },
      create: {
        key: SITE_TREE_HERO_MODE_SETTING_KEY,
        value: { mode: "invalid-mode" },
        category: "site",
        isPublic: true,
      },
      update: { value: { mode: "invalid-mode" }, isPublic: true },
    });

    const snapshot = await getPublicHomepageSnapshot(null);
    expect(snapshot.treeHeroMode).toBe("legacy");
    expect(snapshot.treeWishes).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("resolves 3d mode and loads strictly PUBLISHED public DTOs", async () => {
    const prisma = getPrisma();
    await prisma.platformSetting.upsert({
      where: { key: SITE_TREE_HERO_MODE_SETTING_KEY },
      create: {
        key: SITE_TREE_HERO_MODE_SETTING_KEY,
        value: { mode: "3d" },
        category: "site",
        isPublic: true,
      },
      update: { value: { mode: "3d" }, isPublic: true },
    });

    const snapshot = await getPublicHomepageSnapshot(null);
    expect(snapshot.treeHeroMode).toBe("3d");
    expect(snapshot.treeWishError).toBe(false);
    expect(snapshot.treeWishes).toEqual([]);
  });

  it("returns strictly PUBLISHED public DTOs in 2d mode while hiding HIDDEN_BY_MODERATOR and private fields", async () => {
    const prisma = getPrisma();
    const clubRole = await prisma.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } });

    const [u1, u2] = await Promise.all([
      prisma.user.create({
        data: {
          email: "pub-wish-u1@test.magnificat",
          name: "Public Author",
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: "hid-wish-u2@test.magnificat",
          name: "Hidden Author",
          status: "ACTIVE",
          userRoles: { create: { roleId: clubRole.id } },
        },
      }),
    ]);

    await prisma.treeWish.create({
      data: {
        id: crypto.randomUUID(),
        authorId: u1.id,
        slotIndex: 7,
        ornamentType: "STAR",
        message: "Visible homepage wish",
        displayName: "Choir Star",
        moderationStatus: "PUBLISHED",
      },
    });
    await prisma.treeWish.create({
      data: {
        id: crypto.randomUUID(),
        authorId: u2.id,
        slotIndex: 8,
        ornamentType: "HEART",
        message: "Hidden homepage wish",
        moderationStatus: "HIDDEN_BY_MODERATOR",
        moderationReason: "Secret moderator note",
      },
    });

    await prisma.platformSetting.upsert({
      where: { key: SITE_TREE_HERO_MODE_SETTING_KEY },
      create: {
        key: SITE_TREE_HERO_MODE_SETTING_KEY,
        value: { mode: "2d" },
        category: "site",
        isPublic: true,
      },
      update: { value: { mode: "2d" }, isPublic: true },
    });

    const snapshot = await getPublicHomepageSnapshot(null);
    expect(snapshot.treeHeroMode).toBe("2d");
    expect(snapshot.treeWishError).toBe(false);
    expect(snapshot.treeWishes).toHaveLength(1);
    expect(snapshot.treeWishes[0]).toMatchObject({
      slotIndex: 7,
      ornamentType: "STAR",
      message: "Visible homepage wish",
      displayName: "Choir Star",
    });
    expect(snapshot.treeWishes[0]).not.toHaveProperty("authorId");
    expect(snapshot.treeWishes[0]).not.toHaveProperty("moderationReason");
    expect(snapshot.treeWishes[0]).not.toHaveProperty("moderationStatus");
  });

  it("degrades gracefully without crashing homepage snapshot if getPublicTreeWishes throws in 2d mode", async () => {
    const prisma = getPrisma();
    await prisma.platformSetting.upsert({
      where: { key: SITE_TREE_HERO_MODE_SETTING_KEY },
      create: {
        key: SITE_TREE_HERO_MODE_SETTING_KEY,
        value: "2d",
        category: "site",
        isPublic: true,
      },
      update: { value: "2d", isPublic: true },
    });

    vi.spyOn(treeWishService, "getPublicTreeWishes").mockRejectedValueOnce(
      new Error("Simulated missing TreeWish table")
    );

    const snapshot = await getPublicHomepageSnapshot(null);
    expect(snapshot.treeHeroMode).toBe("2d");
    expect(snapshot.treeWishError).toBe(true);
    expect(snapshot.treeWishes).toEqual([]);
    // Unrelated homepage data remains intact
    expect(snapshot.festivalDays).toHaveLength(12);
  });
});

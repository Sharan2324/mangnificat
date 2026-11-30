import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectSlotsTo2D } from "@/components/tree/TreeFallback2D";
import { resolvePhase5AHomepageTreeMode } from "@/server/services/public-site.service";
import type { PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";

describe("Phase 5A — Homepage 2D Tree Integration Unit Contracts", () => {
  it("defaults missing, invalid, or unsupported 3d tree_hero_mode values to legacy", () => {
    expect(resolvePhase5AHomepageTreeMode(undefined)).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode(null)).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode("")).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode("invalid-mode")).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode("legacy")).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode({ mode: "legacy" })).toBe("legacy");
    // 3d is explicitly unsupported in Phase 5A and falls back safely to legacy
    expect(resolvePhase5AHomepageTreeMode("3d")).toBe("legacy");
    expect(resolvePhase5AHomepageTreeMode({ mode: "3d" })).toBe("legacy");
  });

  it("enables 2d mode for valid string or object setting values", () => {
    expect(resolvePhase5AHomepageTreeMode("2d")).toBe("2d");
    expect(resolvePhase5AHomepageTreeMode(" 2D ")).toBe("2d");
    expect(resolvePhase5AHomepageTreeMode({ mode: "2d" })).toBe("2d");
  });

  it("maps published wishes to deterministic slots without exposing private fields or compacting hidden slots", () => {
    const wishes: PublicTreeWishDto[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        ornamentType: "STAR",
        message: "Joy to Magnificat!",
        displayName: "Choir Member",
        slotIndex: 5,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        ornamentType: "HEART",
        message: "Merry Christmas!",
        displayName: "Anonymous CMS Member",
        slotIndex: 12,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const projected = projectSlotsTo2D(wishes);
    expect(projected).toHaveLength(150);
    expect(projected[4]?.slot.slotIndex).toBe(5);
    expect(projected[4]?.wish?.id).toBe(wishes[0]!.id);
    expect(projected[11]?.slot.slotIndex).toBe(12);
    expect(projected[11]?.wish?.id).toBe(wishes[1]!.id);
    // Unclaimed / hidden slot remains reserved
    expect(projected[0]?.wish).toBeNull();
  });

  it("HomepageWishTreeSection has zero Three.js, React Three Fiber, or WebGL dependencies", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/tree/HomepageWishTreeSection.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/from\s+["']three["']/);
    expect(source).not.toMatch(/@react-three/);
    expect(source).not.toMatch(/WebGLRenderingContext|getContext\(["']webgl/);
  });
});

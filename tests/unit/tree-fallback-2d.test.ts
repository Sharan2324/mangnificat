import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectSlotsTo2D } from "@/components/tree/TreeFallback2D";
import {
  clearTreeWishDraftForUser,
  getTreeWishDraftStorageKey,
} from "@/components/tree/TreeWishSubmissionCard";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import { TREE_SLOTS } from "@/lib/festival/tree-slots";
import {
  ORNAMENT_TYPES,
  type PublicTreeWishDto,
} from "@/lib/validation/tree-wish-schemas";

function makeWish(slotIndex: number, id = `wish-${slotIndex}`): PublicTreeWishDto {
  return {
    id,
    ornamentType: "HEART",
    message: `Wish at slot ${slotIndex}`,
    displayName: `Member ${slotIndex}`,
    slotIndex,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("TreeFallback2D — 150-slot deterministic projection & isolation", () => {
  it("projects all 150 TREE_SLOTS in exact slotIndex order without compaction", () => {
    const projected = projectSlotsTo2D([]);
    expect(projected).toHaveLength(150);
    expect(projected.map((p) => p.slot.slotIndex)).toEqual(
      TREE_SLOTS.map((s) => s.slotIndex)
    );
    for (const p of projected) {
      expect(p.leftPercent).toBeGreaterThanOrEqual(0);
      expect(p.leftPercent).toBeLessThanOrEqual(100);
      expect(p.topPercent).toBeGreaterThanOrEqual(0);
      expect(p.topPercent).toBeLessThanOrEqual(100);
      expect(p.wish).toBeNull();
    }
  });

  it("keeps hidden/omitted slots reserved while other published wishes keep exact coordinates", () => {
    const w1 = makeWish(1);
    const w2 = makeWish(2);
    const w3 = makeWish(3);

    const withAll = projectSlotsTo2D([w1, w2, w3]);
    const withW2Hidden = projectSlotsTo2D([w1, w3]);

    // Slot 2 is reserved (wish === null), not compacted
    expect(withW2Hidden[1]?.slot.slotIndex).toBe(2);
    expect(withW2Hidden[1]?.wish).toBeNull();

    // Slot 1 and Slot 3 retain identical slotIndex and 2D coordinates
    expect(withW2Hidden[0]).toEqual(withAll[0]);
    expect(withW2Hidden[2]).toEqual(withAll[2]);
  });

  it("provides ornament metadata for all 14 ORNAMENT_TYPES", () => {
    for (const type of ORNAMENT_TYPES) {
      const meta = ORNAMENT_METADATA[type];
      expect(meta).toBeDefined();
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.symbol.length).toBeGreaterThan(0);
    }
  });

  it("has zero dependency on Three.js, React Three Fiber, or WebGL", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/tree/TreeFallback2D.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/from\s+["']three["']/);
    expect(source).not.toMatch(/@react-three/);
    expect(source).not.toMatch(/WebGLRenderingContext|getContext\(["']webgl/);
  });

  it("formats user-scoped draft storage keys and rejects empty userIds in clearTreeWishDraftForUser", () => {
    expect(getTreeWishDraftStorageKey("user-uuid-123")).toBe(
      "magnificat:tree-wish-draft:v1:user-uuid-123"
    );
    expect(clearTreeWishDraftForUser(null)).toBe(false);
    expect(clearTreeWishDraftForUser(undefined)).toBe(false);
    expect(clearTreeWishDraftForUser("   ")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  ORNAMENT_BOUNDING_RADII,
  TREE_SLOTS,
  validateAllSlots,
  validateAssignedWishes,
} from "@/lib/festival/tree-slots";
import {
  detectWebGLSupport,
  measureAllOrnamentGeometryBounds,
} from "@/lib/festival/tree-ornament-geometry";
import { ORNAMENT_TYPES } from "@/lib/validation/tree-wish-schemas";

describe("Phase 2 — Procedural Ornament Geometry & Bounding Validation", () => {
  it("measures all 14 placeholder geometries strictly within ORNAMENT_BOUNDING_RADII", () => {
    const bounds = measureAllOrnamentGeometryBounds();
    expect(bounds).toHaveLength(14);

    for (const item of bounds) {
      expect(
        item.measuredBoundingSphereRadius,
        `${item.ornamentType} bounding sphere ${item.measuredBoundingSphereRadius} exceeds contract ${item.contractRadius}`
      ).toBeLessThanOrEqual(item.contractRadius + 1e-6);
      expect(item.fitsContractRadius).toBe(true);
    }
  });

  it("renders all 150 deterministic TREE_SLOTS with zero pairwise collisions or clock overlaps", () => {
    const slotResult = validateAllSlots(TREE_SLOTS);
    expect(slotResult.valid).toBe(true);
    expect(slotResult.slotCount).toBe(150);
    expect(slotResult.clockExcludedCount).toBe(0);

    const assignments = TREE_SLOTS.map((slot) => ({
      slotIndex: slot.slotIndex,
      ornamentType: ORNAMENT_TYPES[(slot.slotIndex - 1) % ORNAMENT_TYPES.length]!,
    }));

    // Verify every slot also clears using measured radii (since measured <= contract)
    const wishCheck = validateAssignedWishes(assignments);
    expect(wishCheck.valid).toBe(true);
    expect(wishCheck.violations).toEqual([]);

    for (const type of ORNAMENT_TYPES) {
      expect(ORNAMENT_BOUNDING_RADII[type]).toBeGreaterThan(0);
    }
  });

  it("detectWebGLSupport returns false safely in non-browser SSR environment", () => {
    expect(detectWebGLSupport()).toBe(false);
  });
});

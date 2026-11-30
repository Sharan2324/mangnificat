import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDeterministicSlotMap3D,
  resolveTree3DCamera,
  resolveTree3DDpr,
  resolveTree3DFrameloop,
} from "@/lib/festival/homepage-tree-3d";
import {
  buildAmbientSnowSeeds,
  buildDeterministicBoughSpecs,
  buildFairyLightSpecs,
  createFivePointStarGeometry,
  createFoliageBoughGeometry,
  createPurpleRibbonGeometry,
  createStyledOrnamentGeometry,
} from "@/lib/festival/homepage-tree-3d-art";
import { ORNAMENT_BOUNDING_RADII, TREE_SLOTS } from "@/lib/festival/tree-slots";
import { ORNAMENT_TYPES, type PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";

function makeWish(
  slotIndex: number,
  ornamentType: PublicTreeWishDto["ornamentType"] = "STAR",
  id = `11111111-1111-4111-8111-${String(slotIndex).padStart(12, "0")}`
): PublicTreeWishDto {
  return {
    id,
    ornamentType,
    message: `Wish for slot ${slotIndex}`,
    displayName: `Member ${slotIndex}`,
    slotIndex,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("Stage 5B-2 Milestone 2/7B — Production 3D Tree Renderer Logic", () => {
  it("maps wishes onto all 150 deterministic TREE_SLOTS without compaction or reordering", () => {
    const w3 = makeWish(3, "STAR");
    const w15 = makeWish(15, "HEART");
    const result = buildDeterministicSlotMap3D([w15, w3]);

    expect(result.entries).toHaveLength(150);
    expect(result.publishedCount).toBe(2);
    expect(result.emptySlots).toHaveLength(148);
    expect(result.ignoredCount).toBe(0);

    expect(result.entries[0]?.slot).toBe(TREE_SLOTS[0]);
    expect(result.entries[0]?.wish).toBeNull();
    expect(result.entries[2]?.slot.slotIndex).toBe(3);
    expect(result.entries[2]?.wish?.id).toBe(w3.id);
    expect(result.entries[14]?.slot.slotIndex).toBe(15);
    expect(result.entries[14]?.wish?.id).toBe(w15.id);

    expect(result.publishedByType.get("STAR")).toHaveLength(1);
    expect(result.publishedByType.get("HEART")).toHaveLength(1);
  });

  it("defensively ignores duplicate, out-of-range, and invalid wish records without crashing", () => {
    const valid = makeWish(7, "BELL");
    const duplicate = makeWish(7, "GIFT", "22222222-2222-4222-8222-222222222222");
    const outOfRangeLow = makeWish(0, "STAR");
    const outOfRangeHigh = makeWish(151, "STAR");
    const malformed = { id: "", slotIndex: 10, ornamentType: "INVALID" } as unknown as PublicTreeWishDto;

    const result = buildDeterministicSlotMap3D([
      valid,
      duplicate,
      outOfRangeLow,
      outOfRangeHigh,
      malformed,
    ]);

    expect(result.entries).toHaveLength(150);
    expect(result.publishedCount).toBe(1);
    expect(result.ignoredCount).toBe(4);
    expect(result.entries[6]?.wish?.id).toBe(valid.id);
    expect(result.emptySlots).toHaveLength(149);
  });

  it("handles empty or nullish wish lists cleanly", () => {
    expect(buildDeterministicSlotMap3D([]).emptySlots).toHaveLength(150);
    expect(buildDeterministicSlotMap3D(null).emptySlots).toHaveLength(150);
    expect(buildDeterministicSlotMap3D(undefined).emptySlots).toHaveLength(150);
  });

  it("enforces demand rendering when reduced motion, offscreen, or hidden tab is active", () => {
    expect(
      resolveTree3DFrameloop({
        reducedMotion: false,
        isInViewport: true,
        isDocumentHidden: false,
      })
    ).toBe("always");

    expect(
      resolveTree3DFrameloop({
        reducedMotion: true,
        isInViewport: true,
        isDocumentHidden: false,
      })
    ).toBe("demand");

    expect(
      resolveTree3DFrameloop({
        reducedMotion: false,
        isInViewport: false,
        isDocumentHidden: false,
      })
    ).toBe("demand");

    expect(
      resolveTree3DFrameloop({
        reducedMotion: false,
        isInViewport: true,
        isDocumentHidden: true,
      })
    ).toBe("demand");
  });

  it("caps mobile DPR and adjusts camera framing responsively", () => {
    expect(resolveTree3DDpr(true)).toEqual([1, 1.5]);
    expect(resolveTree3DDpr(false)).toEqual([1, 2]);
    expect(resolveTree3DCamera(true).position[2]).toBeGreaterThan(
      resolveTree3DCamera(false).position[2]
    );
  });

  it("HomepageTree3DCanvas contains zero external CDN URLs, WASM, or eval", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/tree/HomepageTree3DCanvas.tsx"),
      "utf8"
    );
    expect(source).not.toMatch(/https?:\/\//);
    expect(source).not.toMatch(/eval\(|new Function/);
    expect(source).not.toMatch(/\.wasm|WebAssembly/);
    expect(source).toMatch(/webglcontextlost/);
    expect(source).toMatch(/\.dispose\(\)/);
  });

  it("builds 132 deterministic evergreen boughs, a valid 5-point star, and 14 bounded styled ornaments", () => {
    const boughs = buildDeterministicBoughSpecs();
    expect(boughs).toHaveLength(132);
    expect(boughs).toEqual(buildDeterministicBoughSpecs());

    const boughGeom = createFoliageBoughGeometry();
    expect(boughGeom.attributes.position?.count ?? 0).toBeGreaterThan(0);
    boughGeom.dispose();

    const starGeom = createFivePointStarGeometry();
    expect(starGeom.attributes.position?.count ?? 0).toBeGreaterThan(0);
    starGeom.dispose();

    const ribbonGeom = createPurpleRibbonGeometry();
    expect(ribbonGeom.attributes.position?.count ?? 0).toBeGreaterThan(0);
    ribbonGeom.dispose();

    for (const type of ORNAMENT_TYPES) {
      const geom = createStyledOrnamentGeometry(type);
      geom.computeBoundingSphere();
      const radius = geom.boundingSphere?.radius ?? 0;
      expect(radius).toBeGreaterThan(0);
      expect(radius).toBeLessThanOrEqual(ORNAMENT_BOUNDING_RADII[type] + 1e-6);
      geom.dispose();
    }

    const lights = buildFairyLightSpecs();
    expect(lights).toHaveLength(48);
    expect(lights).toEqual(buildFairyLightSpecs());

    const snow = buildAmbientSnowSeeds();
    expect(snow).toHaveLength(40);
    expect(snow).toEqual(buildAmbientSnowSeeds());
  });
});

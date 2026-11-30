/**
 * tree-slots.ts
 *
 * Phase 1 — Magnificat 2026 Christmas Tree Wish System
 * Deterministic 150-slot placement algorithm for the 3D & 2D Christmas Tree.
 *
 * SCOPE: Pure TypeScript geometry — no DB, no API, no UI, no randomness.
 *
 * COORDINATE SYSTEM & TREE DIMENSIONS (world-space Three.js units, meters):
 *   Right-handed Y-up coordinate system:
 *     x ∈ [-TREE_BASE_RADIUS, +TREE_BASE_RADIUS]  ([-1.45, +1.45], left → right)
 *     y ∈ [0, TREE_HEIGHT]                        ([0.00, 3.60], ground → apex)
 *     z ∈ [-TREE_BASE_RADIUS, +TREE_BASE_RADIUS]  ([-1.45, +1.45], back → front; +z faces viewer)
 *
 *   Foliage cone spans:
 *     FOLIAGE_BASE_Y = 0.30 (trunk / base skirt clearance)
 *     FOLIAGE_TOP_Y  = 3.55 (crown below apex star at y = 3.60)
 *     TREE_BASE_RADIUS = 1.45 (total base diameter = 2.90 world units)
 *     TREE_HEIGHT = 3.60 (total height = 3.60 world units; ~1.24:1 height:diameter)
 *
 * ORNAMENT BOUNDING RADII (world-space units, meters):
 *   Each radius represents the 3D spherical bounding radius of that ornament class
 *   in Three.js world space:
 *     Small  (0.05 = 10 cm diameter): BELL, SNOWFLAKE, HEART, BOW, STAR
 *     Medium (0.07 = 14 cm diameter): CLASSIC_BAUBLE, GIFT, MUG, CANDY_CANE, PINECONE
 *     Large  (0.09 = 18 cm diameter): ROCKING_HORSE, CMS_LOGO, CHOIR_WINDOW, MAGNIFICAT
 *
 *   Note on normalized vs world-space dimensions:
 *     Normalized coordinates (nx, ny, nz) are also exposed on each TreeSlot
 *     (nx = x / TREE_BASE_RADIUS, ny = y / TREE_HEIGHT, nz = z / TREE_BASE_RADIUS),
 *     but all collision and clock-exclusion distances are evaluated in world space
 *     so the 0.05 / 0.07 / 0.09 ornament radii and 0.03 clearance buffer represent
 *     physically realistic ornament sizes on a 3.60 m tree.
 *
 * PAIRWISE COLLISION RULE:
 *   For any two ornaments A and B at slots slotA and slotB:
 *     distance(slotA, slotB) > radius(A) + radius(B) + SPACING_BUFFER
 *   where SPACING_BUFFER = 0.03.
 *   Because any slot 1..150 can be assigned any of the 14 ornament types
 *   independently of wish ordering or moderation state, slot generation enforces
 *   the worst-case clearance using MAX_ORNAMENT_RADIUS = 0.09 for every slot:
 *     MIN_WORST_CASE_SPACING = 0.09 + 0.09 + 0.03 = 0.21
 *
 * CLOCK EXCLUSION VOLUME (nonzero 3D AABB in world space):
 *   Center: (cx: 0.0, cy: 2.40, cz: 0.50) — mid-upper-front of the tree
 *   Half-extents: halfWidth = 0.48, halfHeight = 0.22, halfDepth = 0.20
 *   (0.96 × 0.44 × 0.40 world-unit housing).
 *   Every slot must lie outside the Minkowski-expanded AABB:
 *     halfExtent + ornamentRadius + SPACING_BUFFER
 */

import {
  ORNAMENT_TYPES,
  TREE_WISH_MAX_CAPACITY,
  type OrnamentType,
} from "@/lib/validation/tree-wish-schemas";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface TreeSlot {
  /** 1-based slot index; unique within [1, 150]. */
  slotIndex: number;
  /** World-space x coordinate [-1.45, +1.45]. */
  x: number;
  /** World-space y coordinate [0.30, 3.60]. */
  y: number;
  /** World-space z coordinate [-1.45, +1.45]. */
  z: number;
  /** Normalized x coordinate (x / TREE_BASE_RADIUS) ∈ [-1, 1]. */
  nx: number;
  /** Normalized y coordinate (y / TREE_HEIGHT) ∈ [0, 1]. */
  ny: number;
  /** Normalized z coordinate (z / TREE_BASE_RADIUS) ∈ [-1, 1]. */
  nz: number;
  /** Branch angle in degrees [0, 360). */
  branchAngle: number;
  /** 1-based tier index (1 = base, 14 = apex). */
  tier: number;
  /** 1-based 2D fallback row (1 = apex row, 14 = base row). */
  row: number;
  /** 1-based 2D fallback column within the row. */
  col: number;
  /** Conservative worst-case ornament bounding radius (world units). */
  ornamentRadiusWorld: number;
}

export interface SlotValidationResult {
  valid: boolean;
  slotCount: number;
  minMeasuredDistance: number;
  requiredMinWorstCaseSpacing: number;
  clockExcludedCount: number;
  violations: string[];
}

export interface OrnamentAssignment {
  slotIndex: number;
  ornamentType: OrnamentType;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tree geometry & spacing constants (world space, meters)
// ─────────────────────────────────────────────────────────────────────────────

export const TOTAL_TREE_SLOTS = TREE_WISH_MAX_CAPACITY; // 150
export const NUM_TIERS = 14;
export const TREE_HEIGHT = 3.6;
export const FOLIAGE_BASE_Y = 0.3;
export const FOLIAGE_TOP_Y = 3.55;
export const TREE_BASE_RADIUS = 1.45;

export const SPACING_BUFFER = 0.03;

export const ORNAMENT_BOUNDING_RADII: Record<OrnamentType, number> = {
  // Small class (0.05)
  BELL: 0.05,
  SNOWFLAKE: 0.05,
  HEART: 0.05,
  BOW: 0.05,
  STAR: 0.05,
  // Medium class (0.07)
  CLASSIC_BAUBLE: 0.07,
  GIFT: 0.07,
  MUG: 0.07,
  CANDY_CANE: 0.07,
  PINECONE: 0.07,
  // Large class (0.09)
  ROCKING_HORSE: 0.09,
  CMS_LOGO: 0.09,
  CHOIR_WINDOW: 0.09,
  MAGNIFICAT: 0.09,
};

export const MAX_ORNAMENT_RADIUS = Math.max(
  ...ORNAMENT_TYPES.map((type) => ORNAMENT_BOUNDING_RADII[type])
); // 0.09

/**
 * Worst-case pairwise center-to-center distance required so ANY two ornament
 * types can occupy any two slots without collision:
 *   0.09 + 0.09 + 0.03 = 0.21
 */
export const MIN_WORST_CASE_SPACING =
  MAX_ORNAMENT_RADIUS * 2 + SPACING_BUFFER; // 0.21

// ─────────────────────────────────────────────────────────────────────────────
// Clock exclusion volume (nonzero 3D AABB in world space)
// ─────────────────────────────────────────────────────────────────────────────

export const CLOCK_EXCLUSION_VOLUME = {
  cx: 0.0,
  cy: 2.4,
  cz: 0.5,
  halfWidth: 0.48,
  halfHeight: 0.22,
  halfDepth: 0.2,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// Tier distribution (bottom → top, 14 tiers, sum = 150)
// ─────────────────────────────────────────────────────────────────────────────

const SLOTS_PER_TIER: readonly number[] = [
  21, 19, 18, 16, 15, 13, 11, 10, 8, 7, 5, 4, 2, 1,
];

if (SLOTS_PER_TIER.reduce((a, b) => a + b, 0) !== TOTAL_TREE_SLOTS) {
  throw new Error(
    `[tree-slots] SLOTS_PER_TIER sums to ${SLOTS_PER_TIER.reduce((a, b) => a + b, 0)}, expected ${TOTAL_TREE_SLOTS}`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Geometry helpers
// ─────────────────────────────────────────────────────────────────────────────

export function distance3D(
  a: Pick<TreeSlot, "x" | "y" | "z">,
  b: Pick<TreeSlot, "x" | "y" | "z">
): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function getRequiredPairSpacing(
  typeA: OrnamentType,
  typeB: OrnamentType
): number {
  return (
    ORNAMENT_BOUNDING_RADII[typeA] +
    ORNAMENT_BOUNDING_RADII[typeB] +
    SPACING_BUFFER
  );
}

/**
 * Returns true if a slot center (x, y, z) with the given ornament bounding
 * radius overlaps the nonzero clock AABB + clearance buffer.
 */
export function isInClockExclusionVolume(
  x: number,
  y: number,
  z: number,
  ornamentRadius: number = MAX_ORNAMENT_RADIUS
): boolean {
  const pad = ornamentRadius + SPACING_BUFFER;
  return (
    Math.abs(x - CLOCK_EXCLUSION_VOLUME.cx) <=
      CLOCK_EXCLUSION_VOLUME.halfWidth + pad &&
    Math.abs(y - CLOCK_EXCLUSION_VOLUME.cy) <=
      CLOCK_EXCLUSION_VOLUME.halfHeight + pad &&
    Math.abs(z - CLOCK_EXCLUSION_VOLUME.cz) <=
      CLOCK_EXCLUSION_VOLUME.halfDepth + pad
  );
}

/**
 * Returns the maximum horizontal cone radius at a given world-space height y.
 */
export function getConeRadiusAtY(y: number): number {
  if (y >= TREE_HEIGHT) return 0;
  if (y <= FOLIAGE_BASE_Y) return TREE_BASE_RADIUS;
  const t = (y - FOLIAGE_BASE_Y) / (FOLIAGE_TOP_Y - FOLIAGE_BASE_Y);
  return Math.max(0, TREE_BASE_RADIUS * (1 - Math.min(1, t) * 0.9));
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic slot generation
// ─────────────────────────────────────────────────────────────────────────────

const GOLDEN_OFFSET_DEG = 137.508;
const ANGLE_SAMPLES_PER_TIER = 720;

/**
 * Deterministically generates all 150 tree slots.
 * Pure function with zero randomness — repeated calls always yield identical output.
 */
export function generateTreeSlots(): TreeSlot[] {
  const slots: TreeSlot[] = [];
  let slotIndex = 1;

  for (let tierIdx = 0; tierIdx < NUM_TIERS; tierIdx++) {
    const tier = tierIdx + 1;
    const row = NUM_TIERS - tierIdx; // 1 = apex row, 14 = base row
    const count = SLOTS_PER_TIER[tierIdx]!;
    const t = tierIdx / (NUM_TIERS - 1);
    const isApex = count === 1 && tierIdx === NUM_TIERS - 1;

    if (isApex) {
      const y = TREE_HEIGHT;
      if (isInClockExclusionVolume(0, y, 0, MAX_ORNAMENT_RADIUS)) {
        throw new Error("[tree-slots] Apex slot overlaps clock exclusion volume.");
      }
      slots.push({
        slotIndex,
        x: 0,
        y,
        z: 0,
        nx: 0,
        ny: 1,
        nz: 0,
        branchAngle: 0,
        tier,
        row,
        col: 1,
        ornamentRadiusWorld: MAX_ORNAMENT_RADIUS,
      });
      slotIndex += 1;
      continue;
    }

    const y = FOLIAGE_BASE_Y + t * (FOLIAGE_TOP_Y - FOLIAGE_BASE_Y);
    const r = TREE_BASE_RADIUS * (1 - t * 0.9);
    const tierOffsetDeg = tierIdx * GOLDEN_OFFSET_DEG;

    const validCandidates: Array<{ angleDeg: number; x: number; z: number }> =
      [];

    for (let s = 0; s < ANGLE_SAMPLES_PER_TIER; s++) {
      const rawDeg = tierOffsetDeg + (s * 360) / ANGLE_SAMPLES_PER_TIER;
      const angleDeg = ((rawDeg % 360) + 360) % 360;
      const angleRad = (angleDeg * Math.PI) / 180;
      const x = r * Math.cos(angleRad);
      const z = r * Math.sin(angleRad);

      if (!isInClockExclusionVolume(x, y, z, MAX_ORNAMENT_RADIUS)) {
        validCandidates.push({ angleDeg, x, z });
      }
    }

    if (validCandidates.length < count) {
      throw new Error(
        `[tree-slots] Tier ${tier}: only ${validCandidates.length} valid angles outside clock volume, need ${count}.`
      );
    }

    const step = validCandidates.length / count;
    for (let k = 0; k < count; k++) {
      const candidate = validCandidates[Math.floor(k * step)]!;
      slots.push({
        slotIndex,
        x: candidate.x,
        y,
        z: candidate.z,
        nx: candidate.x / TREE_BASE_RADIUS,
        ny: y / TREE_HEIGHT,
        nz: candidate.z / TREE_BASE_RADIUS,
        branchAngle: candidate.angleDeg,
        tier,
        row,
        col: k + 1,
        ornamentRadiusWorld: MAX_ORNAMENT_RADIUS,
      });
      slotIndex += 1;
    }
  }

  if (slots.length !== TOTAL_TREE_SLOTS) {
    throw new Error(
      `[tree-slots] Expected ${TOTAL_TREE_SLOTS} slots, generated ${slots.length}.`
    );
  }

  return slots;
}

export const TREE_SLOTS: readonly TreeSlot[] = Object.freeze(
  generateTreeSlots()
);

export function getSlotByIndex(slotIndex: number): TreeSlot | undefined {
  if (
    !Number.isInteger(slotIndex) ||
    slotIndex < 1 ||
    slotIndex > TOTAL_TREE_SLOTS
  ) {
    return undefined;
  }
  return TREE_SLOTS[slotIndex - 1];
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates all 150 slots against worst-case ornament radius (0.09),
 * clearance buffer (0.03), nonzero clock AABB exclusion, tree bounds,
 * and unique consecutive 1..150 indexing.
 */
export function validateAllSlots(
  slots: readonly TreeSlot[] = TREE_SLOTS
): SlotValidationResult {
  const violations: string[] = [];

  if (slots.length !== TOTAL_TREE_SLOTS) {
    violations.push(
      `Slot count is ${slots.length}, expected ${TOTAL_TREE_SLOTS}.`
    );
  }

  const seenIndices = new Set<number>();
  for (const s of slots) {
    if (seenIndices.has(s.slotIndex)) {
      violations.push(`Duplicate slotIndex: ${s.slotIndex}`);
    }
    seenIndices.add(s.slotIndex);
  }
  for (let i = 1; i <= TOTAL_TREE_SLOTS; i++) {
    if (!seenIndices.has(i)) {
      violations.push(`Missing slotIndex: ${i}`);
    }
  }

  let clockExcludedCount = 0;

  for (const s of slots) {
    if (isInClockExclusionVolume(s.x, s.y, s.z, MAX_ORNAMENT_RADIUS)) {
      clockExcludedCount += 1;
      violations.push(
        `Slot ${s.slotIndex} at (${s.x.toFixed(3)}, ${s.y.toFixed(3)}, ${s.z.toFixed(3)}) overlaps clock exclusion volume.`
      );
    }

    if (s.y < FOLIAGE_BASE_Y || s.y > TREE_HEIGHT) {
      violations.push(
        `Slot ${s.slotIndex} has y=${s.y} outside [${FOLIAGE_BASE_Y}, ${TREE_HEIGHT}].`
      );
    }

    const radialDist = Math.hypot(s.x, s.z);
    const maxAllowedR = getConeRadiusAtY(s.y) + 1e-6;
    if (radialDist > maxAllowedR) {
      violations.push(
        `Slot ${s.slotIndex} radial distance ${radialDist.toFixed(4)} exceeds cone radius ${maxAllowedR.toFixed(4)} at y=${s.y.toFixed(3)}.`
      );
    }
  }

  let minMeasuredDistance = Infinity;

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i]!;
      const b = slots[j]!;
      const d = distance3D(a, b);
      if (d < minMeasuredDistance) {
        minMeasuredDistance = d;
      }
      if (d <= MIN_WORST_CASE_SPACING) {
        violations.push(
          `Slots ${a.slotIndex} and ${b.slotIndex} violate worst-case spacing: dist=${d.toFixed(4)} <= ${MIN_WORST_CASE_SPACING.toFixed(4)}.`
        );
      }
    }
  }

  return {
    valid: violations.length === 0,
    slotCount: slots.length,
    minMeasuredDistance,
    requiredMinWorstCaseSpacing: MIN_WORST_CASE_SPACING,
    clockExcludedCount,
    violations,
  };
}

/**
 * Validates a set of wish-to-slot assignments using each ornament's actual
 * bounding radius from ORNAMENT_BOUNDING_RADII and the 0.03 clearance buffer.
 */
export function validateAssignedWishes(
  assignments: readonly OrnamentAssignment[]
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];

  for (let i = 0; i < assignments.length; i++) {
    const itemA = assignments[i]!;
    const slotA = getSlotByIndex(itemA.slotIndex);
    if (!slotA) {
      violations.push(`Invalid slotIndex: ${itemA.slotIndex}`);
      continue;
    }
    const radiusA = ORNAMENT_BOUNDING_RADII[itemA.ornamentType];
    if (isInClockExclusionVolume(slotA.x, slotA.y, slotA.z, radiusA)) {
      violations.push(
        `Slot ${slotA.slotIndex} (${itemA.ornamentType}) overlaps clock exclusion volume.`
      );
    }

    for (let j = i + 1; j < assignments.length; j++) {
      const itemB = assignments[j]!;
      const slotB = getSlotByIndex(itemB.slotIndex);
      if (!slotB) continue;

      const d = distance3D(slotA, slotB);
      const required = getRequiredPairSpacing(
        itemA.ornamentType,
        itemB.ornamentType
      );
      if (d <= required) {
        violations.push(
          `Slots ${slotA.slotIndex} (${itemA.ornamentType}) and ${slotB.slotIndex} (${itemB.ornamentType}) violate pairwise spacing: dist=${d.toFixed(4)} <= ${required.toFixed(4)}.`
        );
      }
    }
  }

  return { valid: violations.length === 0, violations };
}

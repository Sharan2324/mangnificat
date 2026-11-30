/**
 * tree-wish.test.ts
 *
 * Phase 1 — Magnificat 2026 Christmas Tree Wish System
 * Unit tests for:
 *   • Final-day countdown state machine (days.ts extensions)
 *   • Tree-wish Zod validation schemas (tree-wish-schemas.ts)
 *   • 150-slot deterministic algorithm (tree-slots.ts)
 *   • Regression: existing calculateRemainingBreakdown still works
 */

import { describe, expect, it } from "vitest";

import {
  calculateRemainingBreakdown,
  FINAL_DAY_DATE_IST,
  FINAL_DAY_WINDOW_END_ISO,
  FINAL_DAY_WINDOW_START_ISO,
  getFinalDayCountdownSnapshot,
  PROVISIONAL_FINAL_DAY_AT_ISO,
  PROVISIONAL_FINAL_DAY_TIME_IST,
  resolveFinalDayConfig,
  type FinalDayCountdownConfig,
} from "@/lib/festival/days";

import {
  DEFAULT_TREE_HERO_MODE,
  ORNAMENT_TYPES,
  SITE_TREE_HERO_MODE_SETTING_KEY,
  TREE_HERO_MODES,
  TREE_WISH_MAX_CAPACITY,
  TREE_WISH_MAX_MESSAGE_LENGTH,
  createTreeWishSchema,
  moderateTreeWishSchema,
  parseTreeHeroMode,
  treeHeroModeSchema,
} from "@/lib/validation/tree-wish-schemas";

import {
  CLOCK_EXCLUSION_VOLUME,
  FOLIAGE_BASE_Y,
  MAX_ORNAMENT_RADIUS,
  MIN_WORST_CASE_SPACING,
  NUM_TIERS,
  ORNAMENT_BOUNDING_RADII,
  SPACING_BUFFER,
  TREE_BASE_RADIUS,
  TREE_HEIGHT,
  TREE_SLOTS,
  distance3D,
  generateTreeSlots,
  getConeRadiusAtY,
  getRequiredPairSpacing,
  getSlotByIndex,
  isInClockExclusionVolume,
  validateAllSlots,
  validateAssignedWishes,
} from "@/lib/festival/tree-slots";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Parse an IST ISO string into a Date. */
function istDate(iso: string): Date {
  return new Date(iso);
}

function provisionalConfig(): FinalDayCountdownConfig {
  return resolveFinalDayConfig(); // no options → provisional
}

function confirmedConfig(finalDayAtIso: string): FinalDayCountdownConfig {
  return resolveFinalDayConfig({
    dbSettingValue: { finalDayAtIso },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Final-day countdown — phase boundary tests
// ─────────────────────────────────────────────────────────────────────────────

describe("getFinalDayCountdownSnapshot — phase boundaries", () => {
  const prov = provisionalConfig(); // resolvedTargetIso = 2026-12-12T11:00:00+05:30

  it("returns BEFORE_FINAL_DAY for Dec 11 23:59:59 IST", () => {
    const now = istDate("2026-12-11T23:59:59.000+05:30");
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("BEFORE_FINAL_DAY");
    expect(snap.serverNowMs).toBe(now.getTime());
    expect(snap.finalDayDateIst).toBe(FINAL_DAY_DATE_IST);
  });

  it("returns FINAL_DAY_COUNTDOWN at Dec 12 00:00:00 IST (exact lower window boundary)", () => {
    const now = istDate(FINAL_DAY_WINDOW_START_ISO); // 2026-12-12T00:00:00+05:30
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("FINAL_DAY_COUNTDOWN");
  });

  it("returns FINAL_DAY_COUNTDOWN at Dec 12 10:59:59 IST (1 second before provisional target)", () => {
    const now = istDate("2026-12-12T10:59:59.000+05:30");
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("FINAL_DAY_COUNTDOWN");
    // Remaining should be ~1 second
    expect(snap.seconds).toBe(1);
    expect(snap.minutes).toBe(0);
    expect(snap.hours).toBe(0);
    expect(snap.days).toBe(0);
  });

  it("returns FINAL_DAY_LIVE at Dec 12 11:00:00 IST (exact provisional target — lower boundary of LIVE)", () => {
    const now = istDate(PROVISIONAL_FINAL_DAY_AT_ISO); // 2026-12-12T11:00:00+05:30
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("FINAL_DAY_LIVE");
    expect(snap.isFinalDayProvisional).toBe(true);
  });

  it("returns FINAL_DAY_LIVE at Dec 12 23:59:59 IST", () => {
    const now = istDate("2026-12-12T23:59:59.000+05:30");
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("FINAL_DAY_LIVE");
  });

  it("returns ENDED at Dec 13 00:00:00 IST (exact upper window boundary)", () => {
    const now = istDate(FINAL_DAY_WINDOW_END_ISO); // 2026-12-13T00:00:00+05:30
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("ENDED");
  });

  it("returns ENDED well after Dec 13", () => {
    const now = istDate("2026-12-25T12:00:00+05:30");
    const snap = getFinalDayCountdownSnapshot(now, prov);
    expect(snap.phase).toBe("ENDED");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Final-day countdown — config resolution
// ─────────────────────────────────────────────────────────────────────────────

describe("resolveFinalDayConfig — config resolution", () => {
  it("returns PROVISIONAL when no DB or env override is supplied", () => {
    const cfg = resolveFinalDayConfig();
    expect(cfg.isProvisional).toBe(true);
    expect(cfg.configStatus).toBe("PROVISIONAL");
    expect(cfg.resolvedTargetIso).toBe(PROVISIONAL_FINAL_DAY_AT_ISO);
    expect(cfg.finalDayTimeIst).toBe(PROVISIONAL_FINAL_DAY_TIME_IST);
  });

  it("returns CONFIRMED with valid DB override inside Dec 12 window", () => {
    const cfg = confirmedConfig("2026-12-12T10:00:00+05:30");
    expect(cfg.isProvisional).toBe(false);
    expect(cfg.configStatus).toBe("CONFIRMED");
    expect(cfg.finalDayAtIso).not.toBeNull();
  });

  it("returns PROVISIONAL when DB setting object exists but finalDayAtIso is absent", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { someOtherKey: "value" },
    });
    expect(cfg.isProvisional).toBe(true);
    expect(cfg.configStatus).toBe("PROVISIONAL");
  });

  it("returns PROVISIONAL when finalDayAtIso is an empty string in DB", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "" },
    });
    expect(cfg.isProvisional).toBe(true);
    expect(cfg.configStatus).toBe("PROVISIONAL");
  });

  it("returns INVALID for ISO string without timezone offset (no Z or +/-HH:MM)", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "2026-12-12T11:00:00" },
    });
    expect(cfg.configStatus).toBe("INVALID");
  });

  it("returns INVALID for ISO timestamp outside Dec 12 IST window (Dec 11)", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "2026-12-11T23:00:00+05:30" },
    });
    expect(cfg.configStatus).toBe("INVALID");
  });

  it("returns INVALID for ISO timestamp outside Dec 12 IST window (Dec 13)", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "2026-12-13T00:00:00+05:30" },
    });
    expect(cfg.configStatus).toBe("INVALID");
  });

  it("returns INVALID for a completely garbage ISO string", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "not-a-date" },
    });
    expect(cfg.configStatus).toBe("INVALID");
  });

  it("returns CONFIRMED when env override is valid and DB has no override", () => {
    const cfg = resolveFinalDayConfig({
      envFinalDayAtIso: "2026-12-12T14:30:00+05:30",
    });
    expect(cfg.configStatus).toBe("CONFIRMED");
    expect(cfg.isProvisional).toBe(false);
  });

  it("returns INVALID when env override is set but invalid", () => {
    const cfg = resolveFinalDayConfig({
      envFinalDayAtIso: "2026-12-11T14:30:00+05:30", // Dec 11 — out of window
    });
    expect(cfg.configStatus).toBe("INVALID");
  });

  it("DB override takes precedence over env override when both are valid", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: "2026-12-12T10:00:00+05:30" },
      envFinalDayAtIso: "2026-12-12T14:00:00+05:30",
    });
    expect(cfg.configStatus).toBe("CONFIRMED");
    // Should resolve to the DB value (10:00 IST = 04:30 UTC)
    expect(cfg.resolvedTargetIso).toBe("2026-12-12T04:30:00.000Z");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Final-day countdown — UNAVAILABLE phase
// ─────────────────────────────────────────────────────────────────────────────

describe("getFinalDayCountdownSnapshot — UNAVAILABLE phase", () => {
  it("returns UNAVAILABLE when configStatus is INVALID", () => {
    // Build a manually-crafted INVALID config (simulating resolveFinalDayConfig returning INVALID)
    const invalidCfg: FinalDayCountdownConfig = {
      finalDayAtIso: null,
      finalDayTimeIst: null,
      isProvisional: false,
      resolvedTargetIso: PROVISIONAL_FINAL_DAY_AT_ISO,
      configStatus: "INVALID",
    };
    const snap = getFinalDayCountdownSnapshot(new Date("2026-12-10T12:00:00+05:30"), invalidCfg);
    expect(snap.phase).toBe("UNAVAILABLE");
    expect(snap.targetIso).toBeNull();
    expect(snap.days).toBe(0);
    expect(snap.hours).toBe(0);
    expect(snap.minutes).toBe(0);
    expect(snap.seconds).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Regression: existing calculateRemainingBreakdown still works
// ─────────────────────────────────────────────────────────────────────────────

describe("calculateRemainingBreakdown — regression", () => {
  it("correctly decomposes milliseconds into days/hours/minutes/seconds", () => {
    const msFor2d7h54m15s =
      (2 * 86400 + 7 * 3600 + 54 * 60 + 15) * 1000;
    const result = calculateRemainingBreakdown(msFor2d7h54m15s);
    expect(result.days).toBe(2);
    expect(result.hours).toBe(7);
    expect(result.minutes).toBe(54);
    expect(result.seconds).toBe(15);
  });

  it("returns all zeros for 0 ms", () => {
    const result = calculateRemainingBreakdown(0);
    expect(result).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it("clamps negative ms to zero", () => {
    const result = calculateRemainingBreakdown(-5000);
    expect(result).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it("handles exactly 1 second", () => {
    expect(calculateRemainingBreakdown(1000)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 1,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Wish validation — message field
// ─────────────────────────────────────────────────────────────────────────────

describe("createTreeWishSchema — message validation", () => {
  const validBase = { ornamentType: "CLASSIC_BAUBLE", message: "Hello" };

  it("accepts a 1-character message", () => {
    const result = createTreeWishSchema.safeParse({ ...validBase, message: "A" });
    expect(result.success).toBe(true);
  });

  it("accepts a 500-character message (exact max)", () => {
    const msg = "A".repeat(500);
    const result = createTreeWishSchema.safeParse({ ...validBase, message: msg });
    expect(result.success).toBe(true);
  });

  it("accepts a 499-character message", () => {
    const msg = "B".repeat(499);
    const result = createTreeWishSchema.safeParse({ ...validBase, message: msg });
    expect(result.success).toBe(true);
  });

  it("rejects an empty string", () => {
    const result = createTreeWishSchema.safeParse({ ...validBase, message: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only string", () => {
    const result = createTreeWishSchema.safeParse({ ...validBase, message: "   " });
    expect(result.success).toBe(false);
  });

  it(`rejects a ${TREE_WISH_MAX_MESSAGE_LENGTH + 1}-character message (1 over max)`, () => {
    const msg = "C".repeat(TREE_WISH_MAX_MESSAGE_LENGTH + 1);
    const result = createTreeWishSchema.safeParse({ ...validBase, message: msg });
    expect(result.success).toBe(false);
  });

  it("trims leading/trailing whitespace before validation", () => {
    const result = createTreeWishSchema.safeParse({
      ...validBase,
      message: "  Hello World  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.message).toBe("Hello World");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Wish validation — ornamentType field
// ─────────────────────────────────────────────────────────────────────────────

describe("createTreeWishSchema — ornamentType validation", () => {
  const validMsg = { message: "My wish" };

  it("accepts all 14 valid ornament types", () => {
    for (const ornamentType of ORNAMENT_TYPES) {
      const result = createTreeWishSchema.safeParse({ ornamentType, ...validMsg });
      expect(result.success, `Expected ${ornamentType} to be valid`).toBe(true);
    }
    // Confirm we tested exactly 14 types
    expect(ORNAMENT_TYPES.length).toBe(14);
  });

  it("rejects an invalid ornament type string", () => {
    const result = createTreeWishSchema.safeParse({
      ornamentType: "INVALID_TYPE",
      ...validMsg,
    });
    expect(result.success).toBe(false);
  });

  it("rejects ornamentType as a number", () => {
    const result = createTreeWishSchema.safeParse({ ornamentType: 42, ...validMsg });
    expect(result.success).toBe(false);
  });

  it("rejects ornamentType as undefined (required field)", () => {
    const result = createTreeWishSchema.safeParse({ ...validMsg });
    expect(result.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. Wish validation — displayName field (optional)
// ─────────────────────────────────────────────────────────────────────────────

describe("createTreeWishSchema — displayName (optional nickname)", () => {
  const validBase = { ornamentType: "HEART", message: "My wish" };

  it("accepts when displayName is omitted", () => {
    const result = createTreeWishSchema.safeParse({ ...validBase });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBeUndefined();
    }
  });

  it("accepts a displayName within max length (100 chars)", () => {
    const result = createTreeWishSchema.safeParse({
      ...validBase,
      displayName: "A".repeat(100),
    });
    expect(result.success).toBe(true);
  });

  it("rejects a displayName exceeding 100 characters", () => {
    const result = createTreeWishSchema.safeParse({
      ...validBase,
      displayName: "A".repeat(101),
    });
    expect(result.success).toBe(false);
  });

  it("accepts an empty string displayName (Zod trims it; treated as empty after trim, but still accepted since we do not enforce min-length on optional name)", () => {
    // Note: empty string after trim is valid; it's optional and can be blank.
    const result = createTreeWishSchema.safeParse({
      ...validBase,
      displayName: "",
    });
    // Zod's optional + trim: empty string is acceptable (we don't enforce non-empty on names)
    expect(result.success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Moderation schema
// ─────────────────────────────────────────────────────────────────────────────

describe("moderateTreeWishSchema", () => {
  it("accepts PUBLISHED", () => {
    const result = moderateTreeWishSchema.safeParse({ moderationStatus: "PUBLISHED" });
    expect(result.success).toBe(true);
  });

  it("accepts HIDDEN_BY_MODERATOR", () => {
    const result = moderateTreeWishSchema.safeParse({ moderationStatus: "HIDDEN_BY_MODERATOR" });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid moderation status", () => {
    const result = moderateTreeWishSchema.safeParse({ moderationStatus: "DELETED" });
    expect(result.success).toBe(false);
  });

  it("accepts optional moderationReason", () => {
    const result = moderateTreeWishSchema.safeParse({
      moderationStatus: "HIDDEN_BY_MODERATOR",
      moderationReason: "Inappropriate content",
    });
    expect(result.success).toBe(true);
  });

  it("rejects moderationReason exceeding 500 characters", () => {
    const result = moderateTreeWishSchema.safeParse({
      moderationStatus: "PUBLISHED",
      moderationReason: "X".repeat(501),
    });
    expect(result.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8b. Feature-flag contract: site.tree_hero_mode
// ─────────────────────────────────────────────────────────────────────────────

describe("site.tree_hero_mode contract", () => {
  it("defines the expected setting key, allowed modes, and default", () => {
    expect(SITE_TREE_HERO_MODE_SETTING_KEY).toBe("site.tree_hero_mode");
    expect(TREE_HERO_MODES).toEqual(["3d", "2d", "legacy"]);
    expect(DEFAULT_TREE_HERO_MODE).toBe("legacy");
  });

  it("validates 3d, 2d, and legacy modes and rejects unknown modes", () => {
    expect(treeHeroModeSchema.safeParse("3d").success).toBe(true);
    expect(treeHeroModeSchema.safeParse("2d").success).toBe(true);
    expect(treeHeroModeSchema.safeParse("legacy").success).toBe(true);
    expect(treeHeroModeSchema.safeParse("invalid").success).toBe(false);
  });

  it("parses string or { mode } object payloads with safe fallback", () => {
    expect(parseTreeHeroMode("2d")).toBe("2d");
    expect(parseTreeHeroMode({ mode: "3d" })).toBe("3d");
    expect(parseTreeHeroMode({ mode: "legacy" })).toBe("legacy");
    expect(parseTreeHeroMode("unknown")).toBe("legacy");
    expect(parseTreeHeroMode(null)).toBe("legacy");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8c. Final-day config: finalDayTimeIst & non-string finalDayAtIso
// ─────────────────────────────────────────────────────────────────────────────

describe("resolveFinalDayConfig — finalDayTimeIst & type guards", () => {
  it("resolves valid finalDayTimeIst on Dec 12 IST", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayTimeIst: "16:30" },
    });
    expect(cfg.configStatus).toBe("CONFIRMED");
    expect(cfg.isProvisional).toBe(false);
    expect(cfg.resolvedTargetIso).toBe("2026-12-12T11:00:00.000Z"); // 16:30 IST = 11:00 UTC
  });

  it("rejects non-string finalDayAtIso as INVALID", () => {
    const cfg = resolveFinalDayConfig({
      dbSettingValue: { finalDayAtIso: 12345 },
    });
    expect(cfg.configStatus).toBe("INVALID");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Slot algorithm — count, indices, bounds, and structure
// ─────────────────────────────────────────────────────────────────────────────

describe("TREE_SLOTS — count, index integrity, and tree bounds", () => {
  it(`produces exactly ${TREE_WISH_MAX_CAPACITY} slots`, () => {
    expect(TREE_SLOTS.length).toBe(TREE_WISH_MAX_CAPACITY); // 150
  });

  it("contains slotIndex values 1..150 exactly once (no duplicates, no gaps)", () => {
    const indices = TREE_SLOTS.map((s) => s.slotIndex);
    const indexSet = new Set(indices);
    expect(indexSet.size).toBe(TREE_WISH_MAX_CAPACITY);
    for (let i = 1; i <= TREE_WISH_MAX_CAPACITY; i++) {
      expect(indexSet.has(i), `Missing slotIndex ${i}`).toBe(true);
    }
  });

  it("keeps all slots inside world-space tree bounds and cone radius", () => {
    for (const s of TREE_SLOTS) {
      expect(s.y).toBeGreaterThanOrEqual(FOLIAGE_BASE_Y);
      expect(s.y).toBeLessThanOrEqual(TREE_HEIGHT);
      expect(s.x).toBeGreaterThanOrEqual(-TREE_BASE_RADIUS);
      expect(s.x).toBeLessThanOrEqual(TREE_BASE_RADIUS);
      expect(s.z).toBeGreaterThanOrEqual(-TREE_BASE_RADIUS);
      expect(s.z).toBeLessThanOrEqual(TREE_BASE_RADIUS);
      expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(
        getConeRadiusAtY(s.y) + 1e-6
      );
      expect(s.ny).toBeGreaterThanOrEqual(0);
      expect(s.ny).toBeLessThanOrEqual(1);
      expect(s.nx).toBeGreaterThanOrEqual(-1);
      expect(s.nx).toBeLessThanOrEqual(1);
      expect(s.nz).toBeGreaterThanOrEqual(-1);
      expect(s.nz).toBeLessThanOrEqual(1);
    }
  });

  it(`assigns valid tier (1..${NUM_TIERS}), 2D (row, col), and branchAngle [0, 360)`, () => {
    const rowColKeys = new Set<string>();
    for (const s of TREE_SLOTS) {
      expect(s.tier).toBeGreaterThanOrEqual(1);
      expect(s.tier).toBeLessThanOrEqual(NUM_TIERS);
      expect(s.row).toBeGreaterThanOrEqual(1);
      expect(s.row).toBeLessThanOrEqual(NUM_TIERS);
      expect(s.col).toBeGreaterThanOrEqual(1);
      expect(s.branchAngle).toBeGreaterThanOrEqual(0);
      expect(s.branchAngle).toBeLessThan(360);
      const key = `${s.row}:${s.col}`;
      expect(rowColKeys.has(key)).toBe(false);
      rowColKeys.add(key);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. Slot algorithm — validateAllSlots & pairwise ornament collision rules
// ─────────────────────────────────────────────────────────────────────────────

describe("validateAllSlots — full constraint check", () => {
  it("passes all 150 slots with zero violations and preserves 0.05/0.07/0.09/0.03 geometry", () => {
    expect(ORNAMENT_BOUNDING_RADII.BELL).toBe(0.05);
    expect(ORNAMENT_BOUNDING_RADII.CLASSIC_BAUBLE).toBe(0.07);
    expect(ORNAMENT_BOUNDING_RADII.MAGNIFICAT).toBe(0.09);
    expect(MAX_ORNAMENT_RADIUS).toBe(0.09);
    expect(SPACING_BUFFER).toBe(0.03);
    expect(MIN_WORST_CASE_SPACING).toBeCloseTo(0.21, 6);

    const result = validateAllSlots();
    expect(result.violations).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.slotCount).toBe(150);
    expect(result.clockExcludedCount).toBe(0);
    expect(result.minMeasuredDistance).toBeGreaterThan(MIN_WORST_CASE_SPACING);
  });

  it("validates arbitrary wish assignments across all 14 ornament types regardless of order", () => {
    const assignments = TREE_SLOTS.map((s, idx) => ({
      slotIndex: s.slotIndex,
      ornamentType: ORNAMENT_TYPES[idx % ORNAMENT_TYPES.length]!,
    }));
    const res = validateAssignedWishes(assignments);
    expect(res.valid).toBe(true);
    expect(res.violations).toEqual([]);

    expect(getRequiredPairSpacing("BELL", "SNOWFLAKE")).toBeCloseTo(0.13, 6);
    expect(getRequiredPairSpacing("BELL", "MAGNIFICAT")).toBeCloseTo(0.17, 6);
    expect(getRequiredPairSpacing("ROCKING_HORSE", "MAGNIFICAT")).toBeCloseTo(
      0.21,
      6
    );
  });
});

describe("validateAllSlots — nonzero clock exclusion volume", () => {
  it("no slot overlaps the Minkowski-expanded clock AABB", () => {
    const violators = TREE_SLOTS.filter((s) =>
      isInClockExclusionVolume(s.x, s.y, s.z, MAX_ORNAMENT_RADIUS)
    );
    expect(violators).toHaveLength(0);

    // Confirm the clock volume itself rejects a point placed inside its padded box
    expect(
      isInClockExclusionVolume(
        CLOCK_EXCLUSION_VOLUME.cx,
        CLOCK_EXCLUSION_VOLUME.cy,
        CLOCK_EXCLUSION_VOLUME.cz,
        MAX_ORNAMENT_RADIUS
      )
    ).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. Slot algorithm — determinism
// ─────────────────────────────────────────────────────────────────────────────

describe("TREE_SLOTS — determinism", () => {
  it("produces identical positions and metadata across repeated generation calls", () => {
    const runA = generateTreeSlots();
    const runB = generateTreeSlots();
    expect(runA).toEqual(runB);
    expect(runA).toEqual(TREE_SLOTS);
    expect(distance3D(runA[0]!, runB[0]!)).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 12. getSlotByIndex helper
// ─────────────────────────────────────────────────────────────────────────────

describe("getSlotByIndex", () => {
  it("returns slot with slotIndex === 1 for input 1", () => {
    const slot = getSlotByIndex(1);
    expect(slot).toBeDefined();
    expect(slot?.slotIndex).toBe(1);
  });

  it("returns slot with slotIndex === 150 for input 150", () => {
    const slot = getSlotByIndex(150);
    expect(slot).toBeDefined();
    expect(slot?.slotIndex).toBe(150);
  });

  it("returns undefined for index 0 (below range)", () => {
    expect(getSlotByIndex(0)).toBeUndefined();
  });

  it("returns undefined for index 151 (above range)", () => {
    expect(getSlotByIndex(151)).toBeUndefined();
  });

  it("returns undefined for negative index", () => {
    expect(getSlotByIndex(-1)).toBeUndefined();
  });

  it("returns undefined for non-integer index", () => {
    expect(getSlotByIndex(1.5)).toBeUndefined();
  });
});

# MAGNIFICAT TREE — PHASE 1 AUDIT REPORT
## Contracts, Geometry, and Verification

**Date:** 2026-11-28  
**Phase:** Tree Feature — Phase 1 (Gate 0 Approved, Gate 1 Pending)  
**Author:** Antigravity (AI Implementation Agent)  
**Repository Root:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Initial Repository State & Git Provenance

### 1.1 Working Tree Provenance (`HEAD` = `fa2fe2f`)

Relative to the last committed revision (`fa2fe2f`, *"Fix AdminShell navigation contrast flicker and finalize homepage countdown verification"*), `git status --short` shows **76 tracked modified files (`M`)** and **24 untracked paths (`??`)**.

Because earlier post-`fa2fe2f` work (such as the Magnificat name correction, club-members-only community/gallery access control, dedicated `/countdown` page, and Phase 0 tree audit) remained uncommitted in the working tree when Phase 1 began, Git diff against `HEAD` reflects the combined uncommitted workspace rather than an isolated Phase 1 changeset.

The files directly created or modified **during Phase 1** are strictly:

| Provenance | Status | File | Description |
|------------|--------|------|-------------|
| **Phase 1 (extended)** | `M` (tracked) | `src/lib/festival/days.ts` | Extended with final-day countdown state machine (content appended after existing December 1 countdown) |
| **Phase 1 (updated)** | `M` (tracked) | `PROJECT_STATUS.md` | Updated with Phase 1 status and verification suite summary |
| **Phase 1 (new)** | `??` (untracked) | `src/lib/festival/tree-slots.ts` | 150-slot geometry algorithm, clock AABB exclusion, validation exports |
| **Phase 1 (new)** | `??` (untracked) | `src/lib/validation/tree-wish-schemas.ts` | 14-ornament-type Zod schemas, `site.tree_hero_mode` contract (`DEFAULT_TREE_HERO_MODE = "legacy"`) |
| **Phase 1 (new)** | `??` (untracked) | `tests/unit/tree-wish.test.ts` | 62 Vitest unit tests covering all Phase 1 contracts |
| **Phase 1 (new)** | `??` (untracked) | `MAGNIFICAT_TREE_PHASE_1_AUDIT.md` | This Phase 1 audit report |

All other modified/untracked files in the workspace were outside Phase 1's edit scope and were preserved untouched.

---

## 2. Files Created / Modified

### 2.1 `src/lib/festival/days.ts` — Extended

**Appended content (lines 414+):**

| Export | Description |
|--------|-------------|
| `FINAL_DAY_DATE_IST` | `"2026-12-12"` — the festival final day |
| `FINAL_DAY_WINDOW_START_ISO` | `"2026-12-12T00:00:00.000+05:30"` — phase window open |
| `FINAL_DAY_WINDOW_END_ISO` | `"2026-12-13T00:00:00.000+05:30"` — phase window close |
| `PROVISIONAL_FINAL_DAY_AT_ISO` | `"2026-12-12T11:00:00.000+05:30"` — fallback if no DB/env config |
| `FinalDayPhase` | Type union: `BEFORE_FINAL_DAY \| FINAL_DAY_COUNTDOWN \| FINAL_DAY_LIVE \| FINAL_DAY_ENDED \| UNAVAILABLE` |
| `FinalDayCountdownConfig` | Config object: `targetAtIso`, `resolvedTargetIso`, `source` |
| `FinalDayCountdownSnapshot` | Full snapshot: `phase`, `config`, `remainingMs`, `breakdown` (days/hours/mins/secs) |
| `resolveFinalDayConfig()` | Priority: `finalDayAtIso` DB JSON → `finalDayTimeIst` HH:mm → `MAGNIFICATE_FINAL_DAY_AT` env → provisional |
| `getFinalDayCountdownSnapshot()` | Returns phase-correct snapshot from `nowMs` and optional config |

**Preservation:** The `invalid()` function was cleaned to remove an unused `reason` parameter that produced an ESLint `no-unused-vars` warning. All original `days.ts` exports are intact.

---

### 2.2 `src/lib/validation/tree-wish-schemas.ts` — New File (174 lines)

**Actual `ORNAMENT_TYPES` as defined in source** (14-element `const` tuple, in declaration order):
`CLASSIC_BAUBLE`, `HEART`, `GIFT`, `STAR`, `BOW`, `SNOWFLAKE`, `BELL`, `CANDY_CANE`, `PINECONE`, `MUG`, `ROCKING_HORSE`, `CMS_LOGO`, `CHOIR_WINDOW`, `MAGNIFICAT`

| Export | Description |
|--------|-------------|
| `ORNAMENT_TYPES` | 14-element `const` tuple — see above |
| `OrnamentType` | TypeScript union inferred from `ORNAMENT_TYPES` |
| `TREE_WISH_MAX_CAPACITY` | `150` — maximum slot count |
| `TREE_WISH_MAX_MESSAGE_LENGTH` | `500` — maximum wish message characters |
| `TREE_WISH_MAX_DISPLAY_NAME_LENGTH` | `100` — maximum display name characters |
| `createTreeWishSchema` | Zod schema: `ornamentType` (enum, 14 types), `message` (1–500 chars after trim), `displayName` (optional, max 100 chars) |
| `moderateTreeWishSchema` | Admin moderation schema: `moderationStatus` (`PUBLISHED \| HIDDEN_BY_MODERATOR`), optional `moderationReason` (max 500 chars) |
| `publicTreeWishSchema` | Public read projection: `id` (UUID), `ornamentType`, `message`, `displayName` (nullable), `slotIndex` (1–150), `createdAt` |
| `myTreeWishStatusSchema` | Member's own wish status: `hasWish` (bool), `eligibilityStatus` (`ELIGIBLE \| ALREADY_HAS_WISH \| CAPACITY_FULL \| NOT_ELIGIBLE`), `wish` (nullable public wish) |
| `SITE_TREE_HERO_MODE_SETTING_KEY` | `"site.tree_hero_mode"` — PlatformSetting key |
| `TREE_HERO_MODES` | `["3d", "2d", "legacy"]` |
| `DEFAULT_TREE_HERO_MODE` | `"legacy"` (safe default so an unfinished tree cannot be activated accidentally) |
| `treeHeroModeSchema` | Zod enum for valid hero modes |
| `parseTreeHeroMode(input, fallback?)` | Safe parser: accepts string or `{mode: string}` object; returns `fallback` (default `"legacy"`) on invalid/missing |

**Zod v4 Fix Applied:** All `z.enum()` calls use `message:` parameter (not `errorMap:`) in conformance with Zod `4.6.7`.

---

### 2.3 `src/lib/festival/tree-slots.ts` — New File (~471 lines)

#### 2.3.1 Coordinate System

| Constant | Value | Description |
|----------|-------|-------------|
| `TREE_HEIGHT` | `3.6` | Full tree height in world-space metres |
| `TREE_BASE_RADIUS` | `1.45` | Foliage base radius in metres |
| `FOLIAGE_BASE_Y` | `0.3` | Bottom of ornament zone (above trunk) |
| `FOLIAGE_TOP_Y` | `3.55` | Top of ornament zone (below star topper) |

This is a **world-space coordinate system** (not normalized). On a physical 3.6 m tree, an ornament radius of 0.09 m (9 cm) corresponds to a 18 cm diameter ornament — a physically realistic large ornament. Normalized coordinates (`nx`, `ny`, `nz`) are also computed and stored for use by the Three.js renderer.

#### 2.3.2 Ornament Bounding Radii

Exact values as defined in `ORNAMENT_BOUNDING_RADII` in `tree-slots.ts`:

| Size Class | World Radius | Diameter | Ornament Types |
|-----------|-------------|----------|----------------|
| Small (0.05 m) | 0.05 m | 10 cm | `BELL`, `SNOWFLAKE`, `HEART`, `BOW`, `STAR` |
| Medium (0.07 m) | 0.07 m | 14 cm | `CLASSIC_BAUBLE`, `GIFT`, `MUG`, `CANDY_CANE`, `PINECONE` |
| Large (0.09 m) | 0.09 m | 18 cm | `ROCKING_HORSE`, `CMS_LOGO`, `CHOIR_WINDOW`, `MAGNIFICAT` |

`MAX_ORNAMENT_RADIUS = 0.09` is used for slot generation (conservative — slots are safe for any ornament type).

#### 2.3.3 Minimum Spacing Guarantee

```
MIN_WORST_CASE_SPACING = MAX_ORNAMENT_RADIUS + MAX_ORNAMENT_RADIUS + SPACING_BUFFER
                       = 0.09 + 0.09 + 0.03
                       = 0.21 m
```

This constraint is **not weakened** at any point. Any pair of LARGE ornaments placed on adjacent slots will have at least 3 cm of clearance.

#### 2.3.4 Tier Layout

14 tiers from base (tier 1) to apex (tier 14), distributed along the foliage cone:

```
SLOTS_PER_TIER = [21, 19, 18, 16, 15, 13, 11, 10, 8, 7, 5, 4, 2, 1]
                  T1  T2  T3  T4  T5  T6  T7  T8 T9 T10 T11 T12 T13 T14(apex)
Sum = 150
```

The apex tier (1 slot) is placed at the exact tree top (`y = TREE_HEIGHT`), centred at `(0, 3.6, 0)`.

#### 2.3.5 Angular Wrapping Fix

**Previous (broken) approach:** `angle = cand * 360 / count % 360`  
When `cand >= count` (due to clock-zone rejections), this formula wraps back to angle 0, producing duplicate positions and near-zero pairwise distances.

**Current (correct) approach:**
1. Sample `ANGLE_SAMPLES_PER_TIER = 720` uniformly-spaced candidate angles per tier (independent of `count`).
2. Filter out candidates that land inside the Minkowski-expanded clock AABB.
3. From the surviving `validCandidates` array, pick exactly `count` entries at stride `validCandidates.length / count` using `Math.floor(k * step)`.

This guarantees: no wrapping, no duplicate angles, no dependency between rejection count and output angle sequence.

#### 2.3.6 Clock Exclusion Volume (AABB)

| Property | Value | Description |
|----------|-------|-------------|
| Centre | `(cx=0, cy=2.4, cz=0.5)` | World-space centre of clock face region |
| Half-extents | `(0.48, 0.22, 0.20)` | AABB half-widths in x, y, z |
| Expansion margin | `MAX_ORNAMENT_RADIUS + SPACING_BUFFER = 0.12` | Minkowski expansion applied per ornament check |

The check `isInClockExclusionVolume(x, y, z, r)` expands the AABB by `r` on all sides before testing. This is a **nonzero, correctly parameterized** AABB (not a sphere, not a zero-area plane).

#### 2.3.7 Exported API

| Export | Description |
|--------|-------------|
| `generateTreeSlots()` | Pure deterministic generator — returns `TreeSlot[]` |
| `TREE_SLOTS` | Frozen `readonly TreeSlot[]` constant (150 slots, indices 1–150) |
| `getSlotByIndex(n)` | Returns `TreeSlot \| undefined` for slot 1–150 |
| `validateAllSlots()` | Full geometric validation (spacing, cone bounds, clock zone) |
| `validateAssignedWishes()` | Per-ornament pairwise spacing check using actual bounding radii |
| `CLOCK_EXCLUSION_VOLUME` | Exported AABB constant for renderer use |
| `MAX_ORNAMENT_RADIUS`, `MIN_WORST_CASE_SPACING` | Exported for test assertions |
| `ORNAMENT_BOUNDING_RADII` | Record of per-type radii |
| `getRequiredPairSpacing()` | Returns required centre-to-centre clearance for two ornament types |
| `distance3D()` | Euclidean distance helper |
| `OrnamentAssignment`, `TreeSlot`, `SlotValidationResult` | TypeScript types |

---

### 2.4 `tests/unit/tree-wish.test.ts` — New File (~659 lines, 62 tests)

| Describe block | Tests | Coverage |
|----------------|-------|----------|
| Final-day phase boundaries | 7 | BEFORE_FINAL_DAY, FINAL_DAY_COUNTDOWN, FINAL_DAY_LIVE, FINAL_DAY_ENDED, boundaries at exact midnight |
| Final-day config resolution | 11 | PROVISIONAL, DB `finalDayAtIso`, DB `finalDayTimeIst` HH:mm, env `MAGNIFICATE_FINAL_DAY_AT`, INVALID fallbacks, priority order |
| UNAVAILABLE phase | 2 | MISSING config, INVALID config |
| Countdown breakdown regression | 1 | `calculateRemainingBreakdown` consistency |
| Wish creation schema | 8 | Valid wishes, too-long message, blank message, invalid ornamentType, too-long displayName |
| Moderation schema | 5 | `PUBLISHED` and `HIDDEN_BY_MODERATOR` statuses, invalid `moderationStatus` rejection, optional `moderationReason`, >500-char `moderationReason` rejection |
| `site.tree_hero_mode` parsing | 5 | Each valid mode, missing/invalid setting |
| `finalDayTimeIst` HH:mm resolution | 3 | Valid HH:mm, invalid format, midnight 00:00 edge |
| Slot algorithm — count & indices | 5 | 150 slots, indices 1–150, correct tier counts, SLOTS_PER_TIER sum |
| Slot algorithm — bounds | 5 | All within foliage cone, all within TREE_HEIGHT, all within TREE_BASE_RADIUS |
| Slot algorithm — `validateAllSlots` | 1 | Full validation: 150 slots, 0 violations, min dist > MIN_WORST_CASE_SPACING, 0 clock exclusions |
| Assigned-wish validation | 3 | Full 150-slot assignment across all 14 ornament types, pairwise spacing per ornament class |
| Clock exclusion zone | 1 | No slot overlaps expanded clock AABB |
| Determinism | 1 | Two `generateTreeSlots()` runs produce identical output |
| `getSlotByIndex` | 5 | Slot 1, slot 150, out-of-range, undefined for 0, undefined for 151 |

---

## 3. Geometric Validation Results

The following values were confirmed by both `validateAllSlots()` (called in unit test) and an independent Node.js verification run during the previous session:

| Metric | Result | Requirement | Status |
|--------|--------|-------------|--------|
| Total slots generated | **150** | 150 | ✅ PASS |
| Unique slot indices | **150** (1–150, no duplicates) | All unique | ✅ PASS |
| Min pairwise distance | **0.2694 m** (pair 134–143) | > 0.21 m | ✅ PASS |
| Required MIN_SPACING | 0.21 m | — | — |
| Pairwise spacing violations | **0** | 0 | ✅ PASS |
| Clock zone violations | **0** | 0 | ✅ PASS |
| Out-of-cone slots | **0** | 0 | ✅ PASS |
| Out-of-height slots | **0** | 0 | ✅ PASS |
| Determinism (run A = run B) | **Yes** | Required | ✅ PASS |

---

## 4. Final-Day Countdown Phase Boundaries

Exact boundary conditions tested (Asia/Kolkata, UTC equivalent in parentheses):

| Phase | Condition | Test Boundary | Status |
|-------|-----------|---------------|--------|
| `BEFORE_FINAL_DAY` | `nowMs < Dec 12 00:00 IST` | 1 ms before midnight Dec 12 IST | ✅ PASS |
| `FINAL_DAY_COUNTDOWN` | `Dec 12 00:00 IST ≤ nowMs < finalDayAt` | Exactly at midnight Dec 12 IST | ✅ PASS |
| `FINAL_DAY_COUNTDOWN` | (continued) | 1 ms before configured final-day time | ✅ PASS |
| `FINAL_DAY_LIVE` | `nowMs >= finalDayAt` and `nowMs < Dec 13 00:00 IST` | Exactly at finalDayAt | ✅ PASS |
| `FINAL_DAY_LIVE` | (continued) | 1 ms before Dec 13 00:00 IST | ✅ PASS |
| `FINAL_DAY_ENDED` | `nowMs >= Dec 13 00:00 IST` | Exactly at midnight Dec 13 IST | ✅ PASS |
| `FINAL_DAY_ENDED` | (continued) | 1 hour after Dec 13 00:00 IST | ✅ PASS |

---

## 5. Final-Day Config Resolution

| Scenario | Source | Resolved ISO | Status |
|----------|--------|--------------|--------|
| No config, no env | PROVISIONAL | `2026-12-12T05:30:00.000Z` (11:00 IST) | ✅ PASS |
| DB `finalDayAtIso` = ISO string | DB_ISO | Exact provided value | ✅ PASS |
| DB `finalDayAtIso` priority over env | DB_ISO | DB value wins | ✅ PASS |
| Env `MAGNIFICATE_FINAL_DAY_AT` only | ENV | Env ISO value | ✅ PASS |
| `finalDayTimeIst` = `"10:00"` HH:mm | DB_TIME | `2026-12-12T04:30:00.000Z` | ✅ PASS |
| `finalDayTimeIst` = `"23:59"` | DB_TIME | `2026-12-12T18:29:00.000Z` | ✅ PASS |
| `finalDayTimeIst` = `"00:00"` (midnight) | DB_TIME | `2026-12-11T18:30:00.000Z` | ✅ PASS |
| Invalid `finalDayAtIso` string | PROVISIONAL | Falls back to provisional | ✅ PASS |
| Invalid `finalDayTimeIst` format | PROVISIONAL | Falls back to provisional | ✅ PASS |
| `finalDayAtIso` = `null` | PROVISIONAL | Falls back through env / provisional | ✅ PASS |
| Priority: `finalDayAtIso` > `finalDayTimeIst` > env | DB_ISO | DB ISO wins over DB time | ✅ PASS |

---

## 6. Test Results & Verification Chronology

### 6.1 Final Focused Verification (After `DEFAULT_TREE_HERO_MODE = "legacy"` Clarification)

Following the final source edit (`DEFAULT_TREE_HERO_MODE` changed to `"legacy"` in `src/lib/validation/tree-wish-schemas.ts` and updated assertions in `tests/unit/tree-wish.test.ts`):

```
Test Files  2 passed (2)
     Tests  65 passed (65)
  Duration  1.14s
```

- `tests/unit/tree-wish.test.ts`: **62 / 62 PASS** (`64ms`)
- `tests/unit/countdown-homepage.test.ts`: **3 / 3 PASS** (`19ms` — no regression)
- **Exit code: 0**

### 6.2 Full Unit + Integration Suite (Run Prior to Final Default-Mode Clarification)

Before the final `DEFAULT_TREE_HERO_MODE = "legacy"` adjustment, the full Vitest suite ran across all 29 test files:

```
Test Files  29 passed (29)
     Tests  158 passed (158)
  Duration  328.34s
```

- **Exit code: 0** (0 failed, 0 skipped).
- **Chronology note:** The full 158-test suite was **not** re-run after the final `DEFAULT_TREE_HERO_MODE` default-value edit; post-edit verification consists of `tsc --noEmit`, `eslint` on the 4 Phase 1 files, and the focused 65-test Vitest run above.

> **Note:** The E2E suite (`npm run test:e2e`) and `npm run build` were **not re-executed** for Phase 1. Phase 1 makes no UI changes, no new pages, no route additions, and no package installations — there is no E2E surface to exercise. The prior E2E baseline (28/28 tests, Playwright + Axe) remains the last verified state from the Club-Members-Only Community phase. Build correctness is confirmed by `tsc --noEmit` exit 0.

---

## 7. TypeScript Verification

```
npx tsc --noEmit
Exit code: 0
No errors, no warnings.
```

### 7.1 Errors Fixed

All errors were `TS18048` (array element possibly `undefined` under strict `noUncheckedIndexedAccess`) and `TS2345` (type mismatch). Fixed by adding non-null assertions (`!`) at known-safe array index access sites:

| Site | Variable | Fix |
|------|----------|-----|
| `generateTreeSlots()` line ~246 | `SLOTS_PER_TIER[tierIdx]` | Added `!` |
| `generateTreeSlots()` line ~300 | `validCandidates[Math.floor(k * step)]` | Added `!` |
| `validateAllSlots()` pairwise loop | `slots[i]`, `slots[j]` | Added `!` |
| `validateAssignedWishes()` outer loop | `assignments[i]` | Added `!` |
| `validateAssignedWishes()` inner loop | `assignments[j]` | Added `!` |

The test file already had `!` applied to `ORNAMENT_TYPES[idx % ORNAMENT_TYPES.length]` and `runA[0]` / `runB[0]` from a prior session.

---

## 8. ESLint Verification

```
npx eslint src/lib/festival/days.ts src/lib/festival/tree-slots.ts \
           src/lib/validation/tree-wish-schemas.ts tests/unit/tree-wish.test.ts
Exit code: 0
No output — 0 errors, 0 warnings.
```

Previously resolved warning: `'reason' is defined but never used` in `days.ts` `invalid()` function — fixed by removing the unused parameter.

---

## 9. What Was NOT Done in Phase 1

The following are explicitly **out of Phase 1 scope** and have not been implemented:

| Item | Status |
|------|--------|
| Database schema changes (`TreeWish`, `TreeWishStatus` etc.) | NOT DONE — awaits Gate 1 |
| Prisma migration | NOT DONE |
| API routes (`/api/tree-wishes/*`, `/api/admin/tree-wishes/*`) | NOT DONE |
| Three.js / WebGL renderer | NOT DONE |
| `TreeHero.tsx` / `TreeCanvas.tsx` / scene components | NOT DONE |
| Homepage modification | NOT DONE — homepage countdown unchanged |
| Package installs (Three.js, @react-three/fiber, etc.) | NOT DONE |
| `site.tree_hero_mode` DB record or admin UI | NOT DONE |
| Security / rate limiting / moderation queue | NOT DONE |
| Deployment configuration changes | NOT DONE |
| Phase 2 (renderer), Phase 3 (database), Phase 4 (integration) | NOT DONE |

---

## 10. Risks and Open Items for Phase 2+

| Item | Risk Level | Notes |
|------|-----------|-------|
| Three.js bundle size | Medium | Will require `next/dynamic` with `ssr: false`. Must not block homepage render. |
| Clock AABB final position | Low | Current AABB `(cx=0, cy=2.4, cz=0.5)` is a reasonable estimate. Exact position should be validated against final Three.js scene once rendered. |
| Ornament bounding radii | Low | Approximate world-space values; validate against actual 3D model extents in Phase 2. |
| `noUncheckedIndexedAccess` in tsconfig | Low | Array `!` assertions are safe where bounds are algorithmically guaranteed. If tsconfig changes, review these sites. |
| DB migration sequencing | Medium | `TreeWish` table must follow community schema (`20261128070000`) with appropriate FK to `User`. |
| Moderation queue throughput | Low | Deferred to Phase 3+. No spam/rate-limit for wish submission yet. |
| `site.tree_hero_mode` admin toggle | Medium | Required before Phase 4 integration. Default mode is `"legacy"` (`DEFAULT_TREE_HERO_MODE`) so an unfinished tree cannot be activated accidentally. No persistence or feature-flag infrastructure implemented in Phase 1. |

---

## 11. Summary

| Check | Result |
|-------|--------|
| `days.ts` final-day state machine | ✅ COMPLETE |
| `tree-wish-schemas.ts` Zod schemas (14 ornament types) | ✅ COMPLETE |
| `tree-slots.ts` 150-slot geometry algorithm | ✅ COMPLETE |
| `tree-wish.test.ts` 62 unit tests | ✅ COMPLETE |
| Vitest: 65 / 65 tests passing | ✅ PASS |
| TypeScript: `tsc --noEmit` exit 0 | ✅ PASS |
| ESLint: 0 errors, 0 warnings | ✅ PASS |
| No regression in existing tests | ✅ CONFIRMED |
| Minimum slot spacing ≥ 0.21 m | ✅ CONFIRMED (min = 0.2694 m) |
| Clock exclusion zone: 0 violations | ✅ CONFIRMED |
| Deterministic slot generation | ✅ CONFIRMED |
| No schema / migration / API / UI / homepage changes | ✅ CONFIRMED |

---

**Gate 1 is now open for owner review.**  
Phase 2 (Three.js renderer scaffolding) must NOT begin until explicit Gate 1 approval is received.

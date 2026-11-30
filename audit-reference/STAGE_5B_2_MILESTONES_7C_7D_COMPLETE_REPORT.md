# MAGNIFICAT 2026 — STAGE 5B-2 · MILESTONES 7C → 7D COMPLETE REPORT

## A. Executive Summary

Milestones **7C (Ambience & Interaction Polish)** and **7D (Optimization, Slot #1 Visibility, 2D Fallback Fix & Final QA)** have been implemented and verified continuously across unit, integration, typecheck, lint, Playwright desktop/mobile E2E, Axe accessibility, visual screenshot inspection, and production `next build`.

- **7C Ambience & Interaction Polish:**
  - Added deterministic warm golden fairy lights (`TreeFairyLights`, 36 lights on a single `THREE.InstancedMesh`) and subtle ambient snow (`AmbientSnow`, 40 particles on a single `THREE.InstancedMesh` with zero per-frame allocations).
  - Added a restrained warm fireplace glow (`bg-[#f59e0b]/18 blur-3xl`, `pointer-events-none`) on the right hearth in `HomepageWishTreeSection`.
  - Added hover micro-interaction (`1.14x` hover, `1.28x` selected) for published wish ornaments in `PublishedOrnamentBucket`.
  - All 3D animations respect `prefers-reduced-motion`, `IntersectionObserver`, and `document.hidden`.
- **7D Optimization, Visibility & QA:**
  - Adjusted `buildDeterministicBoughSpecs()` so lower boughs frame rather than occlude `Slot #1` and `Slot #2` without altering `TREE_SLOTS` or `tree-ornament-geometry.ts`.
  - Fixed `DrawCallReporter` to trigger `invalidate()` and read `gl.info.render.calls` after frame 1 completes (`frameCountRef.current >= 2 && gl.info.render.calls > 0`), confirming **`13` WebGL draw calls** across desktop (`1440×900`, `1280×800`) and mobile (`412×915`, `360×740`) viewports (budget: `<= 45`).
  - Removed the faint tinted rectangle from `TreeFallback2D` (`transparentStage` uses `bg-transparent`).
  - Feature flag `site.tree_hero_mode` remains unset (`"legacy"`) by default.

---

## B. Git & Workspace State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Modified/untracked status line count:** `156` (`git status --short | Measure-Object -Line`)
- **Commits/Staging:** None performed.
- **Host DB Feature Flag (`site.tree_hero_mode`):** Baseline verified `[]` (unset / resolves to `"legacy"`). All E2E runs used isolated ephemeral `@prisma/dev` instances.

---

## C. Protected Files Verification

Verified untouched (`git diff --stat` returned empty output):
- `src/lib/festival/tree-slots.ts` (`TREE_SLOTS`)
- `src/lib/festival/tree-ornament-geometry.ts`
- `src/components/tree/TreeCanvas.tsx`
- `src/components/tree/ChristmasTreePreview.tsx`
- `src/app/countdown/page.tsx`
- `src/app/tree-preview/page.tsx`
- `next.config.ts`

---

## D. Files Modified in Milestones 7C → 7D

1. [`src/lib/festival/homepage-tree-3d-art.ts`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/festival/homepage-tree-3d-art.ts)
   - Updated `buildDeterministicBoughSpecs()` (`radialFactor = 0.48 + ((i * 7) % 5) * 0.03`, `sizeScale = 1.08 - t * 0.64`, `z` scale `sizeScale * 0.92`) so lower bough tips frame rather than cover `Slot #1`.
   - Added `buildFairyLightSpecs()` returning `36` deterministic warm golden fairy light specs.
   - Added `buildAmbientSnowSeeds()` returning `40` deterministic snow particle seeds.
2. [`src/components/tree/HomepageTree3DCanvas.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageTree3DCanvas.tsx)
   - Added `TreeFairyLights` (`1` `InstancedMesh`, 36 lights, static under reduced motion / offscreen / hidden tab).
   - Added `AmbientSnow` (`1` `InstancedMesh`, 40 particles, single reusable `THREE.Object3D` + `Float32Array`, zero per-frame allocations).
   - Added `hoveredWishId` micro-interaction (`1.14x` hover, `1.28x` selected) in `PublishedOrnamentBucket`.
   - Fixed `DrawCallReporter` to call `invalidate()` and read `gl.info.render.calls` when `frameCountRef.current >= 2 && gl.info.render.calls > 0`.
3. [`src/components/tree/TreeFallback2D.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/TreeFallback2D.tsx)
   - Changed `transparentStage` inner container from `bg-[#12050a]/35 backdrop-blur-[1px]` to `bg-transparent`.
4. [`src/components/tree/HomepageWishTreeSection.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageWishTreeSection.tsx)
   - Added subtle CSS warm fireplace ambient glow (`bg-[#f59e0b]/18 blur-3xl`, `pointer-events-none`) on the right hearth.
5. [`tests/unit/homepage-tree-3d.test.ts`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/tests/unit/homepage-tree-3d.test.ts)
   - Added unit assertions for `buildFairyLightSpecs()` (`36`) and `buildAmbientSnowSeeds()` (`40`).

---

## E. Draw Call & Performance Telemetry

Measured directly from `[data-testid="homepage-tree-3d-canvas"]` (`data-draw-calls` backed by `gl.info.render.calls`):
- `1440×900` desktop: **`13`** draw calls
- `1280×800` desktop: **`13`** draw calls
- `412×915` mobile: **`13`** draw calls
- `360×740` mobile: **`13`** draw calls

All viewports are well under the `<= 45` draw-call budget, with instanced geometry for foliage boughs, fairy lights, ambient snow, empty slots, and published ornaments, plus `dpr={[1, 2]}` / `dpr={[1, 1.5]}` capping and zero per-frame `THREE.Object3D` allocations in `useFrame`.

---

## F. Typecheck, Lint & Unit/Integration Test Results

All run after the final source edit:

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Passed** (`exit 0`, 0 errors) |
| ESLint | `npx eslint src/lib/festival/homepage-tree-3d-art.ts src/components/tree/HomepageTree3DCanvas.tsx src/components/tree/TreeFallback2D.tsx src/components/tree/HomepageWishTreeSection.tsx tests/unit/homepage-tree-3d.test.ts` | **Passed** (`exit 0`, 0 errors, 0 warnings) |
| Vitest (Unit + 5A/Wish Integration) | `npx vitest run tests/unit tests/integration/homepage-tree-5a.test.ts tests/integration/tree-wish.test.ts` | **Passed** (`exit 0`, `23 / 23` files, `182 / 182` tests in `116.56s`) |

---

## G. E2E & Accessibility Verification Results

All run against production-parity Next.js (`http://127.0.0.1:3100`) with isolated ephemeral `@prisma/dev` PostgreSQL:

| Suite | Command | Result |
|---|---|---|
| 3D Homepage Hardening & Axe (Desktop) | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop` | **Passed** (`1 / 1` in `26.5s`) |
| 3D Homepage Hardening & Axe (Mobile) | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-mobile` | **Passed** (`1 / 1` in `26.0s`) |
| Phase 5A & Countdown Regressions | `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts` | **Passed** (`4 / 4` in `1.2m`) |

Verified across desktop & mobile:
- Legacy mode chunk exclusion (no 3D/WebGL chunks loaded when `"legacy"` or `"2d"`).
- All 6 view transitions (`3d ↔ 2d ↔ list`).
- WebGL unavailable & context-loss graceful fallbacks.
- Wish detail dialog keyboard focus & escape handling.
- `prefers-reduced-motion: reduce` behavior.
- Axe accessibility (`0` violations) and `0` horizontal overflow (`scrollWidth <= innerWidth`).

---

## H. Production Build Verification

- **Command:** `npm run build` (`next build --webpack`)
- **Result:** **Passed** (`exit 0`)
- **Metrics:** Compiled in `10.8s`, TypeScript check in `6.9s`, 7/7 static pages generated in `716ms`.

---

## I. Visual Screenshot Inspection

All 7 screenshots captured with 2 published wishes (`Slot #1` Bethlehem Star, `Slot #2` Choir Bell) into `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m7d-screenshots\`:
- `desktop-1440-3d.png`
- `desktop-1440-2d.png`
- `desktop-1440-list.png`
- `desktop-1280-3d.png`
- `mobile-412-3d.png`
- `mobile-412-2d.png`
- `mobile-360-3d.png`

Visual findings confirmed:
- **3D Desktop (`1440×900`, `1280×800`) & Mobile (`412×915`, `360×740`):** Tree sits centered on the braided rug inside the Christmas living room; `Slot #1` and `Slot #2` ornaments are clearly visible at the lower-right edge without bough occlusion; golden fairy lights, subtle snow particles, and right-hearth fireplace glow render cleanly without HUD overlap.
- **2D Fallback (`desktop-1440-2d.png`, `mobile-412-2d.png`):** Renders transparently over the living room backdrop with zero faint tinted rectangle.
- **Semantic List (`desktop-1440-list.png`):** Clean responsive wish cards with `Read Wish` buttons.
- Temporary E2E screenshot capture spec was deleted after capture.

---

## J. Feature Flag & Deployment Readiness

- `site.tree_hero_mode` remains unset (`"legacy"`) on the host environment.
- No database schema changes, migrations, `.env` edits, commits, or deployments were performed.
- **Status:** Stage 5B-2 Milestones **7C → 7D COMPLETE** and ready for owner review.

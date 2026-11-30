# STAGE 5B-2 · MILESTONE 6 REPORT
## Targeted Visual Integration Fixes

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 6 (4 P2 Fixes Only)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

Implemented ONLY the four P2 fixes identified in Milestone 5 (`M5-1`, `M5-2`, `M5-3`, `M5-4`), leaving `M5-5` and `M5-6` untouched per scope. Verified all fixes with TypeScript, ESLint, Vitest unit tests, Playwright desktop/mobile E2E + Axe, Phase 5A & countdown regression tests, Next.js production build, and after-fix visual screenshots.

---

## 2. M5 Issue-by-Issue Resolution

| Issue | Fix Implemented | Status |
|---|---|---|
| **M5-1 (P2): 3D bottom framing clipping** | Updated `resolveTree3DCamera()` in `src/lib/festival/homepage-tree-3d.ts` to `[0, 1.95, 6.2]` (`fov: 45`, `target: [0, 1.92, 0]`) on desktop and `[0, 1.95, 6.7]` (`fov: 48`, `target: [0, 1.92, 0]`) on mobile so `y = 0..3.87` fits cleanly inside the frustum with margin top and bottom. | **RESOLVED** |
| **M5-2 (P2): Empty-slot dots outside foliage** | Added a continuous inner evergreen core cone (`TREE_BASE_RADIUS * 0.99`, `foliageHeight`) matching the `TREE_SLOTS` envelope and slightly widened upper stepped tiers (`0.84`, `0.62`, `0.38`) in `src/components/tree/HomepageTree3DCanvas.tsx`. All 150 `TREE_SLOTS` now sit cleanly on/within the foliage silhouette. | **RESOLVED** |
| **M5-3 (P2): Duplicate 2D switcher & wish-count** | Added optional `showHeader = true` prop to `TreeFallback2D.tsx` and passed `showHeader={treeHeroMode !== "3d"}` from `HomepageWishTreeSection.tsx`. Integrated `"3d"` mode now has exactly 1 mode switcher and 1 wish-count line; standalone Phase 4 `TreeFallback2D` is unchanged. | **RESOLVED** |
| **M5-4 (P2): Duplicate `<dialog>` instances** | Added optional `onSelectWish` prop to `TreeFallback2D.tsx` (`!onSelectWish && <TreeWishDetailDialog ... />`) and rendered `<TreeWishDetailDialog />` in `HomepageWishTreeSection.tsx` only when `treeHeroMode === "3d"`. Exactly 1 `<dialog>` exists in DOM across 3D, 2D, and List modes. | **RESOLVED** |

---

## 3. Exact Files Modified

- [homepage-tree-3d.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/festival/homepage-tree-3d.ts) (`resolveTree3DCamera` framing)
- [HomepageTree3DCanvas.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageTree3DCanvas.tsx) (inner evergreen core cone + upper tier radii)
- [TreeFallback2D.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/TreeFallback2D.tsx) (optional `showHeader` and `onSelectWish` props, backward-compatible defaults)
- [HomepageWishTreeSection.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageWishTreeSection.tsx) (`showHeader={treeHeroMode !== "3d"}`, `onSelectWish` wiring, single `TreeWishDetailDialog` in `"3d"` mode)
- [homepage-tree-5b.spec.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/tests/e2e/homepage-tree-5b.spec.ts) (added `toHaveCount(1)` assertions for single switcher group and single `<dialog>` in 2D mode)

---

## 4–6. Tests Executed & Exact Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/lib/festival/homepage-tree-3d.ts src/components/tree/HomepageTree3DCanvas.tsx src/components/tree/TreeFallback2D.tsx src/components/tree/HomepageWishTreeSection.tsx tests/e2e/homepage-tree-5b.spec.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest Unit** | `npx vitest run tests/unit/homepage-tree-controller.test.ts tests/unit/homepage-tree-3d.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts` | `0` | **PASS** (`6 / 6` files, **`24 / 24` tests passed**) |
| **Playwright 5B Desktop** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop` | `0` | **PASS** (`25.6s`, `0` Axe violations, `0` overflow) |
| **Playwright 5B Mobile** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-mobile` | `0` | **PASS** (`25.7s`, `0` Axe violations, `0` overflow) |
| **Playwright 5A + Countdown** | `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts` | `0` | **PASS** (`4 / 4` passed in `1.1m`) |
| **Production Build** | `npm run build` (`next build --webpack`) | `0` | **PASS** (compiled in `9.1s`, TypeScript `5.6s`, static pages `579ms`) |

---

## 7. Before / After Screenshots

- **Before (M5):** `m5-screenshots/desktop-1440-3d.png`, `m5-screenshots/desktop-1440-2d.png`, `m5-screenshots/mobile-360-3d.png`
- **After (M6):**
  - `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m6-screenshots\desktop-1440-3d-after.png` (full tree + apex star framed with bottom margin; all 150 empty slots on foliage)
  - `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m6-screenshots\desktop-1440-2d-after.png` (single switcher, single wish count, single dialog)
  - `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m6-screenshots\mobile-360-3d-after.png` (narrow mobile framing intact, zero horizontal overflow)

---

## 8–10. Accessibility, Responsive & Regression Results

- **Accessibility:** `0` `@axe-core/playwright` violations across desktop (`1280×800`), `Pixel 7` (`412×915`), and narrow mobile (`360×740`); single `<dialog>` with `Escape` close & focus restoration verified.
- **Responsive:** `0` horizontal overflow across `1440×900`, `1280×800`, `412×915`, and `360×740`.
- **Regression:** Legacy mode, 2D mode, countdown homepage, and standalone `TreeFallback2D` unit/E2E tests all pass.

---

## 11–15. Git, Database & Protected Systems Confirmation

- **Git branch & HEAD:** `master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Git status:** `150` status lines (`git status --short`), no staging, no commits, no destructive Git operations.
- **Database / schema / migrations:** No database writes, schema changes, or migrations executed; `site.tree_hero_mode` remains unset (`"legacy"` default) on the host database.
- **Protected systems unchanged:** `TREE_SLOTS`, `next.config.ts` CSP, `TreeCanvas.tsx`, `ChristmasTreePreview.tsx`, `/tree-preview`, `/countdown`, `policy.ts`, `tree-wish.service.ts`, `prisma/schema.prisma`, `prisma/migrations/*`, `.env`.

---

## 16–17. Remaining Issues & Explicit Non-Changes

- **Remaining P3 issues (intentionally NOT addressed in M6):**
  - `M5-5 (P3)`: Adjacent `Slot #1` and `Slot #2` overlap slightly in 2D `nx` projection.
  - `M5-6 (P3)`: `THREE.Clock` deprecation warning from `@react-three/fiber` internals.
  - *(Minor visual note observed in `desktop-1440-3d-after.png`: the dark `#3d1222` plinth and lower Tier 0 overlap leave the trunk subtle against `#1a070f`, though the full tree `y = 0..3.87` is unclipped inside the frustum.)*
- **Explicit statement:** **`M5-5` and `M5-6` were NOT addressed during Milestone 6.**

**Milestone 6 is complete and awaiting external review and approval.**

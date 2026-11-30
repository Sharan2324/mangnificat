# MAGNIFICAT — STAGE 5B-2 MILESTONE 1 REPORT
## Mode Resolver & Shared Accessible Wish Dialog

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 1  
**Status:** **`PASS`**  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Files Changed / Created

| File | Action | Purpose |
|---|---|---|
| `src/server/services/public-site.service.ts` | Modified | Added `resolveHomepageTreeMode()` (`"legacy" \| "2d" \| "3d"`), updated `getPublicTreeHeroMode()` to return `TreeHeroMode`, and updated `getPublicHomepageSnapshot()` to query `getPublicTreeWishes()` for `"2d" \| "3d"` while skipping `TreeWish` queries in `"legacy"`. |
| `src/components/tree/TreeWishDetailDialog.tsx` | Created | Extracted the accessible native `<dialog>` wish viewer (`showModal()`, focus move to Close button, `Escape`/backdrop close, focus restoration via `restoreFocusToRef`) so 3D, 2D, and Semantic List share one implementation. |
| `src/components/tree/TreeFallback2D.tsx` | Modified | Replaced inline `<dialog>` markup/effect with `<TreeWishDetailDialog />` while preserving all existing accessibility, focus restoration, and slot behaviors. |
| `src/components/tree/HomepageWishTreeSection.tsx` | Modified | Widened `treeHeroMode` prop type to `TreeHeroMode` (`"legacy" \| "2d" \| "3d"`) with `"legacy"` returning `null`. |
| `tests/integration/homepage-tree-5a.test.ts` | Modified | Updated `"3d"` mode integration assertion (which previously expected `"legacy"` under Phase 5A) to verify `"3d"` mode resolves and loads strictly `PUBLISHED` public DTOs, while invalid values continue resolving to `"legacy"` with zero `TreeWish` queries. |
| `tests/unit/homepage-tree-5b-m1.test.ts` | Created | Unit test verifying `resolveHomepageTreeMode()` across `"legacy"`, `"2d"`, `"3d"`, missing, and invalid values. |

---

## 2. Tests & Gate Verification

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/server/services/public-site.service.ts src/components/tree/TreeWishDetailDialog.tsx src/components/tree/TreeFallback2D.tsx src/components/tree/HomepageWishTreeSection.tsx tests/unit/homepage-tree-5b-m1.test.ts tests/integration/homepage-tree-5a.test.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest (Unit + Integration)** | `npx vitest run tests/unit/tree-wish.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/integration/homepage-tree-5a.test.ts tests/integration/tree-wish.test.ts` | `0` | **PASS** (`7 / 7` files, **`114 / 114` tests passed** in `73.23s`: `62` tree-wish unit + `3` tree-renderer + `5` tree-fallback-2d + `4` homepage-tree-5a unit + `1` homepage-tree-5b-m1 + `5` homepage-tree-5a integration + `34` tree-wish integration) |

---

## 3. Baseline Comparison & Protected Systems

- **Baseline comparison:** All `114` tests pass. The single Phase 5A integration test expecting `"3d" -> "legacy"` was intentionally updated to match Stage 5B-2 Milestone 1's `"3d"` mode resolution contract; invalid/missing settings still resolve to `"legacy"` with zero `TreeWish` queries.
- **Accessibility:** `TreeFallback2D` retains identical `<dialog>` focus management, `Escape` handling, focus restoration, and keyboard navigation via `TreeWishDetailDialog`.
- **Protected files untouched (`0` diff):** `src/lib/festival/tree-slots.ts`, `next.config.ts`, `src/components/tree/TreeCanvas.tsx`, `src/app/countdown/page.tsx`, `src/app/tree-preview/page.tsx`, `prisma/schema.prisma`, `prisma/migrations/*`.
- **Feature flag:** `site.tree_hero_mode` remains unset (`"legacy"` default) in the local database.
- **Known issues / risks:** None in Milestone 1.

---

## 4. Readiness for Next Milestone

**Ready for Milestone 2 (`HomepageTree3DCanvas` production 3D renderer) upon owner review and authorization.**

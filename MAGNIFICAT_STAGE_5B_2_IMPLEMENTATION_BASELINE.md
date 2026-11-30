# MAGNIFICAT — STAGE 5B-2 IMPLEMENTATION BASELINE

**Date:** 2026-11-29 (IST)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Git Baseline

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Working Tree Status:** `138` lines (`git status --short`), containing accumulated uncommitted work from Phases 0–5A plus Stage 5B-0/5B-0B/5B-0C/5B-1 audit reports. Zero commits or stashes created.

---

## 2. Database & Feature Flag Baseline

- **Migration `20261129000000_tree_wish`:** Applied and verified on `127.0.0.1:5432/magnificate` (`Stage 5B-0C`, `Database schema is up to date!`).
- **Pre-migration backup:** Verified at `C:\Backups\magnificate\magnificate_pre_tree_wish_20261129_045205.dump` (`153,517` bytes).
- **Feature flag (`site.tree_hero_mode`):** Query against `PlatformSetting` returned `[]` (unset → resolves to `"legacy"`).

---

## 3. Baseline Build & Check Status

- `npx tsc --noEmit`: Exit `0` (`0` errors)
- Known baseline context: Phase 5A unit/integration/E2E tests (`168 / 168` Vitest, `4 / 4` Playwright) passed at Phase 5A completion. Note: `tests/unit/homepage-tree-5a.test.ts` and `tests/integration/homepage-tree-5a.test.ts` currently assert Phase 5A's `"3d" -> "legacy"` coercion, which will be superseded when Stage 5B-2 Milestone 1 enables `"3d"` in the homepage mode resolver.

---

## 4. Target Files (Stage 5B-2 Scope)

- `src/server/services/public-site.service.ts` (Milestone 1: mode resolver `"legacy" | "2d" | "3d"`)
- `src/components/tree/TreeWishDetailDialog.tsx` (Milestone 1: extracted shared accessible wish dialog)
- `src/components/tree/TreeFallback2D.tsx` (Milestone 1: reuse `TreeWishDetailDialog` without altering behavior)
- `src/components/tree/HomepageTree3DCanvas.tsx` (Milestone 2: production 3D R3F renderer)
- `src/components/tree/HomepageWishTreeSection.tsx` (Milestone 3: `3D / 2D / List` mode controller, dynamic import, automatic 2D fallback)
- Stage 5B-2 unit, integration, and Playwright E2E tests

---

## 5. Protected Files (Untouched)

- `src/lib/permissions/policy.ts`, `src/lib/festival/tree-slots.ts`, `src/lib/validation/tree-wish-schemas.ts`, `src/server/services/tree-wish.service.ts`, `src/components/tree/ChristmasTreePreview.tsx`, `src/components/tree/TreeCanvas.tsx`, `src/app/tree-preview/page.tsx`, `src/app/countdown/page.tsx`, `src/components/public/FestivalCountdown.tsx`, `next.config.ts`, `prisma/schema.prisma`, `prisma/migrations/*`, `.env`.

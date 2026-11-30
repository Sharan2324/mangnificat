# MAGNIFICAT — STAGE 5B-2 MILESTONE 3 REPORT
## Mode Controller & Dynamic Homepage Integration

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 3  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## A. Status

**`PASS`** *(unit, integration, TypeScript, ESLint, and Next.js production build passed; browser/Playwright E2E tests for live 3D/WebGL/fallback flows are deferred to Milestone 4).*

---

## B. Scope

Implemented the homepage Wish Tree mode controller (`homepage-tree-controller.ts`), integrated `HomepageTree3DCanvas` via `next/dynamic(..., { ssr: false })` inside `HomepageWishTreeSection.tsx`, added the accessible `"3D Tree" | "2D Tree" | "Semantic List"` switcher with validated `localStorage` persistence (`magnificat:tree-view-mode`), automatic 2D fallback (`TreeFallback2D`) on WebGL unavailability/errors, and shared `TreeWishDetailDialog` integration across 3D and Semantic List views.

---

## C. Pre-Implementation Audit

- **Branch / HEAD:** `master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Working tree:** `144` lines (`git status --short`), accumulated pre-existing work preserved.
- **Feature flag:** `site.tree_hero_mode` remains unset (`"legacy"` default) in the local `magnificate` database.
- **Prior milestones:** Milestone 1 (`TreeWishDetailDialog`, `resolveHomepageTreeMode`) and Milestone 2 (`HomepageTree3DCanvas` standalone) verified intact before editing.

---

## D. Files Changed / Created

| File | Action | Purpose & Necessity |
|---|---|---|
| `src/lib/festival/homepage-tree-controller.ts` | Created | Pure `resolveEffectiveTreeView()`, `parseStoredTreeViewMode()`, `readPersistedTreeViewMode()`, and `writePersistedTreeViewMode()` (`magnificat:tree-view-mode`), keeping preference persistence isolated and unit-testable. |
| `src/components/tree/HomepageWishTreeSection.tsx` | Modified | Integrated `HomepageTree3DCanvas` via `next/dynamic(..., { ssr: false })`, `Tree3DErrorBoundary`, `detectWebGLSupport()`, `3D Tree / 2D Tree / Semantic List` switcher (`aria-pressed`, `min-h-11`), fallback notice, semantic `<ol>` list view, and shared `TreeWishDetailDialog`. |
| `tests/unit/homepage-tree-controller.test.ts` | Created | 5 unit tests covering `localStorage` validation & failure safety, feature-flag independence, SSR/hydration safety, WebGL/error fallback latch, and `next/dynamic` (`ssr: false`) source assertions. |

---

## E. Mode Controller

- **Legacy (`serverMode === "legacy"`):** `HomepageWishTreeSection` returns `null` immediately (no `TreeWish` query, no Three.js load, no WebGL detection).
- **2D (`serverMode === "2d"`):** Renders `TreeFallback2D` (zero Three.js, zero WebGL).
- **3D (`serverMode === "3d"`):** Renders `"3D Tree" | "2D Tree" | "Semantic List"` switcher (`role="group" aria-label="Wish tree display mode"`, `aria-pressed`). Persists only `"3d" | "2d" | "list"` in `localStorage` (`magnificat:tree-view-mode`) wrapped in `try/catch`; invalid/corrupted stored values are ignored (`null`). Stored `"3d"` cannot override `"legacy"`, `"2d"`, `!webglAvailable`, or `hasFatal3DError`.

---

## F. Dynamic Loading

- `HomepageTree3DCanvas` is imported exclusively via `dynamic(() => import("./HomepageTree3DCanvas"), { ssr: false, loading: ... })` inside `HomepageWishTreeSection.tsx`.
- During SSR (`hydrated === false`) and in `"legacy"`, `"2d"`, or `"list"` views, `HomepageTree3DCanvas` is not mounted, preventing Three.js/R3F bundle execution outside active 3D rendering.

---

## G. WebGL & Fallback

- Uses existing `detectWebGLSupport()` from `src/lib/festival/tree-ornament-geometry.ts` (untouched) only when `hydrated && treeHeroMode === "3d"`.
- If `!webglAvailable`, `Tree3DErrorBoundary` catches a chunk/render exception, or `HomepageTree3DCanvas.onWebGLError` fires (`onError` / `webglcontextlost`), `hasFatal3DError` latches `true` for the session, disables `"3D Tree"`, displays `homepage-tree-2d-fallback-notice` (`role="status"`), and renders `TreeFallback2D` with no infinite retry loop.

---

## H. Wish Interaction

- **3D mode:** Clicking a published ornament in `HomepageTree3DCanvas` triggers `onSelectWish(wish)` → opens `<TreeWishDetailDialog />`.
- **2D mode:** Renders `TreeFallback2D` (preserving arrow/Tab keyboard navigation, semantic list toggle, and `<TreeWishDetailDialog />` focus restoration).
- **Semantic List mode (`treeHeroMode === "3d"`):** Renders `<ol>` sorted by `slotIndex` with `"Read Wish"` buttons opening `<TreeWishDetailDialog />` and restoring focus to `lastListTriggerRef.current`. Empty/hidden slots are omitted without leaking private state.

---

## I. Privacy

- Consumes `PublicTreeWishDto[]` only; no moderation status, `authorId`, `email`, or hidden wish metadata is passed or stored in `localStorage`.

---

## J. Testing

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/lib/festival/homepage-tree-controller.ts src/components/tree/HomepageWishTreeSection.tsx tests/unit/homepage-tree-controller.test.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest (Unit + Integration)** | `npx vitest run tests/unit/homepage-tree-controller.test.ts tests/unit/homepage-tree-3d.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts tests/integration/homepage-tree-5a.test.ts` | `0` | **PASS** (`7 / 7` files, **`29 / 29` tests passed** in `16.05s`) |
| **Production Build** | `npm run build` (`next build --webpack`) | `0` | **PASS** (compiled in `11.4s`, TypeScript `6.4s`, static pages `511ms`) |

- **Tests not run in Milestone 3:** Playwright E2E browser tests (`Milestone 4` scope).

---

## K. Regression Testing

- Verified `homepage-tree-5a.test.ts` (4 unit + 5 integration against `@prisma/dev`), `homepage-tree-5b-m1.test.ts` (1), `homepage-tree-3d.test.ts` (6), `homepage-tree-controller.test.ts` (5), `tree-fallback-2d.test.ts` (5), and `tree-renderer.test.ts` (3).
- Live browser E2E, Axe accessibility scans, and WebGL context-loss browser simulation are deferred to Milestone 4.

---

## L. Protected Files

Verified untouched (`0` diff in Milestone 3): `src/lib/festival/tree-slots.ts`, `next.config.ts`, `src/components/tree/TreeCanvas.tsx`, `src/components/tree/ChristmasTreePreview.tsx`, `src/app/countdown/page.tsx`, `src/app/tree-preview/page.tsx`, `src/components/tree/TreeFallback2D.tsx`, `src/components/tree/TreeWishDetailDialog.tsx`, `src/components/tree/HomepageTree3DCanvas.tsx`, `src/lib/festival/tree-ornament-geometry.ts`, `src/lib/permissions/policy.ts`.

---

## M. Git State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **No staging, no commits, no destructive Git commands.**

---

## N. Feature-Flag Verification

`site.tree_hero_mode` remains unset (`"legacy"` default) in `PlatformSetting`; the public homepage `/` continues to render the legacy experience with zero `TreeWish` queries and zero Three.js loading.

---

## O. Limitations

- Live browser E2E verification (3D canvas mount, WebGL-disabled/context-lost fallback in Chromium, Axe checks, mobile `Pixel 7` emulation, and network Three.js chunk exclusion checks) has not been run yet (deferred to Milestone 4).

---

## P. Milestone 4 (Next Milestone — Not Implemented)

Milestone 4 will run browser-level hardening: Playwright + `@axe-core/playwright` E2E tests covering desktop + emulated mobile, WebGL available vs. WebGL disabled/context-loss fallback, `3D → 2D → List → 3D` switching, keyboard/focus restoration, reduced motion, and horizontal overflow.

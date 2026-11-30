# MAGNIFICAT PHASE 5B — 3D HOMEPAGE INTEGRATION READINESS AUDIT

**Audit Date:** 2026-11-29 (IST)  
**Scope:** Strictly read-only architecture, performance, accessibility, security, and readiness audit for Phase 5B (3D Tree Wishes integration into `/`)  
**Phase 5A Status:** Owner-reviewed and accepted  
**Phase 5B Implementation Authorization:** **NOT AUTHORIZED** (Audit & Planning Only)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

The Magnificat platform has a solid Phase 1–5A foundation (`TREE_SLOTS` 150-slot deterministic geometry, isolated `TreeCanvas` + `ChristmasTreePreview` R3F/Three.js foundation, `TreeWish` backend/APIs, `TreeFallback2D` accessible 2D/semantic-list view, and `site.tree_hero_mode` feature-flag infrastructure on `/`).

**Phase 5B is READY FOR IMPLEMENTATION PLANNING**, subject to two clear prerequisites before coding/enabling in production:
1. **Database prerequisite:** Verified PostgreSQL backup and owner-authorized execution of migration `20261129000000_tree_wish` on the host database (`127.0.0.1:5432/magnificate`).
2. **Design & engineering scope:** `TreeCanvas.tsx` is currently a Phase 2 procedural placeholder (all 150 slots rendered with individual `<meshStandardMaterial>` instances, no `wishes` prop, no ornament selection/wish dialog integration, no `webglcontextlost` listener, and continuous `frameloop="always"`). Phase 5B must upgrade/adapt the 3D renderer while keeping `TreeFallback2D` as the mandatory fallback and accessible alternative.

No files were modified (other than creating this audit report), no database commands were executed, and no Phase 5B code was written.

---

## 2. Current Git State

Inspected via non-destructive `git branch --show-current`, `git rev-parse HEAD`, `git status --short`, and `git diff`:

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Working Tree:** Dirty with accumulated uncommitted work from Phases 0–5A (no commits created).
- **Phase 5A Modified Files:**
  - `src/server/services/public-site.service.ts` *(contains both pre-existing Phase 0–4 diffs and Phase 5A `site.tree_hero_mode` + `getPublicTreeWishes()` integration)*
  - `src/app/page.tsx` *(contains both pre-existing Magnificat naming/club-gallery diffs and Phase 5A `<HomepageWishTreeSection />`)*
  - `src/components/tree/TreeFallback2D.tsx` *(untracked directory from Phase 4; `transition-colors` removed in Phase 5A)*
  - `PROJECT_STATUS.md`
- **Phase 5A Created Files (Untracked):**
  - `src/components/tree/HomepageWishTreeSection.tsx`
  - `tests/unit/homepage-tree-5a.test.ts`
  - `tests/integration/homepage-tree-5a.test.ts`
  - `tests/e2e/homepage-tree-5a.spec.ts`
  - `MAGNIFICAT_TREE_PHASE_5A_IMPLEMENTATION_REPORT.md`
- **Pre-Existing / Protected Files (Verified `0` Phase 5A diff):** `src/lib/festival/tree-slots.ts`, `src/components/tree/TreeCanvas.tsx`, `next.config.ts`, `src/app/countdown/page.tsx`, `src/app/tree-preview/page.tsx`, `package.json` (`three`, `@react-three/fiber`, `@react-three/drei`, `@types/three` were already added in Phase 2).

---

## 3. Phase 5A Acceptance Confirmation

- Phase 5A was verified and accepted in the Phase 5A Owner Review Audit:
  - `npx tsc --noEmit`: exit `0`
  - `npx eslint` on Phase 5A files: exit `0`
  - `HomepageWishTreeSection` renders only when `site.tree_hero_mode === "2d"`, isolates `getPublicTreeWishes()` failures, preserves `"legacy"` zero-query behavior, and passes `@axe-core/playwright` (`0` violations) on desktop (`1280×800`) and emulated mobile (`Pixel 7`).

---

## 4. Existing 3D Architecture

Inspected `src/components/tree/TreeCanvas.tsx`, `src/components/tree/ChristmasTreePreview.tsx`, `src/lib/festival/tree-ornament-geometry.ts`, and `src/app/tree-preview/page.tsx`:

- **Dependencies (already in `package.json` from Phase 2):** `three` (`0.187.0`), `@react-three/fiber` (`9.8.2`), `@react-three/drei` (`10.7.9`), `@types/three` (`0.187.0`).
- **`ChristmasTreePreview.tsx` (Reusable patterns):**
  - Dynamic client-only import: `dynamic(() => import("./TreeCanvas"), { ssr: false, loading: ... })`.
  - `TreeErrorBoundary` React error boundary + `useHydrated()` guard.
  - `detectWebGLSupport()` client check (`webgl2` / `webgl` / `experimental-webgl`).
  - `useAnimationPreference()` (`prefersReducedMotion || !effectiveAnimationsEnabled`).
  - Mobile viewport DPR policy (`[1, 1.5]` mobile, `[1, 2]` desktop) and `antialias: !isMobileViewport`.
- **`TreeCanvas.tsx` (Current limitations for homepage production use):**
  - Explicitly marked `"TEMPORARY PROCEDURAL ENGINEERING PLACEHOLDER"`.
  - Renders all 150 `TREE_SLOTS` regardless of `wishes`, each with its own `<meshStandardMaterial>` (150+ draw calls instead of shared materials or `InstancedMesh` by `OrnamentType`).
  - Does not accept `wishes: PublicTreeWishDto[]`, does not support clicking/selecting a published wish ornament, and does not distinguish published vs. empty/hidden reserved slots.
  - Lacks `webglcontextlost` / `webglcontextrestored` listeners on `gl.domElement`.
  - Uses default continuous `frameloop="always"` even when `reducedMotion` is active or the canvas is off-screen.
- **`tree-ornament-geometry.ts`:**
  - `detectWebGLSupport()` creates a temporary `<canvas>` and WebGL context without explicitly releasing it via `WEBGL_lose_context`.
  - Builds and disposes 14 `THREE.BufferGeometry` primitives bounded to `ORNAMENT_BOUNDING_RADII`.

**Reusable in Phase 5B:** `TREE_SLOTS` (read-only), `ORNAMENT_BOUNDING_RADII`, `detectWebGLSupport()` (enhanced with context cleanup), `TreeErrorBoundary` + `next/dynamic(..., { ssr: false })` pattern, `TreeFallback2D`, and `HomepageWishTreeSection` wrapper structure.

---

## 5. Homepage Integration Options

Evaluated four options at the existing `src/app/page.tsx` integration point (`InteractiveChristmasObjects` → `HomepageWishTreeSection` → `Twelve Days of Magnificat`):

| Criterion | Option A: Replace 2D with 3D | Option B: User-Selectable 2D/3D | Option C: Auto-Select 3D w/ 2D Fallback | Option D: Explicit Feature-Flagged 3D (`site.tree_hero_mode = "3d"`) w/ Auto 2D Fallback & User 2D/List Toggle |
|---|---|---|---|---|
| **Reliability** | Low (WebGL failure breaks wishes) | Medium | High | **Highest** (instant rollback to `"2d"` or `"legacy"` + automatic 2D fallback) |
| **User Experience** | Poor on unsupported devices | Good, but extra cognitive step if default is 2D | Good, no escape hatch if 3D is sluggish | **Best** (3D by default when flag=`"3d"` & WebGL OK, plus user toggle to 2D/List) |
| **Accessibility** | Fails WCAG if 3D-only | Accessible if 2D/List available | Needs 2D/List alternative | **Strong** (persistent 2D/Semantic List switch + keyboard/dialog parity) |
| **Performance** | High mobile risk | Good if 3D lazy-loaded | Risky on weak mobile GPUs | **Controlled** (viewport/lazy load + instant user switch to 2D + DPR/frameloop caps) |
| **Complexity** | Low | Medium | Medium | Medium |
| **Maintainability** | Poor | Good | Good | **High** (cleanly extends Phase 5A `HomepageWishTreeSection`) |

---

## 6. Recommended Architecture

**Recommend Option D: Explicit Feature-Flagged `"3d"` Mode (`site.tree_hero_mode = "3d"`) with Automatic 2D Fallback (`TreeFallback2D`) and User-Accessible 2D / Semantic List Toggle.**

Why Option D is safest for Magnificat 2026:
1. **Zero-risk rollout & instant rollback:** Admins/owners can keep `"legacy"` or `"2d"` active until host DB migration and Phase 5B QA are signed off, then enable `"3d"` without redeploying.
2. **Guaranteed wish accessibility:** If WebGL is unavailable, context is lost, dynamic import fails, or a user prefers 2D/keyboard/screen-reader mode, `HomepageWishTreeSection` seamlessly renders `TreeFallback2D` (zero lost functionality).
3. **Zero bundle impact when off:** Using `next/dynamic(..., { ssr: false })` inside a `"3d"` branch ensures Three.js / R3F is **never** fetched or hydrated in `"legacy"` or `"2d"` modes, nor when WebGL is unsupported.

---

## 7. Feature-Flag Analysis (`site.tree_hero_mode`)

- `SITE_TREE_HERO_MODE_SETTING_KEY = "site.tree_hero_mode"` and `TREE_HERO_MODES = ["3d", "2d", "legacy"]` already exist in `src/lib/validation/tree-wish-schemas.ts` (`parseTreeHeroMode` already parses `"3d"`).
- Currently, `resolvePhase5AHomepageTreeMode()` in `src/server/services/public-site.service.ts` intentionally coerces `"3d"` → `"legacy"`.
- In Phase 5B, `public-site.service.ts` only needs to return `"3d"` (from `parseTreeHeroMode`), and query `getPublicTreeWishes()` for `mode === "2d" || mode === "3d"`, while `"legacy"` continues to skip `TreeWish` queries completely.
- **No new settings infrastructure, DB tables, migrations, permissions, or admin UI changes are required.**

---

## 8. WebGL Failure & Fallback Audit

| Failure Scenario | Handled Today (Phase 2/5A)? | Fallback Reliable? | Can Homepage Crash? | User Retains Wish Access? | Required in Phase 5B |
|---|---|---|---|---|---|
| WebGL unavailable / disabled | Yes (`detectWebGLSupport()`) | Yes (`TreeFallback2D`) | No | Yes | Route fallback to `TreeFallback2D` + shared wish dialog |
| GPU context creation failure | Partial (`Canvas onError`) | Needs `TreeFallback2D` | No (`TreeErrorBoundary`) | Yes (once routed to `TreeFallback2D`) | Ensure `onWebGLError` switches state to `TreeFallback2D` |
| WebGL context lost during render | **No** | No | Possible blank canvas | Lost unless handled | Attach `webglcontextlost` (`preventDefault`) & switch to `TreeFallback2D` |
| Three.js init / Canvas render error | Yes (`TreeErrorBoundary`) | Yes (if fallback is `TreeFallback2D`) | No | Yes | Wire `TreeErrorBoundary` fallback to `TreeFallback2D` |
| Dynamic import / chunk load failure | **No** (no chunk error handler) | Needs boundary | Unhandled promise/error | Lost unless caught | Wrap `dynamic()` inside `TreeErrorBoundary` |
| Mobile GPU / low-memory / slow render | Partial (DPR `[1, 1.5]`) | User needs escape hatch | Risk of jank | Yes if 2D switch exists | Visible `"Switch to 2D / List View"` control + IntersectionObserver pause |
| Reduced-motion preference | Yes (`autoRotate={!reducedMotion}`) | Yes | No | Yes | Also set `frameloop="demand"` when reduced-motion or off-screen |
| User switching 3D ↔ 2D | **No** | N/A | N/A | N/A | Add `"3D View" / "2D Tree View" / "Semantic List View"` control |

---

## 9. Performance Audit — Oracle Free Tier & Mobile First

- **Backend (Oracle Free Tier):**
  - Phase 5B reuses SSR `getPublicHomepageSnapshot()` → `getPublicTreeWishes()` (1 query total in `"2d"`/`"3d"`, 0 queries in `"legacy"`).
  - **Zero** additional API requests, **zero** polling, **zero** server-side WebGL/3D rendering. Server load is identical to Phase 5A.
- **Frontend & Mobile GPU Risks:**
  1. **Bundle size:** `three` + `@react-three/fiber` + `@react-three/drei` is substantial; must be strictly behind `next/dynamic(..., { ssr: false })` AND only mounted when `treeHeroMode === "3d"` AND `webglAvailable && viewMode === "3d"`.
  2. **Draw calls:** Current `TreeCanvas.tsx` creates 150 separate `<meshStandardMaterial>` objects. Phase 5B should share the 14 `MeshStandardMaterial` instances (or use `InstancedMesh` / merged groups) to cut draw calls from ~155 down to ~18–25.
  3. **Render loop & battery:** Replace `frameloop="always"` with `frameloop="demand"` when `reducedMotion` is active or when the tree section is outside the viewport (`IntersectionObserver`), plus `shadows={false}` and `dpr={isMobileViewport ? [1, 1.5] : [1, 2]}`.
  4. **Memory cleanup:** Dispose all `BufferGeometry` and `Material` instances on unmount and release the probe context in `detectWebGLSupport()`.

---

## 10. Accessibility Audit

A 3D `<canvas>` alone cannot satisfy WCAG 2.1 AA for keyboard navigation and screen readers across 150 ornaments. Phase 5B **must** include:
1. **Persistent View Switcher:** `"3D Tree"` / `"2D Tree"` / `"Semantic List"` buttons (with `aria-pressed`) so keyboard-only and screen-reader users can immediately use `TreeFallback2D` or `<ol>` Semantic List View.
2. **Live Wish Count:** Shared `role="status" aria-live="polite"` count (`N published wishes displayed across 150 fixed ornament slots`).
3. **Shared Accessible Wish Dialog:** Clicking a 3D ornament opens the exact same accessible `<dialog>` (with focus trap/move and focus restoration) used by `TreeFallback2D`.
4. **Reduced Motion:** Honors `prefers-reduced-motion` and `AnimationPreferenceProvider` (disables `autoRotate`, switches to `frameloop="demand"`).
5. **Automatic Fallback:** Any WebGL/runtime failure silently transitions to `TreeFallback2D` with a polite status notice (`role="status"`).

---

## 11. Data & Privacy Audit

- Phase 5B reuses `PublicTreeWishDto` (`id`, `ornamentType`, `message`, `displayName`, `slotIndex`, `createdAt`) from `getPublicTreeWishes()`.
- `authorId`, `email`, `moderationStatus`, `moderationReason`, `moderatedAt`, `moderatedBy`, `HIDDEN_BY_MODERATOR` rows, and unpublished wishes are **never** queried or passed to the client.
- Both 2D and 3D renderers consume `TREE_SLOTS` read-only: published wishes occupy their exact `slotIndex`, while empty and hidden slots remain reserved without compaction.

---

## 12. Database Migration Readiness

- Migration `prisma/migrations/20261129000000_tree_wish/migration.sql` is **NOT** applied to `127.0.0.1:5432/magnificate`.
- **Without migration:**
  - `"legacy"` mode: Fully functional (`0` `TreeWish` queries).
  - `"2d"` mode: Degrades gracefully (`treeWishError: true` alert banner; rest of `/` intact).
  - `"3d"` mode: Would also degrade gracefully via the same `try/catch` in `getPublicHomepageSnapshot()`, showing the error banner instead of 3D/2D ornaments.
- **Prerequisites before enabling `"3d"` (or `"2d"`) in production/host:**
  1. Verified PostgreSQL backup (`pg_dump`).
  2. Owner-authorized `prisma migrate deploy` (or equivalent migration execution) for `20261129000000_tree_wish`.
  3. Post-migration verification that `TreeWish` and `TreeConfiguration` tables exist with the `wishCount` row/constraints intact.

---

## 13. Security & CSP Audit

Inspected `next.config.ts`:
- Production CSP: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
- **Sufficiency:** **Sufficient as-is** for bundled Three.js + R3F + Drei using procedural/local geometries and materials (`next/dynamic` loads same-origin chunks under `'self'`, no `eval` or external URLs).
- **Constraint for Phase 5B:** Do **not** introduce external CDN textures/HDRIs, Draco/Basis WASM decoders from CDNs, or `eval`-based shaders, as those would violate `connect-src 'self'` / `script-src` and require CSP changes.

---

## 14. Proposed Testing Strategy

- **Unit:** `resolveHomepageTreeMode` (`legacy`/`2d`/`3d`/invalid/missing), `TreeFallback2D` slot parity with 3D wish mapping, `detectWebGLSupport()` cleanup.
- **Integration (`@prisma/dev`):** `getPublicHomepageSnapshot` in `"3d"` mode returns `PublicTreeWishDto[]` only (`PUBLISHED`), `"legacy"` performs 0 queries, DB failure sets `treeWishError: true`.
- **Playwright E2E + Axe:** Desktop (`1280×800`) and emulated mobile (`Pixel 7`), WebGL-enabled 3D mount, WebGL-disabled/simulated-failure automatic fallback to `TreeFallback2D`, `webglcontextlost` recovery to 2D, user toggle (`3D` ↔ `2D` ↔ `Semantic List`), empty/published/hidden wishes, CTA eligibility, and `0` Axe violations / `0` horizontal overflow.
- **Performance Targets (Proposed — not yet measured on `/`):**
  - `"legacy"` / `"2d"` mode: `0 KB` Three.js JS transferred on `/`.
  - `"3d"` mode: Three.js chunk loaded strictly asynchronously (`ssr: false`), draw calls `< 40`, `shadows={false}`, DPR capped at `[1, 1.5]` mobile / `[1, 2]` desktop, `0` console/page errors.

---

## 15. Staged Implementation Plan (Future Phase 5B — Not Authorized)

- **Stage 5B-0 — Prerequisites:** Confirm Phase 5A acceptance, take PostgreSQL backup, obtain owner authorization & verify `20261129000000_tree_wish` migration, verify baseline `/` performance.
- **Stage 5B-1 — Architecture & Feature Flag:** Extend `resolvePhase5AHomepageTreeMode` → `resolveHomepageTreeMode` supporting `"3d"`; design `HomepageWishTreeSection` with `"3d"` / `"2d"` / `"list"` state + automatic 2D fallback.
- **Stage 5B-2 — 3D Renderer Upgrade:** Refactor/replace placeholder `TreeCanvas` to accept `wishes: PublicTreeWishDto[]`, render published wishes on their exact `TREE_SLOTS`, distinguish reserved/unclaimed slots, wire ornament click → shared wish `<dialog>`, and attach `webglcontextlost` handler.
- **Stage 5B-3 — Optimization:** Share materials/instancing to minimize draw calls, add `IntersectionObserver` + `frameloop="demand"` for reduced-motion/off-screen, verify `detectWebGLSupport()` context disposal.
- **Stage 5B-4 — Verification:** Run unit, integration, Playwright E2E (WebGL on/off/context-lost, desktop + mobile), Axe, `tsc`, `eslint`, and `next build`.
- **Stage 5B-5 — Owner Review:** Full diff review, protected-file verification, performance comparison, and owner acceptance decision.

---

## 16. Risk Register

| Risk | Severity | Likelihood | Evidence | Mitigation | Phase |
|---|---|---|---|---|---|
| Host DB migration absent when `"3d"` enabled | High | High | `20261129000000_tree_wish` unapplied on `127.0.0.1:5432` | Require backup + migration in Stage 5B-0; keep `treeWishError` fallback | 5B-0 |
| WebGL context lost / GPU crash on mobile | Medium | Medium | `TreeCanvas.tsx` has no `webglcontextlost` listener | Listen for `webglcontextlost`, `preventDefault()`, auto-switch to `TreeFallback2D` | 5B-2 |
| Excessive draw calls & battery drain | Medium | High | `TreeCanvas.tsx` creates 150 materials + `frameloop="always"` | Share materials / instancing + `frameloop="demand"` when idle/off-screen | 5B-3 |
| Three.js bundled into `"legacy"` / `"2d"` `/` | High | Low | `HomepageWishTreeSection` currently has 0 Three.js | Gate `next/dynamic(..., { ssr: false })` strictly inside `mode === "3d"` | 5B-1 |
| Accessibility regression (3D-only trap) | High | Medium | `<canvas>` is opaque to keyboard/SR users | Keep persistent 2D/Semantic List toggle + shared `<dialog>` | 5B-1/2 |
| CSP violation from external 3D assets/WASM | Medium | Low | `next.config.ts` restricts `connect-src 'self'` & `script-src` | Use bundled procedural/local geometries only; no external CDNs | 5B-2 |
| Dynamic chunk load failure on poor mobile network | Medium | Low | Mobile network flakiness | Wrap `dynamic()` in `TreeErrorBoundary` falling back to `TreeFallback2D` | 5B-1 |
| Hydration mismatch on WebGL detection | Medium | Medium | SSR has no `window`/`canvas` | Gate 3D mount on `useHydrated()`, render lightweight SSR/loading shell | 5B-1 |
| Public data / hidden wish leak in 3D | High | Low | `PublicTreeWishDto` omits private fields | Pass only `PublicTreeWishDto[]` from `getPublicTreeWishes()` | 5B-2 |

---

## 17. Protected Systems Analysis

The recommended Option D architecture **requires zero changes** to:
- Authentication, permissions (`policy.ts`), member eligibility, `/tree-wishes` submission, admin moderation, logout isolation, `PublicTreeWishDto` privacy contract, `TREE_SLOTS` deterministic coordinates, `/countdown` and `FestivalCountdown.tsx`, existing homepage hero, `prisma/schema.prisma`, existing migrations, `next.config.ts` CSP, or `TreeFallback2D` core behavior.

---

## 18. Outstanding Prerequisites

1. **Owner-verified PostgreSQL backup** of `magnificate` before any schema migration.
2. **Owner-authorized execution & verification** of `prisma/migrations/20261129000000_tree_wish/migration.sql` on the host database.
3. **Owner authorization** to begin Phase 5B implementation (Stage 5B-0 onward).

---

## 19. Final Readiness Decision

## `PHASE 5B READY FOR IMPLEMENTATION PLANNING`

The architecture, constraints, failure modes, accessibility requirements, CSP boundaries, and database prerequisites are fully understood. No blockers prevent planning Phase 5B, provided host database migration (`20261129000000_tree_wish`) is completed with a verified backup before enabling `"3d"` in production.

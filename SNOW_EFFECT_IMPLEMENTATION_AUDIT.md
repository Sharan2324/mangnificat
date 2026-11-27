# MAGNIFICATE 2026 — SITE-WIDE CHRISTMAS SNOWFALL IMPLEMENTATION AUDIT

**Date:** 2026-11-27  
**Scope:** Focused site-wide subtle falling snow UI enhancement + future global animation preference hook  
**Phase Status:** Phase 4 preserved; Phase 5 / pending website features intentionally untouched

---

## 1. Component & Layout Integration Points

- **Root Integration ([`src/app/layout.tsx`](./src/app/layout.tsx)):**
  - Wrapped root `<body>` contents once in `<AnimationPreferenceProvider>` and rendered `<SnowfallOverlay />` once at the application root.
  - Because every application section renders beneath [`src/app/layout.tsx`](./src/app/layout.tsx) (only nested segment layouts are [`src/app/admin/layout.tsx`](./src/app/admin/layout.tsx) and [`src/app/member/layout.tsx`](./src/app/member/layout.tsx)), snowfall persists continuously across client-side `<Link>` transitions across:
    - **Public routes:** `/`, `/gallery`, `/events`, `/events/[slug]`, `/schedule`, `/announcements`
    - **Admin routes:** `/admin`, `/admin/students`, `/admin/events`, `/admin/gallery`, and all admin sub-modules
    - **Club member routes:** `/member`, `/member/tasks`, `/member/events`, `/member/check-in`, `/member/participation`, `/member/submissions`, `/member/announcements`, `/member/activity`
    - **Authentication & account routes:** `/login`, `/invite`, `/account`
- **Shared Global Animation Preference Architecture ([`src/components/branding/AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx)):**
  - Exposes `useAnimationPreference()` (`animationsEnabled`, `prefersReducedMotion`, `effectiveAnimationsEnabled`, `setAnimationsEnabled`, `toggleAnimations`) backed by `localStorage` (`magnificate:animations-enabled`) and `useSyncExternalStore` + `useHydrated()` for zero SSR hydration mismatch.
  - Intentionally renders **no UI toggle** yet — ready for direct consumption by the planned Phase 5 global footer controls without modifying `<SnowfallOverlay />`.

---

## 2. Files Added & Modified

### Created
- [`src/lib/festival/snowfall.ts`](./src/lib/festival/snowfall.ts) — Deterministic stratified snowflake specification generator (`SNOW_DESKTOP_COUNT = 24`, `SNOW_MOBILE_COUNT = 12`).
- [`src/components/branding/AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx) — SSR-safe shared animation preference context & `localStorage`/`matchMedia` sync.
- [`src/components/branding/SnowfallOverlay.tsx`](./src/components/branding/SnowfallOverlay.tsx) — Lightweight `aria-hidden="true"` non-interactive CSS snowfall overlay.
- [`tests/unit/snowfall-effect.test.ts`](./tests/unit/snowfall-effect.test.ts) — Unit & structural tests for bounded particle distribution, mobile/desktop tiers, global preference toggling, root layout integration, and CSS motion/containment rules.
- [`tests/e2e/snowfall-effect.spec.ts`](./tests/e2e/snowfall-effect.spec.ts) — Desktop & mobile Playwright E2E + `@axe-core/playwright` accessibility + hit-testing + reduced-motion + screenshot suite.
- `QA/evidence/snow-effect/*.png` — Desktop & mobile visual evidence captures.
- [`SNOW_EFFECT_IMPLEMENTATION_AUDIT.md`](./SNOW_EFFECT_IMPLEMENTATION_AUDIT.md) — This implementation & verification audit.

### Modified
- [`src/app/layout.tsx`](./src/app/layout.tsx) — Integrated `<AnimationPreferenceProvider>` and `<SnowfallOverlay />` once globally; raised inner `<header>` and `<footer>` bars to `relative z-30` (preserving `.skip-link:focus` at `z-50`).
- [`src/app/globals.css`](./src/app/globals.css) — Added composited `.magnificate-snow-layer` / `.magnificate-snowflake` CSS rules, responsive `@media (min-width: 48rem)` particle scaling, `@media (prefers-reduced-motion: no-preference)` / `reduce` rules, `@media (forced-colors: active)` hiding, `@layer components` elevation (`z-index: 30`) for interactive controls inside `<main>`, and sticky admin table header adjustment (`z-index: 31`).
- [`src/components/public/ChristmasGalleryTree.tsx`](./src/components/public/ChristmasGalleryTree.tsx) — Removed the intermediate `z-10` container trap and elevated Polaroid photo buttons (`z-30`) so photographs sit crisp above falling snow while the Deep Wine Burgundy stage receives subtle snowfall.
- [`next.config.ts`](./next.config.ts) — Added dev-only `webpack` `watchOptions.ignored` patterns (`.next-e2e`, `.prisma-dev`, `QA`, `test-results`, `playwright-report`) so writing E2E PNG evidence under `QA/` cannot race `.next-e2e` manifest reads between sequential Playwright specs (`npm run build` / production unchanged).
- [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) — Recorded snowfall UI integration and post-edit verification counts.

---

## 3. Snowfall Behavior & Performance Decisions

- **Pure CSS Composited Animation (Zero Heavy Dependencies):** Uses CSS `@keyframes magnificat-snowfall-drift` animating only `transform: translate3d(...)` and `opacity` — no Three.js, WebGL, canvas loops, `requestAnimationFrame` React state updates, timers, scroll listeners, or resize listeners.
- **Deterministic Staggered Initial Paint:** Uses negative `animation-delay` across `[-0.10 * duration, -0.84 * duration]` with `duration` in `15s–26s`, size `3.2px–5.5px`, opacity `0.34–0.58`, and horizontal drift `-24px..+24px`, producing seamless continuous snowfall immediately on initial paint with zero hydration mismatch.
- **Responsive Particle Budget:** Renders `24` snowflakes total (`12` `core` + `12` `desktop`), hiding `[data-snowflake-tier="desktop"]` below `48rem` via CSS so mobile viewports render only `12` gentle flakes without JavaScript viewport polling.
- **Cross-Background Subtlety (Burgundy & Light Parchment):** Uses soft off-white `rgba(255, 252, 247, 0.94)` paired with a delicate hairline `1px solid rgba(196, 166, 146, 0.24)` edge (avoiding heavy blurs, drop shadows, or `radial-gradient` / `box-shadow` raster layers) so flakes feel softly luminous on Deep Wine Burgundy (`#54182F`) while remaining gently perceptible without dark specks on warm parchment/white (`#FDF8EE` / `#FFFFFF`).
- **Stacking Context & Containment:**
  - `.magnificate-snow-layer` uses `position: fixed; inset: 0; z-index: 20; pointer-events: none; overflow: hidden; overflow: clip; contain: layout style paint;` — guaranteeing zero layout shift, zero horizontal overflow, and zero pointer interception.
  - Interactive UI layers sit strictly above snow (`z-20`): `<header>` & `<footer>` bars (`z-30`), interactive controls inside `<main>` via `@layer components` (`z-30`), gallery Polaroid photo buttons (`z-30`), sticky table headers (`z-31`), `.skip-link:focus` (`z-50`), `BrandLoadingScreen` (`z-50`), and native `<dialog>` lightboxes/drawers in the browser Top Layer.

---

## 4. Accessibility Implementation

- **Screen Readers & Keyboard Navigation:** `<SnowfallOverlay />` renders `aria-hidden="true"` with `pointer-events: none` and non-focusable `<span>` nodes only — completely skipped by screen readers and sequential keyboard navigation (`Tab`), while passing `document.elementFromPoint` hit checks and `@axe-core/playwright` (`0` violations) on all tested pages.
- **Reduced Motion (`prefers-reduced-motion`):** Motion keyframes apply strictly inside `@media (prefers-reduced-motion: no-preference)`. Under `@media (prefers-reduced-motion: reduce)`, `.magnificate-snow-layer` hides cleanly (`display: none`) and zero CSS snowfall animations run (verified both via `getComputedStyle(...).animationName === "none"` and `document.getAnimations()` in Playwright).
- **High Contrast (`forced-colors: active`):** Decorative snowfall hides cleanly (`display: none`) to preserve system contrast readability.

---

## 5. Verification Results & Visual Evidence

All checks ran cleanly **after the final edit**:

- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run build` (`next build --webpack`): **PASS** (compiled in `12.4s`, TypeScript finished `4.3s`, `(6/6)` static pages in `444ms`)
- `npm run test` (Vitest): **PASS** (`24 / 24` files, `82 / 82` tests passed in `296.42s`, including `tests/unit/snowfall-effect.test.ts` `3 / 3`)
- `npm run test:e2e` (Playwright + `@axe-core/playwright` across `chromium-desktop` `1280×800` & `chromium-mobile` `Pixel 7`): **PASS** (`20 / 20` tests passed in `7.4m`, including `tests/e2e/snowfall-effect.spec.ts` covering `/`, `/gallery`, `/events/[slug]`, `/admin`, `/admin/students`, `/member`, `/login`, responsive mobile vs desktop particle counts `12` vs `24`, SPA `<Link>` navigation continuity, stacking/clickability, reduced-motion, `localStorage` global pause hook, zero horizontal overflow, and zero Axe violations)

### Screenshots Captured (`QA/evidence/snow-effect/`)
- [`QA/evidence/snow-effect/homepage-desktop.png`](./QA/evidence/snow-effect/homepage-desktop.png)
- [`QA/evidence/snow-effect/gallery-desktop.png`](./QA/evidence/snow-effect/gallery-desktop.png)
- [`QA/evidence/snow-effect/admin-dashboard-desktop.png`](./QA/evidence/snow-effect/admin-dashboard-desktop.png)
- [`QA/evidence/snow-effect/homepage-mobile.png`](./QA/evidence/snow-effect/homepage-mobile.png)

---

## 6. Remaining Items / Boundaries

- **Footer Animation & Music Controls:** Intentionally omitted from visible footer UI per scope; `useAnimationPreference()` in [`src/components/branding/AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx) is ready to wire directly into Phase 5 footer controls.
- **Unchanged Scope:** Database schema/migrations, RBAC/permissions, auth/resending, event visibility, countdown redesign, boot-up page, community features, and Phase 5 work remain untouched.

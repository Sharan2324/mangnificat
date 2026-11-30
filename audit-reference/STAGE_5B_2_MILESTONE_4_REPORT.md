# STAGE 5B-2 · MILESTONE 4 REPORT
## Failure Handling, Accessibility & Browser Hardening

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 4  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## Executive Summary

Milestone 4 validated the Stage 5B-2 3D/2D/List homepage integration in real headless Chromium across desktop (`1280×800`), mobile emulation (`Pixel 7`, `412×915`), and narrow mobile (`360×740`). Real-browser testing caught a critical `InstancedMesh` `args` re-creation bug in `HomepageTree3DCanvas.tsx` that caused renderer stalls under software WebGL, plus a race in `webglcontextlost` test synchronization; both were fixed cleanly. All targeted Playwright + Axe E2E tests (`6 / 6`), Vitest unit tests (`24 / 24`), TypeScript (`0` errors), ESLint (`0` errors/`0` warnings), and `next build` (`exit 0`) pass.

---

## Initial Git State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Existing dirty changes:** `147` status lines (`git status --short`), preserving all pre-existing Phase 0–5A and Milestone 1–3 work.

---

## Dependencies

- **Added:** **None (`0` packages added or upgraded).**
- Existing installed tooling used: `@playwright/test` (`^1.65.1`), `@axe-core/playwright` (`^4.14.1`).

---

## Browser Testing Environment

- **Playwright:** `@playwright/test` `^1.65.1` + `@axe-core/playwright` `^4.14.1`
- **Desktop project:** `chromium-desktop` (`Desktop Chrome`, `1280×800`)
- **Mobile emulation:** `chromium-mobile` (`Pixel 7`, `412×915`) + narrow viewport check (`360×740`)
- **Database/Server:** Isolated `@prisma/dev` PostgreSQL + Next.js server (`scripts/run-e2e.ts`) on `http://127.0.0.1:3100`.

---

## Test Results

| Area | Test | Result | Evidence |
|---|---|---|---|
| **Legacy mode** | Section hidden, `0` Three.js chunks, `0` Axe violations | **PASS** | `homepage-tree-5b.spec.ts` (desktop `18.6s`, mobile `24.8s`) |
| **2D mode** | `TreeFallback2D` renders, `0` Three.js chunks, `0` Axe violations | **PASS** | `homepage-tree-5b.spec.ts` + `homepage-tree-5a.spec.ts` (desktop `15.1s`, mobile `9.5s`) |
| **3D mode** | `HomepageTree3DCanvas` mounts `<canvas>`, `aria-pressed="true"`, `data-webgl-ready="true"` | **PASS** | `homepage-tree-5b.spec.ts` (desktop & mobile) |
| **WebGL unavailable** | `getContext` returns `null` → 2D fallback notice, `TreeFallback2D` visible, 3D button disabled | **PASS** | `homepage-tree-5b.spec.ts` (desktop & mobile) |
| **Context loss** | `webglcontextlost` dispatched → 2D fallback notice, `TreeFallback2D` visible, 3D button disabled, `0` retries | **PASS** | `homepage-tree-5b.spec.ts` (desktop & mobile) |
| **Dynamic chunk loading** | `0` Three.js chunks in Legacy & 2D; async load in 3D | **PASS** | `homepage-tree-5b.spec.ts` network response assertions |
| **View switching** | All 6 transitions (`3D→2D`, `2D→List`, `List→3D`, `3D→List`, `List→2D`, `2D→3D`) + corrupted `localStorage` | **PASS** | `homepage-tree-5b.spec.ts` + `homepage-tree-controller.test.ts` |
| **Accessibility** | `@axe-core/playwright` (`0` violations across Legacy, 2D, 3D, List, WebGL fallback, reduced motion) | **PASS** | `homepage-tree-5b.spec.ts`, `homepage-tree-5a.spec.ts` |
| **Keyboard & Dialog focus** | `"Read Wish"` → `<dialog>` opens → `Close` focused → `Escape` closes → focus restored to `"Read Wish"` | **PASS** | `homepage-tree-5b.spec.ts` + `homepage-tree-5a.spec.ts` |
| **Reduced motion** | `emulateMedia({ reducedMotion: "reduce" })` + switcher + Axe | **PASS** | `homepage-tree-5b.spec.ts` |
| **Mobile & overflow** | `Pixel 7` (`412×915`) + narrow (`360×740`) `scrollWidth <= innerWidth` | **PASS** | `homepage-tree-5b.spec.ts` |
| **Console / page errors** | `pageerror` array empty (`[]`) across all scenarios | **PASS** | `homepage-tree-5b.spec.ts` |
| **Network chunk failure** | Explicit `_next/static/chunks` abort simulation in browser | **NOT RUN** | Covered by `Tree3DErrorBoundary` unit/source contract; explicit Playwright route-abort test deferred to Milestone 5 if desired |

---

## Accessibility Findings

- Zero Axe violations across desktop (`1280×800`), `Pixel 7` (`412×915`), and narrow mobile (`360×740`) in Legacy, 2D, 3D, Semantic List, WebGL-unavailable fallback, and `prefers-reduced-motion: reduce`.
- Focus movement into `<dialog>`, `Escape` dismissal, and focus restoration to the triggering control passed in both `TreeFallback2D` (`homepage-tree-5a.spec.ts`) and `HomepageWishTreeSection` Semantic List (`homepage-tree-5b.spec.ts`).

---

## Performance Findings

- **Measured:**
  - Zero Three.js / `HomepageTree3DCanvas` JS chunks transferred in `legacy` and `2d` modes (`homepage-tree-5b.spec.ts` response listener).
  - After memoizing `InstancedMesh` `args`, full desktop 3D + all 6 transitions + Axe + fallback suite completed in `18.6s` (and `24.8s` on mobile emulation), down from a `300s` timeout caused by `InstancedMesh` reconstruction.
- **Estimated / Not yet measured in browser:** Live `gl.info.render.calls` count (`8–23` theoretical draw calls) and GPU heap retention were not directly asserted in Playwright (deferred to Milestone 5).

---

## Bugs Found & Fixes Applied

1. **Bug 1 — Unmemoized `InstancedMesh` `args` array in `HomepageTree3DCanvas.tsx`:** Passing inline `args={[geometry, material, count]}` caused R3F to reconstruct `THREE.InstancedMesh` on re-renders, stalling software WebGL (`SwiftShader`).
   - **Fix:** Memoized `instancedArgs` and `emptyArgs` with `useMemo` in `src/components/tree/HomepageTree3DCanvas.tsx`.
2. **Bug 2 — `data-webgl-ready` observability in `HomepageTree3DCanvas.tsx`:** `<canvas>` appears in DOM before R3F's `onCreated` finishes attaching `webglcontextlost`.
   - **Fix:** Added `canvasReady` state and `data-webgl-ready={canvasReady ? "true" : "false"}` on the canvas container in `src/components/tree/HomepageTree3DCanvas.tsx`.
3. **Test Alignment — `tests/e2e/homepage-tree-5a.spec.ts`:** Step 6 previously expected `"3d"` mode to fall back to `"legacy"` (Phase 5A contract). Updated to expect `homepage-wish-tree-section` to be visible in `"3d"` mode.

---

## Remaining Risks

- Explicit Playwright network-abort test on the async `HomepageTree3DCanvas` JS chunk was not executed separately (though `Tree3DErrorBoundary` wraps the `dynamic()` boundary).
- Physical mobile device testing was not performed (emulated `Pixel 7` and `360×740` only).

---

## Protected Files

Verified untouched (`0` new Milestone 4 changes): `src/lib/festival/tree-slots.ts`, `next.config.ts`, `src/components/tree/TreeCanvas.tsx`, `src/components/tree/ChristmasTreePreview.tsx`, `src/app/countdown/page.tsx`, `src/app/tree-preview/page.tsx`, `src/components/tree/TreeFallback2D.tsx`, `src/components/tree/TreeWishDetailDialog.tsx`, `src/lib/festival/tree-ornament-geometry.ts`, `src/lib/permissions/policy.ts`, `prisma/schema.prisma`, `prisma/migrations/*`, `.env`.

---

## Regression Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/components/tree/HomepageTree3DCanvas.tsx tests/e2e/homepage-tree-5b.spec.ts tests/e2e/homepage-tree-5a.spec.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest Unit** | `npx vitest run tests/unit/homepage-tree-controller.test.ts tests/unit/homepage-tree-3d.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts` | `0` | **PASS** (`6 / 6` files, `24 / 24` tests) |
| **Playwright E2E (5B)** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop` & `--project=chromium-mobile` | `0` | **PASS** (`2 / 2`: desktop `18.6s`, mobile `24.8s`) |
| **Playwright E2E (5A + Countdown)** | `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts` | `0` | **PASS** (`4 / 4` in `1.1m`) |
| **Production Build** | `npm run build` (`next build --webpack`) | `0` | **PASS** (compiled in `8.7s`, TypeScript `4.8s`, static pages `524ms`) |

---

## Git Safety, Feature Flag & Database Confirmation

- **Git:** No destructive commands, no staging, no commits, no deployments.
- **Feature Flag:** `site.tree_hero_mode` remains unset (`"legacy"` default) on the local host database.
- **Database:** No host database writes, migrations, or schema changes occurred in Milestone 4 (all E2E runs used isolated `@prisma/dev` instances).

**Milestone 4 is complete and awaiting external review and approval.**

# MAGNIFICAT — STAGE 5B-2 MILESTONE 2 REPORT
## Production 3D Tree Renderer (`HomepageTree3DCanvas`)

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 2  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## A. Status

**`PASS`** *(non-WebGL unit, static, and type checks passed; live WebGL/browser visual rendering is deferred to Milestone 3/4 Playwright E2E integration).*

---

## B. Scope

Implemented the standalone production 3D Christmas tree renderer (`HomepageTree3DCanvas.tsx`) and its pure deterministic slot/policy helpers (`homepage-tree-3d.ts`), plus unit tests (`homepage-tree-3d.test.ts`). **Not integrated into `HomepageWishTreeSection` or `/` yet** (reserved for Milestone 3), and `site.tree_hero_mode` remains `"legacy"`.

---

## C. Files Changed / Created

| File | Action | Purpose & Necessity |
|---|---|---|
| `src/lib/festival/homepage-tree-3d.ts` | Created | Pure deterministic 150-slot wish mapping (`buildDeterministicSlotMap3D`), defensive validation, and `resolveTree3DFrameloop` / `resolveTree3DDpr` / `resolveTree3DCamera` policies (zero Three.js imports for clean unit testing). |
| `src/components/tree/HomepageTree3DCanvas.tsx` | Created | Production R3F `<Canvas>` tree renderer with 4-tier procedural evergreen, plinth, trunk, apex star, instanced empty/published ornaments, selection highlight, WebGL context-loss handling, `IntersectionObserver` + `visibilitychange`, reduced motion, and GPU disposal. |
| `tests/unit/homepage-tree-3d.test.ts` | Created | 6 unit tests verifying deterministic 150-slot mapping, defensive invalid/duplicate handling, frameloop/motion/visibility policy, DPR/camera responsiveness, and zero external CDN/WASM/`eval` usage. |

---

## D. Renderer Architecture

- **Scene composition:** Grounded plinth + trunk + 4 layered evergreen foliage cones (`FOLIAGE_BASE_Y` to `FOLIAGE_TOP_Y`) + golden octahedral apex star (`TREE_HEIGHT + 0.12`) + warm directional/point/ambient lighting (`shadows={false}`).
- **Camera & responsive framing:** `resolveTree3DCamera(isMobileViewport)` sets `[0, 2.0, 5.2]` (`fov: 44`) on desktop and `[0, 2.0, 5.9]` (`fov: 48`) on mobile, with `OrbitControls` (`enablePan={false}`, bounded `minDistance`/`maxDistance`).
- **Ornament representation & instancing:**
  - Empty/reserved slots (`emptySlots`): **1** `THREE.InstancedMesh` (`SphereGeometry(0.034, 10, 8)` + muted gold transparent material, non-interactive).
  - Published wishes (`publishedByType`): **1** `THREE.InstancedMesh` per active `OrnamentType` (max 14), sharing 1 geometry (`createPlaceholderOrnamentGeometry(type)`) and 1 `MeshStandardMaterial` per type, handling `onClick` via `event.instanceId`.
  - Selected ornament: scaled (`1.32×`) in its instance matrix + 1 translucent wireframe highlight halo mesh.
- **Interaction interface for Milestone 3:** `HomepageTree3DCanvasProps` exposes `{ wishes, selectedWishId, onSelectWish, onCanvasReady, onWebGLError }`.

---

## E. Deterministic Slot Mapping

- `buildDeterministicSlotMap3D()` iterates `TREE_SLOTS` (150 positions) in exact order without compaction, randomization, or reordering.
- Maps wishes by `slotIndex` (`1..150`) and defensively ignores invalid, non-integer, out-of-range (`< 1` or `> 150`), malformed, or duplicate `slotIndex` entries without crashing.

---

## F. Privacy

- Accepts `readonly PublicTreeWishDto[]` only.
- Empty and hidden slots are both placed in `emptySlots` and rendered identically as subtle non-interactive reserved markers — the renderer never accesses, infers, or exposes moderation status or private author data.

---

## G. Performance

- **Instanced:** All empty/reserved slots (`1` `InstancedMesh`) and all published ornaments grouped by `OrnamentType` (`<= 14` `InstancedMesh`es).
- **Shared:** 1 geometry + 1 material per active `OrnamentType`; 1 geometry + 1 material for empty slots.
- **Not instanced:** Plinth (1), trunk (1), 4 foliage tiers (4), apex star (1), and optional selection halo (0–1) — unique structural meshes (`7–8` draw calls).
- **Theoretical draw calls:** `8` (empty tree) to `23` (all 14 ornament types + selection halo). **Live WebGL `gl.info.render.calls` was NOT measured in this headless unit stage** and will be measured in Milestone 4/5 Playwright WebGL tests.

---

## H. WebGL Resilience

- `<Canvas onError>` invokes `onWebGLError`.
- `onCreated` attaches `webglcontextlost` (`event.preventDefault()` → `onWebGLError`) and `webglcontextrestored` listeners on `gl.domElement` and cleans them up on unmount.
- All `BufferGeometry` and `MeshStandardMaterial` resources created in `useMemo` are explicitly `.dispose()`d on unmount; `document.body.style.cursor` is reset on cleanup.

---

## I. Accessibility & Reduced Motion

- Integrates `useAnimationPreference()` (`prefersReducedMotion || !effectiveAnimationsEnabled`), `IntersectionObserver`, and `document.visibilityState` (`visibilitychange`).
- `resolveTree3DFrameloop` switches `<Canvas>` to `frameloop="demand"` and disables `OrbitControls` `autoRotate` whenever `reducedMotion`, offscreen (`!isInViewport`), or `document.hidden` is true.
- Caps mobile DPR to `[1, 1.5]` and disables `antialias` on `< 768px` viewports.

---

## J. Tests

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/lib/festival/homepage-tree-3d.ts src/components/tree/HomepageTree3DCanvas.tsx tests/unit/homepage-tree-3d.test.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest (Unit)** | `npx vitest run tests/unit/homepage-tree-3d.test.ts tests/unit/tree-renderer.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts` | `0` | **PASS** (`5 / 5` files, **`19 / 19` tests passed**) |

---

## K. Regression Verification

- Verified existing `tree-renderer.test.ts` (`3/3`), `tree-fallback-2d.test.ts` (`5/5`), `homepage-tree-5a.test.ts` (`4/4`), and `homepage-tree-5b-m1.test.ts` (`1/1`) alongside the `6` new `homepage-tree-3d.test.ts` tests.
- Live WebGL rendering, browser E2E, and `gl.info.render.calls` measurements were not run in Milestone 2 (not yet mounted on `/` or `/tree-preview`).

---

## L. Protected Files

Verified untouched (`0` diff in Milestone 2): `src/lib/festival/tree-slots.ts`, `next.config.ts`, `src/components/tree/TreeCanvas.tsx`, `src/components/tree/ChristmasTreePreview.tsx`, `src/app/countdown/page.tsx`, `src/app/tree-preview/page.tsx`, `src/app/page.tsx` *(pre-existing Phase 5A diff only; untouched in Milestone 2)*, `src/lib/permissions/policy.ts`, `prisma/schema.prisma`, `prisma/migrations/*`.

---

## M. Git State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **No staging, no commits, no destructive Git operations.**

---

## N. Limitations

- Live WebGL canvas rendering, `webglcontextlost` browser simulation, and live `gl.info.render.calls` measurement have not yet been executed because `HomepageTree3DCanvas` is intentionally unmounted until Milestone 3.

---

## O. Next Milestone (Milestone 3 — Not Implemented)

Milestone 3 will wire `HomepageTree3DCanvas` into `HomepageWishTreeSection` via `next/dynamic(..., { ssr: false })`, `TreeErrorBoundary`, `detectWebGLSupport()`, `3D / 2D / Semantic List` switcher with `localStorage` (`magnificat:tree-view-mode`), automatic fallback to `TreeFallback2D`, and shared `<TreeWishDetailDialog />`, while keeping `site.tree_hero_mode = "legacy"`.

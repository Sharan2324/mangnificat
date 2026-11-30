# MAGNIFICAT — STAGE 5B-1: 3D TREE ARCHITECTURE & IMPLEMENTATION DESIGN LOCK REPORT

**Date:** 2026-11-29 (IST)  
**Stage:** Stage 5B-1 — 3D Tree Architecture & Implementation Design Lock (Design Only; No Implementation)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

- **Locked Architecture:** **Option D — Feature-Flagged `"3d"` Mode (`site.tree_hero_mode`) with Dynamic 3D Renderer (`ssr: false`), Automatic 2D Fallback (`TreeFallback2D`), and Persistent User Mode Switcher (`3D` / `2D` / `List`).**
- **Readiness Status:** **`READY FOR STAGE 5B-2 IMPLEMENTATION`** — database migration `20261129000000_tree_wish` is applied and verified (`Stage 5B-0C`), Phase 5A 2D integration is accepted, and all required contracts (`TREE_SLOTS`, `PublicTreeWishDto`, `useAnimationPreference`, `useHydrated`, `next.config.ts` CSP) are verified.
- **No implementation, file edits, DB changes, or feature activation occurred in this stage.**

---

## 2. Repository Inspection

Directly inspected current repository implementations:
- `src/app/page.tsx`: Async Server Component computing `canAccessMemberSections = canAccessClubCommunityAndGallery(authUser)` and `snapshot = await getPublicHomepageSnapshot(authUser)`, rendering `<HomepageWishTreeSection />` between `<InteractiveChristmasObjects />` and the 12-day festival grid.
- `src/server/services/public-site.service.ts`: `resolvePhase5AHomepageTreeMode()` coerces `"3d"` → `"legacy"`; `getPublicTreeHeroMode()` queries `PlatformSetting` (`key: "site.tree_hero_mode"`, `isPublic: true`) with `try/catch` → `"legacy"`; `getPublicHomepageSnapshot()` skips `getPublicTreeWishes()` in `"legacy"` and isolates `getPublicTreeWishes()` errors in `"2d"` (`treeWishError: true`).
- `src/lib/validation/tree-wish-schemas.ts`: Already defines `SITE_TREE_HERO_MODE_SETTING_KEY = "site.tree_hero_mode"`, `TREE_HERO_MODES = ["3d", "2d", "legacy"]`, `DEFAULT_TREE_HERO_MODE = "legacy"`, `parseTreeHeroMode()`, and `PublicTreeWishDto` (`id`, `ornamentType`, `message`, `displayName`, `slotIndex`, `createdAt`).
- `src/lib/festival/tree-slots.ts`: Pure deterministic 150-slot layout (`TREE_SLOTS`, `FOLIAGE_BASE_Y = 0.30`, `FOLIAGE_TOP_Y = 3.55`, `TREE_BASE_RADIUS = 1.45`, `TREE_HEIGHT = 3.60`, `ORNAMENT_BOUNDING_RADII`, `CLOCK_EXCLUSION_VOLUME`).
- `src/lib/festival/tree-ornament-meta.ts`: `ORNAMENT_METADATA` for all 14 `OrnamentType` values (`label`, `shortLabel`, `symbol`, `colorHex`, `accentHex`, `description`).
- `src/lib/festival/tree-ornament-geometry.ts`: 14 bounded `BufferGeometry` builders (`createPlaceholderOrnamentGeometry`), `ORNAMENT_PLACEHOLDER_COLORS`, and `detectWebGLSupport()` (note: does not yet call `WEBGL_lose_context` on the temporary probe context).
- `src/components/tree/TreeCanvas.tsx`: Phase 2 placeholder — does not accept `wishes`, renders 150 separate `<meshStandardMaterial>` meshes, lacks `webglcontextlost`, and uses continuous `frameloop="always"`.
- `src/components/tree/ChristmasTreePreview.tsx`: Uses `next/dynamic(..., { ssr: false })`, `TreeErrorBoundary`, `useHydrated()`, `useAnimationPreference()`, and viewport DPR `[1, 1.5]` (mobile) / `[1, 2]` (desktop).
- `src/components/tree/TreeFallback2D.tsx`: Accessible 2D slot view + `<ol>` semantic list view + native `<dialog>` with focus move/restoration, `Arrow`/`Home`/`End`/`Tab` navigation, and `0` Three.js/WebGL imports.
- `src/components/tree/HomepageWishTreeSection.tsx`: Phase 5A wrapper (`treeHeroMode !== "2d"` → `null`, empty state, error alert, `/tree-wishes` CTA, `TreeFallback2D`).
- `src/components/branding/AnimationPreferenceProvider.tsx` & `src/lib/hooks/use-hydrated.ts`: `useAnimationPreference()` exposes `prefersReducedMotion`, `effectiveAnimationsEnabled`; `useHydrated()` uses `useSyncExternalStore`.
- `next.config.ts`: Production CSP (`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`).

---

## 3. Architecture Decision

Lock **Option D: Feature-Flagged `"3d"` Mode (`site.tree_hero_mode`) with Automatic 2D Fallback (`TreeFallback2D`) and Persistent Mode Switcher (`3D` / `2D` / `List`).**

- `"legacy"` → existing homepage, `0` `TreeWish` queries, `0 KB` Three.js.
- `"2d"` → Phase 5A `TreeFallback2D` + Semantic List, `1` `getPublicTreeWishes()` query, `0 KB` Three.js.
- `"3d"` → `HomepageWishTreeSection` enables 3D mode (`ssr: false` dynamic import of `HomepageTree3DCanvas`) when `hydrated && webglAvailable && !threeRuntimeError && activeView === "3d"`, and automatically falls back to `TreeFallback2D` on any WebGL/chunk/runtime failure.

---

## 4. Component Architecture

```text
HomePage (Server Component: src/app/page.tsx)
  └─ getPublicHomepageSnapshot(authUser)  [returns treeHeroMode: "legacy" | "2d" | "3d", treeWishes, treeWishError]
  └─ HomepageWishTreeSection ("use client": src/components/tree/HomepageWishTreeSection.tsx)
       ├─ if treeHeroMode === "legacy" -> null
       ├─ if treeWishError -> role="alert" graceful banner
       ├─ Header + Server-gated CTA (<Link href="/tree-wishes"> if canSubmitWish)
       ├─ Live Wish Count (role="status" aria-live="polite")
       ├─ View Mode Switcher (when treeHeroMode === "3d"): ["3D Tree", "2D Tree", "Semantic List"]
       ├─ Active View:
       │    ├─ "3d" (only when treeHeroMode === "3d" && hydrated && webglSupported && !runtimeError):
       │    │    └─ TreeErrorBoundary (fallback -> TreeFallback2D)
       │    │         └─ dynamic(() => import("./HomepageTree3DCanvas"), { ssr: false })
       │    │              ├─ WebGL context-loss listener + IntersectionObserver visibility
       │    │              ├─ <Canvas frameloop={...} dpr={...} shadows={false}>
       │    │              ├─ Procedural Evergreen Tree + Apex Star
       │    │              ├─ 150 Deterministic Slot Ornaments (shared geometries & materials)
       │    │              └─ OrbitControls (autoRotate={!reducedMotion})
       │    ├─ "2d" (default for treeHeroMode === "2d", fallback for "3d", or user-selected):
       │    │    └─ TreeFallback2D (initialView="tree")
       │    └─ "list" (user-selected):
       │         └─ TreeFallback2D (initialView="list")
       └─ Shared Accessible Wish Dialog (<dialog> with focus move & restoration)
```

---

## 5. Mode Resolution

Update `resolvePhase5AHomepageTreeMode()` → `resolveHomepageTreeMode(rawValue: unknown): TreeHeroMode` (`"legacy" | "2d" | "3d"`) in `public-site.service.ts`:
- `rawValue` parsed via `parseTreeHeroMode(rawValue, DEFAULT_TREE_HERO_MODE)` (`"legacy"` default).
- Missing setting, invalid value, or `getPublicTreeHeroMode()` DB error → `"legacy"`.
- `getPublicHomepageSnapshot()` calls `getPublicTreeWishes()` (wrapped in isolated `.catch()`) **only** when `treeHeroMode === "2d" || treeHeroMode === "3d"`.
- `"legacy"` performs **zero** `TreeWish` queries.

---

## 6. State Transition Diagram

```mermaid
flowchart TD
    Init["SSR / Initial Mount (hydrated=false)"] -->|"treeHeroMode=legacy"| Legacy["Hidden (null)"]
    Init -->|"treeHeroMode=2d"| View2D["2D Tree View (TreeFallback2D)"]
    Init -->|"treeHeroMode=3d (hydrated=true)"| CheckWebGL{"detectWebGLSupport()?"}
    CheckWebGL -->|"false"| Fallback2D["Auto 2D Fallback (3D unavailable notice)"]
    CheckWebGL -->|"true"| CheckPref{"User stored pref = 2d/list?"}
    CheckPref -->|"2d"| View2D
    CheckPref -->|"list"| ViewList["Semantic List View"]
    CheckPref -->|"3d / none"| View3D["3D Canvas Active (Dynamic Import)"]
    View3D -->|"Chunk/Init/Render Error or webglcontextlost"| Fallback2D
    View3D -->|"User clicks 2D Tree"| View2D
    View3D -->|"User clicks Semantic List"| ViewList
    View2D -->|"User clicks Semantic List"| ViewList
    View2D -->|"User clicks 3D Tree (if WebGL OK & no fatal error)"| View3D
    ViewList -->|"User clicks 2D Tree"| View2D
    ViewList -->|"User clicks 3D Tree (if WebGL OK & no fatal error)"| View3D
```

---

## 7. Rendering Architecture

- **Slot Rules:** Consume `TREE_SLOTS` (150 deterministic coordinates) read-only. Map `wishes` by `slotIndex` (`Map<number, PublicTreeWishDto>`). Never compact, reorder, or duplicate slots. Hidden wishes are absent from `PublicTreeWishDto[]`, so their slots render as unclaimed/reserved.
- **Occupied vs. Empty Slots:**
  - **Published wish slots (`wish !== null`):** Rendered at `[slot.x, slot.y, slot.z]` using the ornament's `OrnamentType` geometry & `ORNAMENT_METADATA[type].colorHex`, slightly larger/emissive highlight when selected (`selectedWishId === wish.id`), interactive pointer click + hover cursor.
  - **Empty/reserved slots (`wish === null`):** Rendered via a single `THREE.InstancedMesh` of subtle muted gold/warm-white placeholders (low opacity, non-interactive) so all 150 positions remain structurally readable without competing with published wishes.
- **Geometry & Material Sharing:** Create the 14 `BufferGeometry` instances and 14 `MeshStandardMaterial` instances (plus 1 shared reserved-slot geometry/material) **once** via `useMemo` and dispose all of them in `useEffect` cleanup.

---

## 8. Performance Strategy

| Target | How Achieved | How Measured | Verification Tool |
|---|---|---|---|
| **0 KB Three.js in `"legacy"` / `"2d"`** | `next/dynamic(..., { ssr: false })` only inside `activeView === "3d"` branch | Inspect `_next/static/chunks` network requests on `/` | Playwright network assertion + `next build` bundle output |
| **Under 40 draw calls in 3D** | 1 `InstancedMesh` for all empty slots + shared materials/geometries (or per-type `InstancedMesh` for published wishes) + 1 trunk + 1 foliage + 1 star | Read `gl.info.render.calls` via debug hook/test | Unit/E2E renderer metric assertion |
| **Shadows disabled by default** | `<Canvas shadows={false}>`, no shadow-casting lights | Props inspection + `gl.shadowMap.enabled === false` | Unit/component check |
| **Mobile DPR & antialias cap** | `dpr={isMobileViewport ? [1, 1.5] : [1, 2]}`, `antialias: !isMobileViewport` | Viewport state + Canvas props | Playwright mobile emulation (`Pixel 7`) |
| **No uncontrolled animation loop** | `frameloop={reducedMotion || !isInViewport ? "demand" : "always"}` + `IntersectionObserver` on container + `autoRotate={!reducedMotion}` | Verify `autoRotate` & `frameloop` state under `reducedMotion` / offscreen | Unit + Playwright `emulateMedia({ reducedMotion: 'reduce' })` |
| **Clean GPU disposal** | Dispose `BufferGeometry` + `Material` on unmount; `WEBGL_lose_context` cleanup in `detectWebGLSupport()` | Cleanup hooks in `useEffect` | Unit test + manual DevTools heap check *(unverified until 5B-2)* |

*(All 3D metrics above are **targets** to be measured during Stage 5B-2, not current measurements.)*

---

## 9. WebGL & Failure Strategy

| Scenario | Behavior |
|---|---|
| **WebGL unavailable / disabled** | `detectWebGLSupport()` returns `false` → auto-select `"2d"` (`TreeFallback2D`), disable `"3D Tree"` button with explanatory status (`role="status"`). |
| **WebGL init / Canvas / render exception** | `Canvas onError` or `TreeErrorBoundary` sets `threeRuntimeError = true` → unmounts Canvas, renders `TreeFallback2D`. |
| **Dynamic import / chunk load failure** | `TreeErrorBoundary` wrapping `dynamic()` catches chunk error → renders `TreeFallback2D`. |
| **`webglcontextlost`** | `gl.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); onWebGLError(...); })` → immediately transitions to `TreeFallback2D`. |
| **Context restored policy** | Keep 2D fallback active for the remainder of the page session (`threeRuntimeError` stays `true` rather than risking repeat GPU crash loops). |
| **User switches 3D → 2D or List** | Unmounts `HomepageTree3DCanvas` (disposing GPU geometries/materials & stopping `rAF`) while preserving `selectedWish` dialog parity. |
| **User returns to 3D** | Allowed only if `webglAvailable && !threeRuntimeError`; remounts `HomepageTree3DCanvas` cleanly. |

---

## 10. UX Interaction Design

- **Mode Switcher (`role="group" aria-label="Wish tree display mode"`):**
  - Buttons: `"3D Tree"` (visible/enabled when `treeHeroMode === "3d" && webglAvailable && !threeRuntimeError`), `"2D Tree"`, `"Semantic List"`, each with `aria-pressed={activeView === mode}` and `min-h-11` touch target (no `transition-colors` to preserve instant WCAG AA contrast).
- **Initial Mode & Persistence:**
  - Initial SSR render uses `"2d"` shell (or lightweight placeholder when `treeHeroMode === "3d"`) until `useHydrated()`, avoiding hydration mismatch.
  - Optional `localStorage` key `"magnificat:tree-view-mode"` (`"3d" | "2d" | "list"`) wrapped in `try/catch` (safe if storage disabled); falls back to `"3d"` (when flag=`"3d"` & WebGL OK) or `"2d"`.
- **Shared Wish Dialog:** Lift/share the native `<dialog>` from `TreeFallback2D` (or pass `onSelectWish` / shared dialog component) so clicking a 3D ornament or 2D ornament opens the identical accessible `<dialog>` with `Escape` close and focus restoration.

---

## 11. Data & Privacy Architecture

- Single SSR pipeline: `HomePage` → `getPublicHomepageSnapshot(authUser)` → `getPublicTreeWishes()` → `PublicTreeWishDto[]`.
- `getPublicTreeWishes()` queries `where: { moderationStatus: "PUBLISHED" }` and `select`s only `id`, `ornamentType`, `message`, `displayName`, `slotIndex`, `createdAt`.
- Hidden wishes (`HIDDEN_BY_MODERATOR`), `authorId`, `email`, `moderationReason`, and `moderatedBy` are never queried or serialized.
- Zero polling, zero extra client fetches, zero server-side WebGL.

---

## 12. Accessibility

- The 3D `<canvas>` is **never** the sole access path: `"2D Tree"` and `"Semantic List"` are always one click/Tab away.
- Shared live wish count (`role="status" aria-live="polite"`).
- `TreeFallback2D` retains full `Arrow`/`Home`/`End`/`Tab` navigation, `<ol>` semantic list, `aria-label` per slot, and `<dialog>` focus move/restoration.
- 3D canvas container uses `role="region"` with descriptive `aria-label` and an accessible instruction hint pointing keyboard/screen-reader users to `"2D Tree"` / `"Semantic List"`.
- Honors `useAnimationPreference()` (`prefersReducedMotion || !effectiveAnimationsEnabled`).

---

## 13. Security & CSP

- Inspected `next.config.ts`: `default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'`.
- **No CSP changes required**, provided Stage 5B-2 uses only bundled Three.js/R3F/Drei procedural geometries and local/same-origin assets (no external CDNs, no `eval`, no external HDRIs/textures, no remote WASM decoders).

---

## 14. Testing Strategy

- **Unit:** `resolveHomepageTreeMode` (`legacy`/`2d`/`3d`/invalid/missing), `detectWebGLSupport()` context cleanup, slot-to-wish mapping without compaction, `reducedMotion` → `frameloop="demand"` + `autoRotate={false}`.
- **Integration (`@prisma/dev`):** `getPublicHomepageSnapshot` in `"3d"` mode (`PUBLISHED` only, zero private fields, DB error → `treeWishError: true`), `"legacy"` zero-query check.
- **Playwright E2E + Axe:** Desktop (`1280×800`) + emulated mobile (`Pixel 7`), WebGL-enabled 3D mount, WebGL-disabled/failure fallback to 2D, `webglcontextlost` fallback, `3D → 2D → List → 3D` switching, empty/published/hidden wishes, CTA eligibility, `0` Axe violations, `0` horizontal overflow.
- **Performance checks:** Network assertion that `three` chunk is not loaded in `"legacy"`/`"2d"` modes; draw-call count `< 40` in 3D mode.

---

## 15. Stage 5B-2 Implementation Breakdown

1. **Milestone 1 — Mode Resolver & Shared Dialog Extraction:** Update `public-site.service.ts` (`"3d"` support) + extract/share `<WishDetailDialog>` cleanly without breaking `TreeFallback2D` unit/E2E tests. *Gate: `tsc` + Phase 5A unit/integration tests.*
2. **Milestone 2 — Production 3D Renderer (`HomepageTree3DCanvas.tsx`):** Build production R3F canvas consuming `wishes: PublicTreeWishDto[]` and `TREE_SLOTS`, shared 14 geometries/materials + `InstancedMesh` reserved slots, `onSelectWish`, `onWebGLError`, `webglcontextlost` listener, `frameloop` + `IntersectionObserver`, and GPU disposal. *Gate: `tsc` + renderer unit tests.*
3. **Milestone 3 — `HomepageWishTreeSection` Mode Controller & Dynamic 3D Integration:** Add `3D / 2D / List` switcher, `next/dynamic(..., { ssr: false })`, `TreeErrorBoundary`, `useHydrated()`, `detectWebGLSupport()`, `localStorage` preference (`try/catch`), and automatic 2D fallback. Keep `site.tree_hero_mode` unchanged (`"legacy"`). *Gate: `tsc` + `eslint` + `next build`.*
4. **Milestone 4 — Hardening & Full Verification:** Add Stage 5B unit, integration (`@prisma/dev`), and Playwright E2E + Axe tests (desktop + emulated mobile, WebGL on/off/context-lost, mode switching, privacy, performance chunk checks). *Gate: full test suite + owner review.*

---

## 16. Protected Systems

Must remain **untouched** during Stage 5B-2:
- Authentication, `src/lib/permissions/policy.ts`, member eligibility, `/tree-wishes` submission, admin moderation, logout isolation, `PublicTreeWishDto` & `tree-wish.service.ts`, `TREE_SLOTS` (`src/lib/festival/tree-slots.ts`), `/countdown` & `FestivalCountdown.tsx`, homepage hero, `TreeFallback2D` core accessibility/slot projection, `prisma/schema.prisma`, `prisma/migrations/*`, `next.config.ts` CSP, `.env`, and `ChristmasTreePreview.tsx` / `/tree-preview`.

---

## 17. Open Questions

None. All contracts, dependencies, CSP rules, and database prerequisites are resolved.

---

## 18. Implementation Readiness

## `READY FOR STAGE 5B-2 IMPLEMENTATION`

---

## 19. Explicit Non-Changes

Confirmed:
- No application source files were modified
- No tests were modified
- No dependencies were installed or updated
- No Prisma schema or migration files were modified
- No database operations were executed
- `site.tree_hero_mode` was not changed and 3D mode was not activated
- No deployment, Git staging, Git commit, or destructive Git operations occurred

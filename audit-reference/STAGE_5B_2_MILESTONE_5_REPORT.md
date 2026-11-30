# STAGE 5B-2 · MILESTONE 5 REPORT
## Controlled Local Visual Acceptance

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 5 (Inspect-Only Local Visual Acceptance)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

Conducted a strictly local, ephemeral visual and functional acceptance pass of the integrated Magnificat 2026 Christmas Wish Tree across four viewports (`1440×900`, `1280×800`, `412×915`, `360×740`) in headless Chromium (`@playwright/test`). All core flows (3D mount, `3D → 2D → List` switching, `localStorage` persistence across reload, shared wish `<dialog>`, `Escape` close, and mobile layout) functioned without crashes or horizontal overflow. Visual inspection of the captured screenshots identified **0 P0**, **0 P1**, **4 P2**, and **2 P3** polish/DOM issues documented below. **No fixes were performed during Milestone 5.**

---

## 2. Activation Method & 3. Local-Only Confirmation

- **Activation method:** `scripts/run-e2e.ts` spun up an isolated ephemeral `@prisma/dev` PostgreSQL database (`.prisma-dev/e2e`) and isolated Next.js server on `http://127.0.0.1:3100`, where `PUT /api/admin/settings` temporarily set `site.tree_hero_mode = { mode: "3d" }` in the ephemeral DB only and reset it to `"legacy"` in `finally`.
- **Confirmation local-only:** Verified `PlatformSetting` on the host PostgreSQL database (`127.0.0.1:5432/magnificate`) returned `[]` (unset/`"legacy"`). No `.env`, tracked config, or production flags were modified.

---

## 4. Environment & Browser & 5. Viewports Tested

- **Browser:** Playwright Chromium (`@playwright/test ^1.65.1`)
- **Viewports tested:**
  - Desktop: `1440×900` (3D, 2D, Dialog, Semantic List, reload persistence) and `1280×800` (3D)
  - Mobile: `412×915` (3D, 2D, Semantic List) and `360×740` (3D)

---

## 6. Visual Acceptance Findings

### Tree (`3D`)
- **Recognizable & centered:** Immediately recognizable 4-tier evergreen silhouette with golden apex star, centered horizontally on both desktop and mobile.
- **Framing & clipping (Issue `M5-1`, P2):** The trunk and plinth (`y = 0..0.30`) are clipped off at the bottom edge of the 3D canvas across `1440×900`, `1280×800`, `412×915`, and `360×740` because the front base (`z = +1.45`) sits slightly below the bottom frustum edge at `camera.position = [0, 2.0, 5.2]` (`fov: 44`).
- **Silhouette vs. slot envelope (Issue `M5-2`, P2):** Upper/mid stepped foliage cones taper inward faster than the continuous `TREE_SLOTS` cone envelope, leaving outer empty-slot dots floating slightly outside the green foliage edges.

### Ornaments
- **Published wishes (`Slot #1` Star, `Slot #2` Heart):** Rendered distinctly at the lower-right base of the tree (`1440×900` and `412×915`), clearly brighter/larger than muted gold empty slots.
- **2D adjacent overlap (Issue `M5-5`, P3):** In `TreeFallback2D`, `slot 1` and `slot 2` project next to each other horizontally because `projectSlotsTo2D` projects `nx` (`x`) without `z` offset separation.

### UI & Controls
- **Mode switcher (`3D Tree | 2D Tree | Semantic List`):** Clear, legible, well-spaced, `min-h-11` touch targets on mobile and desktop, zero horizontal overflow.
- **Duplicate inner switcher in 2D mode (Issue `M5-3`, P2):** When `treeHeroMode === "3d"` and `"2D Tree"` is selected, `TreeFallback2D` renders its own inner `"2D Tree View | Semantic List View"` toggle and second wish-count line underneath the outer switcher.
- **Duplicate `<dialog>` in DOM during 2D mode (Issue `M5-4`, P2):** Both `TreeFallback2D` and `HomepageWishTreeSection` mount a `<TreeWishDetailDialog />` (duplicate `id="tree-wish-dialog-title"` in DOM when 2D view is active).
- **Dialog & Semantic List:** Dialog contrast, spacing, `Close` button, and `<ol>` Semantic List cards look crisp and balanced on both `1440×900` and `412×915`.

---

## 7. Functional Acceptance Results

- **Mode switching (`3D → 2D`, `2D → List`, `3D → List`, `List → 2D`, `List → 3D`, `2D → 3D`):** All verified working.
- **Persistence:** Reloading in `Semantic List` mode preserved `Semantic List` via `localStorage["magnificat:tree-view-mode"]`. Invalid/corrupted values and `legacy`/`2d` flag precedence verified in Milestone 4 (`homepage-tree-5b.spec.ts` + `homepage-tree-controller.test.ts`).
- **Wish interaction:** Clicked published ornament (`Slot #2`, Crimson Heart, Rohan) → `<dialog>` opened with exact wish text → `Escape` closed dialog cleanly.
- **Failure behavior:** Verified in Milestone 4 (`homepage-tree-5b.spec.ts`).

---

## 8. Performance Observations

- Initial 3D mount (`data-webgl-ready="true"`) completed smoothly in `< 1s` on local server.
- **Observation (`M5-6`, P3):** Browser console emits `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` (from R3F/Three.js internals). Under headless Chromium `SwiftShader` software WebGL, `frameloop="always"` keeps the software compositor continuously busy; switching to `prefers-reduced-motion: reduce` (`frameloop="demand"`) immediately idles the compositor. Live `gl.info.render.calls` was not directly instrumented in M5.

---

## 9. Screenshots / Evidence Paths

All 9 screenshots captured and visually inspected:
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\desktop-1440-3d.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\desktop-1440-2d.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\desktop-1440-dialog.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\desktop-1440-list.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\desktop-1280-3d.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\mobile-412-3d.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\mobile-412-2d.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\mobile-412-list.png`
- `C:\Users\Sharan Biju\.gemini\antigravity\brain\7f4aae4c-3715-458c-8efd-f06ce414a8df\m5-screenshots\mobile-360-3d.png`

---

## 10. Issues Classified by Severity

| ID | Severity | Description | Reproduction & Expected vs. Actual | Evidence & Component |
|---|---|---|---|---|
| **M5-1** | **P2** | Trunk & plinth clipped at bottom of 3D frame | Open `/` in `3d` mode; expected full tree + trunk + plinth visible; actual bottom trunk/plinth clipped below bottom canvas edge | `desktop-1440-3d.png`, `mobile-360-3d.png`; `src/lib/festival/homepage-tree-3d.ts` (`resolveTree3DCamera`) |
| **M5-2** | **P2** | Outer empty-slot dots float outside upper stepped cones | Open `/` in `3d` mode; expected empty slots nestled on/near foliage; actual side dots sit slightly outside narrow upper cones | `desktop-1440-3d.png`, `mobile-412-3d.png`; `src/components/tree/HomepageTree3DCanvas.tsx` (`tiers`) |
| **M5-3** | **P2** | Duplicate 2D/List switcher & wish-count line in `2D Tree` view | In `3d` mode, click `2D Tree`; expected single switcher; actual outer switcher + inner `TreeFallback2D` switcher both render | `desktop-1440-2d.png`, `mobile-412-2d.png`; `HomepageWishTreeSection.tsx` / `TreeFallback2D.tsx` |
| **M5-4** | **P2** | Duplicate `<dialog>` (`#tree-wish-dialog-title`) in DOM during 2D mode | In `3d` mode, click `2D Tree`; expected 1 dialog; actual 2 `<dialog>` elements exist (inner `TreeFallback2D` + outer `HomepageWishTreeSection`) | Playwright strict-mode error; `HomepageWishTreeSection.tsx` |
| **M5-5** | **P3** | Adjacent `Slot #1` and `Slot #2` overlap slightly in 2D projection | With wishes in slots 1 & 2, open `2D Tree`; `nx` projection places them close together | `desktop-1440-2d.png`; `TreeFallback2D.tsx` *(Phase 4 core)* |
| **M5-6** | **P3** | `THREE.Clock` deprecation log from R3F internals | Open `/` in `3d` mode; browser logs `THREE.Clock: This module has been deprecated` | Playwright server log; `@react-three/fiber` internal |

---

## 11. Untested Areas

- Direct pointer click on a 3D `<instancedMesh>` ornament in Chromium (dialog was opened via 2D/List in M5; 3D raycasting was not clicked by Playwright coordinate).
- Physical mobile hardware (emulated viewports only).
- Live `gl.info.render.calls` instrumentation.

---

## 12–16. Verification, Git State, Config, DB & Protected Files

- **Git:** Branch `master`, HEAD `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`, `149` status lines (`git status --short`), no staging, no commits, no destructive Git commands.
- **Production config:** `site.tree_hero_mode` remains unset (`"legacy"` default) on host DB (`[]`).
- **Database / schema:** Unchanged (`20261129000000_tree_wish` applied in 5B-0C; zero M5 writes to host DB).
- **Protected files:** `0` diff on all source/config/protected files during M5.

---

## 17. Explicit Non-Modification Statement

**No issues were fixed, no optimizations were applied, and no source, configuration, schema, or database files were modified during Milestone 5.**

**Milestone 5 is complete and awaiting external review and approval.**

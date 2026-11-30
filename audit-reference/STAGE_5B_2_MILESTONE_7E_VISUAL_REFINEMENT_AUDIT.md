# MAGNIFICAT 2026 — STAGE 5B-2 · MILESTONE 7E VISUAL REFINEMENT AUDIT

**Audit Type:** Visual & Technical Refinement Audit (Read-Only / No Implementation)  
**Baseline:** Stage 5B-2 Milestones 7C → 7D (`master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`)  
**Status:** Awaiting Owner Review & Authorization

---

## 1. Current Baseline

- **3D Renderer:** `src/components/tree/HomepageTree3DCanvas.tsx`
  - Transparent `<Canvas>` (`alpha: true`, `shadows={false}`, `dpr` capped via `resolveTree3DDpr`) composited over local WebP Christmas room backdrops in `HomepageWishTreeSection.tsx`.
  - Measured WebGL draw calls (`gl.info.render.calls`): **`13`** across `1440×900`, `1280×800`, `412×915`, and `360×740` (budget: `<= 45`).
  - Foliage: `OrganicEvergreenFoliage` = 1 inner core cone (`#082a17`) + 1 `InstancedMesh` of `132` faceted pine boughs (`BOUGH_PALETTE` in `homepage-tree-3d-art.ts`).
  - Ambience: `TreeFairyLights` (`36` spheres, radius `0.017`, 1 `InstancedMesh`) + `AmbientSnow` (`40` spheres, 1 `InstancedMesh`).
  - Ornaments: `PublishedOrnamentBucket` (1 `InstancedMesh` per active `OrnamentType`) + `OrnamentHangerCaps` (1 `InstancedMesh`) + `EmptySlotInstances` (1 `InstancedMesh` of `SphereGeometry(0.022)`, opacity `0.24`).
- **2D Fallback:** `src/components/tree/TreeFallback2D.tsx`
  - Transparent stage mode (`transparentStage=true`, `bg-transparent`) over the Christmas living room backdrop, rendering a single flat `#14452f` SVG `<polygon>`, `#5c3a21` trunk `<rect>`, and Unicode `★` `<text>`, with 150 projected slots from `TREE_SLOTS`.
- **Feature Flag:** `site.tree_hero_mode` remains unset (`"legacy"`).

---

## 2. Screenshot-Based Issue Analysis

Reviewing the M7D screenshots (`desktop-1440-3d.png`, `desktop-1280-3d.png`, `desktop-1440-2d.png`, `mobile-412-3d.png`, `mobile-412-2d.png`, `mobile-360-3d.png`):

1. **3D Tree Underexposure / Too Dark:** The tree silhouette reads nearly black against the warm, amber-lit living room wall and rug. Individual bough facets are barely distinguishable in the mid-body and lower skirt.
2. **Foliage Visual Depth:** Because the inner cone and boughs both sit in very dark green luminance, layered depth between inner recesses and outer bough tips is flat rather than rich and sculptural.
3. **Fairy Lights Too Subtle:** At 1.7 cm world radius (`~2–3px` on desktop, `~1px` on mobile) with no soft glow halo, the 36 fairy lights read as faint pinpricks rather than warm festive lights.
4. **Published Ornaments Too Small/Subtle:** `Slot #1` (`STAR`) and `Slot #2` (`BELL`) are visible at the lower-right edge, but at `~0.048` world radius (`fitWithinContractRadius`) they are easy to miss unless the viewer already knows where to look.
5. **2D Fallback Visual Simplicity:** Removing the tinted box fixed backdrop integration, but the single flat green polygon + Unicode `★` looks utilitarian next to the illustrated room.
6. **360px Mobile Screenshot Edge Clipping:** In `mobile-360-3d.png`, the top of the heading card and bottom line of the instruction pill are cut off at the top and bottom edges of the `360×740` viewport.

---

## 3. Root-Cause Analysis (Backed by Code)

### 3.1 Why the 3D Tree Looks Too Dark
- **Ultra-low base albedo:**
  - `HomepageTree3DCanvas.tsx:151`: Inner core cone uses `color="#082a17"` (`roughness={0.92}`), which in linear color space under ACES Filmic tone mapping has near-zero reflectance (`~0.006`).
  - `homepage-tree-3d-art.ts:30-35`: `BOUGH_PALETTE` uses `["#0f4225", "#14532d", "#166534", "#155e32"]` with `roughness: 0.88`, `metalness: 0.04` (`HomepageTree3DCanvas.tsx:99-103`). Under ACES tone mapping, these dark greens compress toward near-black on all faces not directly aligned with the single key light.
- **Physically-based `pointLight` attenuation (`decay=2`):**
  - `HomepageTree3DCanvas.tsx:847-850`:
    - `<ambientLight intensity={0.78} />`
    - `<directionalLight position={[4, 6, 5]} intensity={1.25} color="#fff7ed" />`
    - `<pointLight position={[3, 2.2, 2.5]} intensity={0.85} color="#fde68a" />`
    - `<pointLight position={[-3.2, 2.8, 2.0]} intensity={0.55} color="#bfdbfe" />`
  - In Three.js r155+ (`useLegacyLights = false` default), `PointLight` defaults to `decay={2}`. At `~3.9` units from the tree center, `0.85 / 3.9² ≈ 0.056` and `0.55 / 3.8² ≈ 0.038` — meaning both fill/warmth point lights contribute almost **zero** illumination to the tree.
  - There is **no `hemisphereLight`** for sky/floor bounce and **no rim light** to separate the tree from the wooden wall behind it.

### 3.2 Why Foliage Depth Feels Flat
- With `BOUGH_PALETTE` spanning only `#0f4225`–`#166534` and no hemisphere/rim separation, the 132 instanced `ConeGeometry(0.36, 0.78, 7, 2)` boughs blend into the `#082a17` core cone rather than showing distinct upper/outer needles vs. shaded inner recesses.

### 3.3 Why Fairy Lights Are Too Subtle
- `HomepageTree3DCanvas.tsx:169-174`: `SphereGeometry(0.017, 6, 5)` with `opacity: 0.85` and default `toneMapped: true` gets compressed by ACES Filmic tone mapping and has no soft bloom/halo mesh around the bulb.

### 3.4 Why Published Ornaments Are Hard to Spot
- `homepage-tree-3d-art.ts:138`: `fitWithinContractRadius` scales geometries to `ORNAMENT_BOUNDING_RADII[type] * 0.96` (`0.048` for Small ornaments like `STAR` and `BELL`, `0.067` for Medium, `0.086` for Large).
- `HomepageTree3DCanvas.tsx:456`: Unselected, unhovered ornaments render at `scale = 1.0`.
- `HomepageTree3DCanvas.tsx:613`: `emissiveIntensity: 0.22` is subtle, and unselected published wishes have no soft halo (only `selected-ornament-halo` exists at lines 702–715). Meanwhile, `EmptySlotInstances` (`opacity: 0.24`, `#8a7352`) creates 148 visible dots competing slightly in visual density.

### 3.5 Why 2D Fallback Looks Basic
- `TreeFallback2D.tsx:194-216`: Uses a single flat-filled `<polygon>` (`fill="#14452f"`), a plain `<rect>` trunk (`fill="#5c3a21"`), and a system-font Unicode `★` `<text>` without gradients, tiered foliage depth, fairy lights, or stand grounding.

### 3.6 360px Mobile Clipping Investigation
- **Finding:** This is **vertical viewport overflow during `scrollIntoViewIfNeeded()`**, **NOT** CSS `overflow-hidden` clipping of internal elements.
- **Evidence (`HomepageWishTreeSection.tsx:190-348` & `HomepageTree3DCanvas.tsx:797`):**
  - At `360×740` viewport width, the rendered `homepage-wish-tree-section` stacks:
    - Outer padding (`p-4` = `32px`) + flex gaps (`gap-4` × 3 = `48px`) + `space-y-2` (`8px`) ≈ `88px`
    - Top HUD header (`Christmas Wish Tree` + subtitle) ≈ `145px`
    - Mode switcher (`3D Tree` / `2D Tree` / `Semantic List`) ≈ `52px`
    - Status pill (`2 published wishes across 150 fixed slots`) ≈ `30px`
    - `HomepageTree3DCanvas` (`h-[440px]`) = **`440px`**
    - Bottom instruction pill (wraps to 3 lines at `360px`) ≈ `68px`
  - **Total height ≈ `831px`** (or **`~885px`** when the `"Leave a Wish"` CTA is visible), which exceeds the `740px` mobile viewport height by `91–145px`.
  - Consequently, the section cannot fit in a single `360×740` screen, and Playwright's `scrollIntoViewIfNeeded()` centers the taller element, cropping both the top heading edge and bottom instruction line in the viewport screenshot.

---

## 4. Proposed Changes (Itemized & Prioritized)

| ID | Priority | Area | Proposal |
|---|---|---|---|
| **7E-1** | **P0** | 3D Lighting | Add `<hemisphereLight args={["#fff7ed", "#5c2d16", 0.85]} />` (sky/hearth bounce), a cool-warm rim `<directionalLight position={[-3.5, 4.5, -4]} intensity={0.75} color="#dbeafe" />`, boost key `<directionalLight intensity={1.65} />`, and set `decay={1}` + `distance={12}` with `intensity={2.2}` (warm hearth `#fde68a`) and `intensity={1.4}` (snowy window `#bfdbfe`) on the two `pointLight`s. |
| **7E-2** | **P0** | 3D Foliage Albedo & Depth | Lift inner core cone from `#082a17` to `#114226`, and expand `BOUGH_PALETTE` to richer layered evergreens (`#155e34`, `#1b733e`, `#22884a`, `#2a9653`) with subtle `emissive="#072413"` (`emissiveIntensity={0.08}`) on `boughMaterial` so shaded facets retain rich green tone instead of crushing to black. |
| **7E-3** | **P1** | 3D Fairy Lights | Increase bulb radius from `0.017` to `0.025`, set `opacity: 0.98` and `toneMapped={false}` on `TreeFairyLights`, increase count from `36` to `48` along the spiral, and add a second `InstancedMesh` (`tree-fairy-light-halos`, radius `0.058`, `#fbbf24`, `opacity: 0.22`, `AdditiveBlending`, `depthWrite: false`, `toneMapped={false}`). |
| **7E-4** | **P0** | 3D Ornament Prominence | Increase `emissiveIntensity` on `PublishedOrnamentBucket` materials from `0.22` to `0.40` (and `roughness` `0.14` / `0.24`), scale unselected published ornaments slightly upward by class (`1.32` for Small `0.05` ornaments like `STAR`/`BELL`, `1.18` for Medium/Large; hover `+0.16`, selected `+0.30`) while keeping exact `TREE_SLOTS` coordinates, add a `PublishedOrnamentHalos` `InstancedMesh` (soft golden additive glow around published wishes), and soften `EmptySlotInstances` opacity (`0.24 → 0.15`). |
| **7E-5** | **P1** | 2D Fallback Visuals | Upgrade `TreeFallback2D.tsx` SVG with 3 layered pine tiers using a `<linearGradient>` (`#1f6f43` → `#13482b` → `#0d331e`), a vector 5-point Bethlehem star `<polygon>` with `<radialGradient>` halo, a subtle draped gold garland `<path>` + 14 static fairy-light `<circle>` dots, and a burgundy/gold tree stand + soft rug shadow. Keep `projectSlotsTo2D`, `TREE_SLOTS`, keyboard navigation, and `<dialog>` unchanged. |
| **7E-6** | **P1** | 360px Mobile Framing | Tighten mobile vertical sizing in `HomepageTree3DCanvas.tsx` (`h-[350px] sm:h-[560px] lg:h-[620px]`) and `HomepageWishTreeSection.tsx` (`p-3 sm:p-6 lg:p-8`, `gap-2.5 sm:gap-4`, compact mobile heading/hint text) so the entire Wish Tree stage fits within `~680px` on `360×740` without top/bottom viewport clipping. |
| **7E-7** | **P2** | Optional Polish | Slightly brighten tree trunk (`#5c3a21`) and burgundy stand (`#6b1d35` with subtle gold trim ring) so the base grounds cleanly on the rug under the new lighting. |

---

## 5. Exact Files Affected

Only these files would be modified during Milestone 7E implementation:
1. [`src/components/tree/HomepageTree3DCanvas.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageTree3DCanvas.tsx) (`7E-1`, `7E-2`, `7E-3`, `7E-4`, `7E-6`, `7E-7`)
2. [`src/lib/festival/homepage-tree-3d-art.ts`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/festival/homepage-tree-3d-art.ts) (`7E-2`, `7E-3`)
3. [`src/components/tree/TreeFallback2D.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/TreeFallback2D.tsx) (`7E-5`)
4. [`src/components/tree/HomepageWishTreeSection.tsx`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/tree/HomepageWishTreeSection.tsx) (`7E-6`)
5. [`tests/unit/homepage-tree-3d.test.ts`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/tests/unit/homepage-tree-3d.test.ts) (update fairy-light count expectation if changed from `36` to `48`)

**Zero protected files touched** (`tree-slots.ts`, `tree-ornament-geometry.ts`, `TreeCanvas.tsx`, `ChristmasTreePreview.tsx`, `countdown/page.tsx`, `tree-preview/page.tsx`, `next.config.ts`, `.env`, Prisma schema/migrations).

---

## 6. Before / After Target Descriptions

- **3D Tree Foliage:** From near-black `#082a17`–`#166534` silhouette with unattenuated point-light falloff → vibrant, dimensional evergreen pine (`#114226` inner core, `#155e34`–`#2a9653` bough tiers) with warm hearth highlight on the right, cool window rim on the left, and soft bounce fill underneath.
- **Fairy Lights:** From faint `0.017` pinpricks → `48` crisp warm-gold bulbs (`0.025`, `toneMapped={false}`) with soft additive golden halos (`0.058`) that read clearly against both dark wood and foliage.
- **Published Ornaments:** From `1.0x` scale / `0.22` emissive → `1.18x–1.32x` scale / `0.40` emissive + soft instanced golden glow halos, making `Slot #1` and `Slot #2` immediately recognizable as interactive keepsakes.
- **2D Fallback:** From a single flat `#14452f` triangle + Unicode `★` → layered gradient pine tiers, vector Bethlehem star with radial glow, subtle garland + static lights, and a grounded stand.
- **360px Mobile:** From `~831px` section height clipping top/bottom in `360×740` → `~680px` compact mobile stage fitting cleanly in one viewport.

---

## 7. Performance & Draw-Call Impact Estimates

- **Current draw calls:** `13` (`gl.info.render.calls`).
- **Added draw calls:**
  - `7E-1` (hemisphere + rim directional light): **`0`** draw calls (uniform shader lighting).
  - `7E-2` (palette + emissive floor): **`0`** draw calls.
  - `7E-3` (fairy light halos `InstancedMesh`): **`+1`** draw call.
  - `7E-4` (published ornament halos `InstancedMesh`): **`+1`** draw call (only when `items.length > 0`).
  - `7E-7` (stand trim ring, if added): **`+1`** draw call.
- **Projected total draw calls:** **`15–16`** (still ~65% below the `<= 45` budget).
- **Polygon & Memory Impact:** Negligible (`+12` fairy light instances, `+2` low-poly instanced halo meshes). Zero shadow maps (`shadows={false}` preserved), zero post-processing passes, zero per-frame allocations in `useFrame`.

---

## 8. Accessibility Impact

- **3D Canvas:** Preserves `prefers-reduced-motion` (`frameloop="demand"`), `IntersectionObserver` pausing, `document.hidden` pausing, WebGL error/context-loss fallback, and `TreeWishDetailDialog` focus management.
- **2D Fallback (`TreeFallback2D.tsx`):** All new SVG decorative elements (`<linearGradient>`, `<radialGradient>`, garland, static light circles, stand) live inside `aria-hidden="true"` `<svg>`, preserving `role="region"`, `h-7 w-7`/`sm:h-8 sm:w-8` touch targets, visible `#fef08a` focus rings, `Arrow`/`Home`/`End` keyboard navigation, and Axe `0` violations.
- **360px Mobile:** All buttons retain `min-h-11` (`44px` touch targets); text remains `>= 12px` (`text-xs` / `text-sm`).

---

## 9. Slot-Integrity Verification Plan

- `TREE_SLOTS` (`src/lib/festival/tree-slots.ts`) is **read-only** and will not be modified.
- `buildDeterministicSlotMap3D` and `projectSlotsTo2D` remain untouched; every published wish maps to its exact `wish.slotIndex` (`1..150`).
- Ornament scale boost (`1.32` on Small `0.05` ornaments → `0.066` effective radius) stays strictly below `MAX_ORNAMENT_RADIUS` (`0.09`), guaranteeing zero pairwise collisions given `MIN_WORST_CASE_SPACING = 0.21`.
- Verify via `tests/unit/tree-slots.test.ts`, `tests/unit/homepage-tree-3d.test.ts`, and `tests/unit/tree-fallback-2d.test.ts`.

---

## 10. 360px Clipping Investigation Summary

- **Root Cause:** Height overflow (`~831px` > `740px`), not CSS `overflow-hidden` or horizontal overflow (`overflowX` is already `false`).
- **Verification after 7E-6:** Capture `mobile-360-3d.png` at `360×740` and assert both `[data-testid="homepage-wish-tree-section"]` bounding box height `<= 715px` (when guest) and top heading + bottom hint bar are simultaneously visible inside the `740px` viewport.

---

## 11. Test Plan (For Milestone 7E Execution)

1. `npx tsc --noEmit` (`0` errors)
2. `npx eslint` on modified files (`0` errors, `0` warnings)
3. `npx vitest run tests/unit tests/integration/homepage-tree-5a.test.ts tests/integration/tree-wish.test.ts` (`182 / 182`+)
4. `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop`
5. `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-mobile`
6. `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts`
7. `npm run build` (`next build --webpack`)
8. Visual screenshot re-capture (`1440×900`, `1280×800`, `412×915`, `360×740`) + `data-draw-calls` check (`<= 45`).

---

## 12. Risks

- **Over-brightening / washed-out foliage:** Raising `BOUGH_PALETTE` and `emissiveIntensity` too aggressively could make the tree look neon or flat. *Mitigation:* Keep core cone darker (`#114226`) than outer boughs (`#155e34`–`#2a9653`) and `emissiveIntensity <= 0.08` so directional + hemisphere shading preserves 3D depth.
- **Additive halo clutter at high wish counts (e.g., 100+ wishes):** Large or bright additive halos on every ornament could wash out dense clusters. *Mitigation:* Keep `PublishedOrnamentHalos` radius compact (`0.095`) and subtle (`opacity: 0.18`).
- **Mobile 3D canvas too small on 360px:** Shrinking `h-[440px]` too far would cramp the tree. *Mitigation:* `h-[350px]` (`350px`) keeps the full `3.60`-unit tree + star clearly framed while bringing total section height under `~680px`.

---

## 13. Recommendation

Proceed with **Milestone 7E Implementation** covering **7E-1 through 7E-7** as a single cohesive visual refinement pass upon owner authorization, then re-verify with the full test suite and screenshot inspection.

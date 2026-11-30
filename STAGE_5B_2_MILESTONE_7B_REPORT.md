# STAGE 5B-2 · MILESTONE 7B REPORT
## Christmas Tree Visual Upgrade — Foliage, Star & Ornaments

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 7B (Tree Foliage, Star & Ornaments Only)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

Replaced the temporary 4-cone procedural engineering tree with an organic, layered 3D Christmas tree inside the 7A cozy living-room stage: 132 instanced faceted pine-bough clusters (`InstancedMesh` with 4-shade evergreen `instanceColor` over a deep pine core cone), a sculpted extruded 5-point golden Bethlehem star topper, stylized geometries for all 14 `OrnamentType` values with gold ornament hanger caps, and visually restrained empty-slot buds. All `150` deterministic `TREE_SLOTS` remain completely untouched. TypeScript, ESLint, Vitest (`25 / 25`), Playwright E2E + Axe (`6 / 6`), and Next.js production build all pass.

---

## 2. Baseline Git State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Pre-7B dirty lines:** `154` (`git status --short`)
- **Host DB `site.tree_hero_mode`:** `[]` (unset → `"legacy"`)

---

## 3. Files Modified / Created

| File | Action | Purpose |
|---|---|---|
| `src/lib/festival/homepage-tree-3d-art.ts` | Created | Local procedural Three.js builders: `buildDeterministicBoughSpecs()` (132 spiral pine boughs), `createFoliageBoughGeometry()`, `createFivePointStarGeometry()`, and `createStyledOrnamentGeometry(type)` (all 14 `OrnamentType`s strictly bounded to `ORNAMENT_BOUNDING_RADII`) |
| `src/components/tree/HomepageTree3DCanvas.tsx` | Modified | Integrated `OrganicEvergreenFoliage`, `BethlehemApexStar`, `OrnamentHangerCaps`, `createStyledOrnamentGeometry`, restrained `EmptySlotInstances`, and `DrawCallReporter` |
| `tests/unit/homepage-tree-3d.test.ts` | Modified | Added unit test verifying 132 deterministic boughs, valid bough/star geometries, and all 14 styled ornament bounding spheres `<= ORNAMENT_BOUNDING_RADII[type]` |

---

## 4–8. Tree, Foliage, Star, Ornaments & Empty-Slot Design

- **Foliage (`OrganicEvergreenFoliage`):** Replaced the 4 smooth cones with a deep inner pine core cone (`#082a17`) + **1** `InstancedMesh` of **132** drooping faceted pine-bough clusters arranged along 12 deterministic golden-angle (`2.39996 rad`) spiral whorls with 4 alternating evergreen shades (`#0f4225`, `#14532d`, `#166534`, `#155e32`).
- **Star (`BethlehemApexStar`):** Extruded 5-point Bethlehem star (`outerRadius: 0.18`, `innerRadius: 0.076`, bevelled `ExtrudeGeometry`) in warm metallic gold (`#fbbf24`, emissive `#d97706`) with a gold collar at `y = TREE_HEIGHT + 0.14`.
- **Ornaments (`createStyledOrnamentGeometry` + `OrnamentHangerCaps`):** Distinct festive 3D shapes per `OrnamentType` (glossy sphere bauble, bevelled extruded heart, 5-point mini star, lathe-turned bell, ribbon knot bow, 6-point snowflake, gift box, curved J-hook candy cane, inverted pinecone, lathe mug, horse crest, chamfered CMS medallion, arched choir window, faceted Magnificat jewel), plus **1** shared `InstancedMesh` of gold hanger caps (`OrnamentHangerCaps`).
- **Empty slots (`EmptySlotInstances`):** Scaled down to subtle warm-bronze buds (`SphereGeometry(0.022, 8, 6)`, `#8a7352`, `opacity: 0.24`) so they communicate the 150-slot lattice without competing with published wishes.

---

## 9. 150-Slot Preservation Verification

- `src/lib/festival/tree-slots.ts` (`TREE_SLOTS`) was **not modified** (`0` diff).
- `buildDeterministicSlotMap3D()` continues mapping wishes strictly by `slotIndex` (`1..150`) with zero compaction or reordering.
- All 14 `createStyledOrnamentGeometry(type)` shapes are unit-tested (`homepage-tree-3d.test.ts`) to fit within `ORNAMENT_BOUNDING_RADII[type]`.

---

## 10. Performance & Draw-Call Results

- **Estimated scene draw calls:** `7` (contact shadow + stand + trunk + inner pine core + 132 boughs `InstancedMesh` + 5-point star + star collar) + `1` (empty slots `InstancedMesh`) + `1` (gold hanger caps `InstancedMesh`) + `1–14` (active published `OrnamentType` `InstancedMesh`es) + `0–1` (selection halo) = **`9` to `24` draw calls** (well under `< 40` target).
- **Measured `gl.info.render.calls` note:** `DrawCallReporter` read `gl.info.render.calls` on the first `useFrame` tick before R3F invoked `gl.render()`, reporting `0` before the first flush; true post-render browser draw-call count should be read on frame 2 (`after` `gl.render`) if exact runtime instrumentation is required.

---

## 11–16. Accessibility, Visual Review, Tests & Build Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/lib/festival/homepage-tree-3d-art.ts src/components/tree/HomepageTree3DCanvas.tsx tests/unit/homepage-tree-3d.test.ts` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest Unit** | `npx vitest run tests/unit/homepage-tree-3d.test.ts tests/unit/homepage-tree-controller.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts` | `0` | **PASS** (`6 / 6` files, **`25 / 25` tests passed**) |
| **Playwright 5B Desktop** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop` | `0` | **PASS** (`24.5s`, `0` Axe violations, `0` overflow) |
| **Playwright 5B Mobile** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-mobile` | `0` | **PASS** (`28.3s`, `0` Axe violations, `0` overflow) |
| **Playwright 5A + Countdown** | `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts` | `0` | **PASS** (`4 / 4` in `1.1m`) |
| **Production Build** | `npm run build` (`next build --webpack`) | `0` | **PASS** (compiled in `9.3s`, TypeScript `8.5s`) |

- **Visual review (`m7b-screenshots/desktop-1440-3d.png`, `desktop-1440-2d.png`, `desktop-1440-list.png`, `mobile-412-3d.png`, `mobile-412-2d.png`):**
  - Tree silhouette is full, organic, and centered on the burgundy rug on both `1440×900` and `412×915`.
  - 5-point golden star is crisp and immediately recognizable.
  - Empty slots are visually quiet and restrained.

---

## 17. Remaining Visual Issues

- **Lower bough protrusion vs. ornament visibility:** In `desktop-1440-3d.png` and `mobile-412-3d.png`, the bottom-most outer bough tips extend slightly beyond `r = 1.45`, partially tucking `Slot #1` (`CLASSIC_BAUBLE`) behind a lower bough tip while `Slot #2` (`STAR`) remains clearly visible. *(Can be tuned in a quick polish pass by reducing bottom bough `radialFactor` / `z`-scale slightly so published ornaments always sit proud of the bough tips.)*
- **Draw-call measurement timing:** `DrawCallReporter` captured `gl.info.render.calls` before the first `gl.render()` call (`0`); reading after frame 1 would confirm the exact `~11–24` runtime count.

---

## 18–20. Protected Systems, Git & Explicit Non-Changes

- **Protected systems untouched:** Authentication, authorization (`policy.ts`), member eligibility, wish submission, moderation, logout isolation, `PublicTreeWishDto`, `tree-wish.service.ts`, `TREE_SLOTS`, `tree-ornament-geometry.ts`, `TreeCanvas.tsx`, `ChristmasTreePreview.tsx`, `/tree-preview`, `/countdown`, `prisma/schema.prisma`, `prisma/migrations/*`, `next.config.ts` CSP, `.env`.
- **Git state:** `master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`, `155` status lines (`git status --short`), no staging, no commits, no destructive Git commands.
- **Explicit confirmation:** **Milestones 7C and 7D were NOT started**, and `site.tree_hero_mode` remains unset (`"legacy"` default) on the host database.

**Milestone 7B is complete and awaiting external review and authorization.**

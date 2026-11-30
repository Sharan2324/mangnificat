# STAGE 5B-2 · MILESTONE 7: IMMERSIVE CHRISTMAS EXPERIENCE — REFERENCE DESIGN GAP AUDIT

**Audit Date:** 2026-11-29 (IST)  
**Stage:** Stage 5B-2 · Milestone 7 (Strictly Audit-Only; No Implementation)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

The current Magnificat 2026 Wish Tree (`HomepageWishTreeSection` + `HomepageTree3DCanvas` + `TreeFallback2D`) is a **verified engineering foundation** (150 deterministic `TREE_SLOTS`, instanced rendering, WebGL fallback, `TreeWishDetailDialog`, `0` Axe violations), but it is visually a procedural 4-cone tree inside a bounded rectangular `#1a070f` card (`380px–460px` tall) rather than the target full-screen immersive Christmas living room.

To bridge the gap safely on **Oracle Cloud Free Tier** and mobile devices without jeopardizing protected systems, this audit recommends **Option C (Hybrid Architecture)**: high-craft compressed local WebP/AVIF living-room backdrop & CSS atmospheric layers + procedural foreground accents (warm fireplace glow, subtle snow outside window) + upgraded interactive Three.js tree (`HomepageTree3DCanvas` with transparent `gl={{ alpha: true }}` composited over the room or full-bleed hero stage) + HTML/CSS accessible HUD (`3D / 2D / List` switcher, prominent `"Place Your Ornament / Leave a Wish"` CTA, and `TreeWishDetailDialog`).

---

## 2. Verified Current Implementation

Directly inspected current source files:
- `src/app/page.tsx`: Server Component rendering `"Santa's Christmas Journey"` hero + `<FestivalCountdown />` → `<BackgroundMusicControl />` → `<InteractiveChristmasObjects />` → `<HomepageWishTreeSection />` → `"Twelve Days of Magnificat (Dec 1–12)"`.
- `src/components/tree/HomepageWishTreeSection.tsx`: Client mode controller (`"legacy" | "2d" | "3d"`) with `3D Tree | 2D Tree | Semantic List` switcher, `next/dynamic(..., { ssr: false })` for `HomepageTree3DCanvas`, `Tree3DErrorBoundary`, `detectWebGLSupport()`, `TreeFallback2D`, and shared `TreeWishDetailDialog`.
- `src/components/tree/HomepageTree3DCanvas.tsx`: R3F `<Canvas>` (`h-[380px] sm:h-[460px]`, opaque `#1a070f` background) with plinth, trunk, inner evergreen core cone, 4 stepped `coneGeometry` foliage tiers, octahedral apex star, 1 `InstancedMesh` for empty slots, up to 14 `InstancedMesh` buckets for published wishes (using `createPlaceholderOrnamentGeometry`), `OrbitControls`, `IntersectionObserver`, and `frameloop="demand"` under reduced motion.
- `src/components/tree/TreeFallback2D.tsx`, `TreeWishDetailDialog.tsx`, `src/lib/festival/tree-slots.ts`, `src/lib/festival/homepage-tree-controller.ts`, `src/server/services/public-site.service.ts`.
- `public/`: Contains no Christmas living-room backdrops, wood/rug textures, or `.glb` tree/room models.

---

## 3. Current Homepage State

- **Active `site.tree_hero_mode` on host DB (`127.0.0.1:5432/magnificate`):** `[]` (unset → resolves to **`"legacy"`**).
- **Actual `/` rendering today:** **Legacy mode** — `<HomepageWishTreeSection />` returns `null`, `0` `TreeWish` DB queries run, and `0 KB` Three.js loads.
- **`/tree-preview`:** Isolated Phase 2 engineering preview remains untouched.

---

## 4. Reference Design Gap Matrix

| # | Reference Feature | Current Implementation | Gap | Proposed Approach (Option C Hybrid) | Complexity |
|---|---|---|---|---|---|
| 1 | **Full-screen room / environment** | Bounded card (`380px–460px` tall) with flat `#1a070f` background | No full-bleed cozy living-room stage | Full-bleed responsive hero/stage container (`min-h-[75vh]`) with local compressed WebP room backdrop + transparent WebGL canvas (`alpha: true`) | Medium |
| 2 | **Snowy window** | Absent | No winter window or snowfall outside | Illustrated/rendered window in room backdrop + optional CSS/canvas snowfall overlay (`prefers-reduced-motion` gated) | Low–Med |
| 3 | **Fireplace** | Absent | No hearth or warm firelight | Fireplace in room backdrop + subtle warm flickering CSS/point-light radial glow (reduced-motion safe) | Low–Med |
| 4 | **Wooden floor** | Absent (dark `#1a070f` void) | No grounded floor plane | Visible in room backdrop + optional subtle contact shadow/grounding disc under tree plinth | Low |
| 5 | **Rug** | Absent | No hearth/tree rug | Included in room backdrop or 2D/3D grounded base plane | Low |
| 6 | **Lighting & shadows** | 4 basic R3F lights, `shadows={false}` | Flat lighting without cozy fireplace/window contrast | Keep `shadows={false}` for mobile perf; tune warm amber key + cool blue window rim light matching room backdrop | Low |
| 7 | **Tree shape & foliage quality** | 4 smooth `coneGeometry` tiers + inner cone | Looks geometric/low-poly rather than organic evergreen boughs | Upgrade to richer layered stylized/sculpted bough clusters or lightweight local `.glb`/lathe-branch geometry (instanced) | High |
| 8 | **Tree scale & position** | Centered inside rectangular card | Visually boxed-in; competes with surrounding page cards | Elevate into full-width focal stage with balanced camera framing over floor/rug | Medium |
| 9 | **Star / top decoration** | Single yellow `octahedronGeometry` | Simple primitive diamond shape | Custom 5-point extruded 3D star with warm inner glow sprite/material | Low |
| 10 | **Ornament visual quality** | Primitive placeholder geometries (`Sphere`, `Box`, `Cone`, etc.) | Placeholder shapes (`tree-ornament-geometry.ts`) | Stylized metallic/glassy ornament meshes + gold hanger caps per `OrnamentType` (still bounded to `ORNAMENT_BOUNDING_RADII`) | Med–High |
| 11 | **Ornament placement** | 150 deterministic `TREE_SLOTS` | **Already aligned** (keep 100% intact) | Keep `TREE_SLOTS` unchanged; ensure new bough silhouette envelopes all 150 coordinates | Low |
| 12 | **Wish labels** | `aria-label` in 2D; dialog on click | No optional hover tooltip in 3D | Add lightweight HTML hover/focus tooltip (`displayName` + ornament label) without leaking private data | Low–Med |
| 13 | **Ornament interaction** | `InstancedMesh` click → `TreeWishDetailDialog` | Works on click; no hover scale/glow feedback | Add subtle hover scale/emissive feedback + shared `TreeWishDetailDialog` | Low |
| 14 | **Ambient effects** | Static scene + `OrbitControls` `autoRotate` | No warm fairy-light twinkle or cozy atmosphere | Lightweight instanced fairy lights / subtle CSS ember & snow drift (`prefers-reduced-motion` gated) | Medium |
| 15 | **CTA placement** | Small `"Place Your Ornament"` button in card header | Not a prominent focal hero CTA | Prominent hero-overlay/footer `"Leave a Wish"` CTA (still strictly gated by `canSubmitWish`) | Low |
| 16 | **Navigation integration** | Below `InteractiveChristmasObjects` | Buried mid-page below hero, countdown, music, keepsakes | Integrate as dedicated full-bleed focal section or hero stage while preserving `<FestivalCountdown />` & navigation | Medium |
| 17 | **Mobile layout** | `380px` tall canvas; switcher stacks cleanly | Needs responsive portrait framing & non-obstructive HUD | Responsive `min-h-[65svh]` portrait room crop + compact bottom/top HUD bar | Medium |
| 18 | **Accessibility** | `TreeFallback2D`, Semantic List, `TreeWishDetailDialog`, `0` Axe violations | Strong foundation; must preserve through visual upgrade | Keep HTML switcher + `TreeFallback2D` + Semantic List + `<dialog>` outside `<canvas>` | Low |
| 19 | **Performance** | ~8–23 draw calls, `dpr` cap, `frameloop="demand"` | Must stay light even with room visuals & richer foliage | Local WebP backdrop (`< 250 KB`) avoids 3D room geometry draw calls; keep tree `< 40` draw calls | Medium |
| 20 | **WebGL fallback** | Auto-switches to `TreeFallback2D` | `TreeFallback2D` has dark card look, not room backdrop | Option to render `TreeFallback2D` inside the same cozy room backdrop container when WebGL is unavailable | Low |

---

## 5. Architecture Options Evaluation

| Criterion | Option A: 100% Procedural Three.js Room | Option B: Static Room Asset + Existing Tree | Option C (Recommended): Hybrid (Room Assets + Procedural Effects + Upgraded 3D Tree + HTML UI) |
|---|---|---|---|
| **Visual Quality** | Low–Medium (procedural wood/fire/snowy window looks synthetic without heavy shaders) | High backdrop, but existing 4-cone tree looks mismatched against rich room | **Highest** (rich cozy WebP room + matching stylized 3D tree/ornaments + warm lighting) |
| **Development Time** | Very High (weeks of 3D modeling/shaders) | Low | **Moderate** (phased, incremental) |
| **Bundle Size** | Medium–Large (more geometry/shader code) | Small | **Small–Moderate** (compressed local WebP `< 250 KB`, lazy-loaded only when active) |
| **GPU Usage & Mobile Perf** | High (full-room 3D meshes, reflections, shadows) | Low–Medium | **Low–Medium** (GPU renders *only* the tree + ornaments over CSS/WebP room) |
| **Asset Requirements** | None, but huge code complexity | Needs 1–2 room illustrations (desktop + mobile crop) | Needs 1–2 compressed WebP room backdrops + optional small local tree/ornament `.glb` or procedural boughs |
| **Accessibility** | Harder if UI is inside WebGL | Strong | **Strongest** (HTML/CSS HUD, `3D/2D/List` switcher, `TreeFallback2D` shares same room stage) |
| **Oracle Free Tier Suitability** | Poor for mobile/bandwidth if heavy | Good | **Excellent** (static cached WebP served via Next.js, zero server CPU/WebGL cost) |
| **Failure / Fallback** | Blank box on WebGL fail | Clean fallback | **Seamless** (`TreeFallback2D` renders over the exact same cozy room backdrop) |

**Recommendation:** **Option C (Hybrid Architecture)** delivers the target cozy living-room atmosphere while keeping GPU draw calls low, mobile battery usage minimal, accessibility 100% HTML-native, and Oracle Free Tier bandwidth tiny.

---

## 6. Proposed Implementation Phases (For Future Authorization)

1. **Phase 7A — Visual Asset & Stage Layout (`HomepageWishTreeSection`):** Introduce local compressed WebP room backdrop(s) (`public/images/tree-room-desktop.webp`, `mobile`), full-bleed responsive stage framing, prominent `"Leave a Wish"` CTA, and transparent `<Canvas gl={{ alpha: true }}>` compositing. *(Est. Complexity: Medium)*
2. **Phase 7B — Tree Foliage, Star & Ornament Art Upgrade (`HomepageTree3DCanvas`):** Replace placeholder cones/shapes with stylized layered evergreen boughs, 5-point glowing star topper, and rich metallic/glassy ornament geometries bounded to `ORNAMENT_BOUNDING_RADII` while keeping `TREE_SLOTS` 100% untouched. *(Est. Complexity: High)*
3. **Phase 7C — Ambient Atmosphere & Micro-Interactions:** Add warm fireplace/fairy-light glow, subtle snowfall-outside-window effect (strictly gated by `prefers-reduced-motion` and `AnimationPreferenceProvider`), hover ornament tooltip, and `TreeFallback2D` room-stage parity. *(Est. Complexity: Medium)*
4. **Phase 7D — Hardening, Performance & Visual QA:** Measure `gl.info.render.calls` (`< 40`), verify WebP sizes (`< 250 KB`), test `0` Axe violations, desktop/mobile responsive checks, and WebGL failure fallbacks. *(Est. Complexity: Low–Medium)*

---

## 7. Asset Requirements

- `public/images/wish-tree-room-desktop.webp` (target `<= 200–250 KB`, `1920×1080` or `1600×900`, cozy living room with snowy window left/right, warm fireplace, hardwood floor, hearth rug, clear central space for 3D tree).
- `public/images/wish-tree-room-mobile.webp` (optional portrait crop `<= 120 KB`, `900×1200`).
- Local only (`'self'` CSP compliant — zero external CDN URLs, zero external HDRIs).

---

## 8. Technical Risks & 9. Performance Considerations

- **Risks:** Tree-to-room perspective alignment across aspect ratios (`16:9` vs `9:16`), alpha-composited `<Canvas>` readability against busy room backgrounds, and GPU memory if unoptimized textures/high-poly meshes are added.
- **Performance & Oracle Free Tier:** Keep WebP assets `< 250 KB` total, `lazy` load / dynamic import `HomepageTree3DCanvas` (`ssr: false`) only in `"3d"` mode, keep `shadows={false}`, cap mobile DPR `[1, 1.5]`, preserve `frameloop="demand"` for reduced-motion/offscreen/hidden tabs, no autoplay audio, and `< 40` draw calls *(target; not yet measured for future art assets)*.

---

## 10. Accessibility & 11. Mobile Considerations

- Preserve the HTML `3D Tree | 2D Tree | Semantic List` switcher, `TreeFallback2D`, `TreeWishDetailDialog`, keyboard navigation, and `prefers-reduced-motion: reduce` support (disable snow/twinkle/autoRotate).
- Ensure overlay text/CTA/buttons maintain WCAG AA contrast (`>= 4.5:1`) over the room backdrop via translucent dark scrims/cards.
- Mobile (`412×915`, `360×740`): portrait-friendly framing, `min-h-11` touch targets, `0` horizontal overflow.

---

## 12. Proposed Acceptance Criteria & 14. Files Likely Affected

- **Acceptance criteria:** Full-bleed cozy living-room stage on desktop & mobile, natural evergreen tree + rich ornaments on exact 150 `TREE_SLOTS`, prominent `"Leave a Wish"` CTA (eligibility-gated), `0` Axe violations, `0` horizontal overflow, `TreeFallback2D` fallback on WebGL failure, `< 40` draw calls, `0 KB` Three.js in `"legacy"`/`"2d"` modes.
- **Files likely affected in future phases:** `public/images/*` (new local assets), `src/components/tree/HomepageWishTreeSection.tsx`, `src/components/tree/HomepageTree3DCanvas.tsx`, `src/lib/festival/tree-ornament-geometry.ts` *(if ornament art is upgraded — noting `/tree-preview` compatibility)*, `src/app/page.tsx` *(if section full-bleed layout adjusts)*.

---

## 15. Protected Systems Verification & 16. Git Status Verification

- **Protected systems verified untouched:** Authentication, authorization (`policy.ts`), member eligibility, `/tree-wishes` submission, moderation, logout isolation, `PublicTreeWishDto`, `tree-wish.service.ts`, `TREE_SLOTS`, `prisma/schema.prisma`, `prisma/migrations/*`, `TreeConfiguration`, `/countdown`, `/tree-preview`, `ChristmasTreePreview`, `next.config.ts` CSP, `.env`.
- **Git status:** Branch `master`, HEAD `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`, `151` status lines (`git status --short`), no staging, no commits, no destructive Git operations.

---

## 17. Explicit Non-Implementation Statement

**No implementation, source-file edits, configuration changes, package installations, database modifications, or feature-flag changes occurred during Milestone 7.**

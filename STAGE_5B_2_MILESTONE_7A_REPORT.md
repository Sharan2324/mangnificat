# STAGE 5B-2 · MILESTONE 7A REPORT
## Immersive Christmas Room — Stage & Background Implementation

**Date:** 2026-11-29 (IST)  
**Milestone:** Stage 5B-2 — Milestone 7A (Immersive Room Stage & Transparent Canvas Compositing)  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Executive Summary

Implemented the Milestone 7A immersive Christmas living-room stage around the existing Magnificat 2026 Wish Tree. Generated local compressed WebP desktop (`1600×900`, `108.2 KB`) and mobile (`780×1040`, `46.6 KB`) room backdrops, enabled transparent WebGL `<Canvas gl={{ alpha: true }}>` compositing in `HomepageTree3DCanvas`, integrated `TreeFallback2D` (`transparentStage`) and `Semantic List` inside the same cozy room stage, and added the prominent `"Leave a Wish"` CTA in `HomepageWishTreeSection`. All TypeScript, ESLint, Vitest (`24 / 24`), Playwright E2E + Axe (`6 / 6`), and Next.js production build checks passed.

---

## 2. Baseline Git State

- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Pre-7A dirty lines:** `152` (`git status --short`)
- **Host DB `site.tree_hero_mode`:** `[]` (unset → `"legacy"`)

---

## 3. Files Modified / Created

| File | Action | Purpose |
|---|---|---|
| `public/images/wish-tree-room-desktop.webp` | Created | Local compressed 16:9 cozy Christmas living-room backdrop |
| `public/images/wish-tree-room-mobile.webp` | Created | Local compressed 3:4 portrait crop centered on the rug/floor |
| `src/components/tree/HomepageTree3DCanvas.tsx` | Modified | Enabled `gl={{ alpha: true }}`, removed opaque `<color attach="background" />` and card border/background, added subtle contact shadow disc under plinth, increased stage height (`h-[440px] sm:h-[560px] lg:h-[620px]`) |
| `src/components/tree/TreeFallback2D.tsx` | Modified | Added backward-compatible `transparentStage?: boolean` prop (default `false`) so 2D fallback blends into the room stage without affecting standalone Phase 4 `/tree-wishes` |
| `src/components/tree/HomepageWishTreeSection.tsx` | Modified | Built full-bleed room stage (`<picture>` desktop/mobile WebP + top/bottom contrast scrims), integrated HUD (`Christmas Wish Tree`, `3D / 2D / List` switcher, prominent `"Leave a Wish"` CTA), and passed `transparentStage` to `TreeFallback2D` |

---

## 4–6. Asset Creation, Dimensions & File Sizes

- **Sourcing method:** Generated a 16:9 painterly storybook Christmas living-room background via the local `image-generator` tool (no text, no watermarks, open central rug/floor area), then converted and compressed locally to WebP using Chromium Canvas (`make_webp.cjs`).
- **Desktop asset:** `public/images/wish-tree-room-desktop.webp` — **`1600 × 900`**, **`110,802` bytes (~`108.2 KB`)** *(within `<= 250 KB` target)*.
- **Mobile asset:** `public/images/wish-tree-room-mobile.webp` — **`780 × 1040`**, **`47,736` bytes (~`46.6 KB`)** *(within `<= 120 KB` target)*.
- **Zero external URLs / CDNs / HDRIs.**

---

## 7–10. Stage, Canvas Transparency, Modes & CTA

- **Stage (`HomepageWishTreeSection.tsx`):** Responsive `<picture>` backdrop (`wish-tree-room-mobile.webp` `< 640px`, `wish-tree-room-desktop.webp` `>= 640px`) + top/bottom gradient scrims (`from-[#14050b]/80 via-transparent to-[#14050b]/85`) for high-contrast HUD legibility.
- **Canvas Transparency (`HomepageTree3DCanvas.tsx`):** `gl={{ alpha: true }}` with `style={{ background: "transparent" }}` and no `<color attach="background" />`, plus a translucent `circleGeometry` contact shadow at `y = 0.005` grounding the tree onto the burgundy-and-gold rug.
- **3D / 2D / List:** All 3 modes render inside the same Christmas living-room stage; Legacy mode still returns `null` with `0` `TreeWish` queries and `0 KB` Three.js.
- **CTA:** Prominent `"Leave a Wish"` `<Link href="/tree-wishes">` (`data-testid="homepage-place-wish-cta"`) rendered only when `canSubmitWish` is `true` (server-computed via `canAccessClubCommunityAndGallery(authUser)`).

---

## 11–14. Responsive, Accessibility, Test & Build Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| **TypeScript** | `npx tsc --noEmit` | `0` | **PASS** (`0` errors) |
| **ESLint** | `npx eslint src/components/tree/HomepageWishTreeSection.tsx src/components/tree/HomepageTree3DCanvas.tsx src/components/tree/TreeFallback2D.tsx` | `0` | **PASS** (`0` errors, `0` warnings) |
| **Vitest Unit** | `npx vitest run tests/unit/homepage-tree-controller.test.ts tests/unit/homepage-tree-3d.test.ts tests/unit/homepage-tree-5a.test.ts tests/unit/homepage-tree-5b-m1.test.ts tests/unit/tree-fallback-2d.test.ts tests/unit/tree-renderer.test.ts` | `0` | **PASS** (`6 / 6` files, **`24 / 24` tests passed**) |
| **Playwright 5B Desktop** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-desktop` | `0` | **PASS** (`25.4s`, `0` Axe violations, `0` overflow) |
| **Playwright 5B Mobile** | `npm run test:e2e -- tests/e2e/homepage-tree-5b.spec.ts --project=chromium-mobile` | `0` | **PASS** (`25.2s`, `0` Axe violations, `0` overflow) |
| **Playwright 5A + Countdown** | `npm run test:e2e -- tests/e2e/homepage-tree-5a.spec.ts tests/e2e/countdown-homepage.spec.ts` | `0` | **PASS** (`4 / 4` in `1.2m`) |
| **Production Build** | `npm run build` (`next build --webpack`) | `0` | **PASS** (compiled in `10.1s`, TypeScript `6.0s`, static pages `611ms`) |

---

## 15–17. Visual Acceptance & Remaining Issues

Inspected all 5 Milestone 7A screenshots (`m7a-screenshots/desktop-1440-3d.png`, `desktop-1440-2d.png`, `desktop-1440-list.png`, `mobile-412-3d.png`, `mobile-412-2d.png`):
- **Strengths:** On desktop `1440×900`, the 3D tree sits grounded on the centered oval rug between the moonlit snowy window and glowing stone fireplace with no rectangular canvas edge; `"Leave a Wish"` CTA and switcher sit cleanly in the top HUD without obscuring the tree; 2D and List modes preserve the room backdrop.
- **Remaining issues (outside 7A scope):**
  1. **Temporary tree geometry (Milestone 7B scope):** Tree foliage and star are still the temporary 4-cone procedural geometry rather than organic stylized evergreen boughs/ornaments.
  2. **Mobile 3:4 crop:** Centering on the rug in `wish-tree-room-mobile.webp` crops out the left snowy window and right fireplace on `412px` portrait viewports.
  3. **Subtle 2D SVG container tint:** `TreeFallback2D` (`transparentStage`) uses `bg-[#12050a]/35` behind the SVG tree for contrast, showing a soft faint rectangle in 2D mode.

---

## 18–20. Protected Systems, Git & Non-Mutation Confirmations

- **Protected systems untouched:** Authentication, authorization (`policy.ts`), member eligibility, wish submission, moderation, logout isolation, `PublicTreeWishDto`, `tree-wish.service.ts`, `TREE_SLOTS`, `prisma/schema.prisma`, `prisma/migrations/*`, `TreeConfiguration`, `/countdown`, `/tree-preview`, `ChristmasTreePreview`, `next.config.ts` CSP, `.env`.
- **Git state:** `master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`, `153` status lines (`git status --short`).
- **Confirmed:** No staging, no commits, no deployments, no destructive Git operations, no host DB/schema/migration changes, and no production feature-flag activation (`site.tree_hero_mode` remains unset/`"legacy"`).

**Milestone 7A is complete and awaiting external review and explicit authorization for Milestone 7B.**

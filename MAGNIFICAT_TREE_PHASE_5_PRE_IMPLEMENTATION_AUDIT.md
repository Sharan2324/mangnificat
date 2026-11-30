# MAGNIFICAT 2026 — PHASE 5: HOMEPAGE TREE WISHES INTEGRATION
## PRE-IMPLEMENTATION AUDIT & MASTER PLAN

**Audit Date:** 2026-11-29 (IST)  
**Mode:** Strictly Read-Only Audit & Master Planning  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`  
**Phase 5 Status:** **NOT AUTHORIZED (Owner Review Required)**

---

## 1. Executive Summary

This pre-implementation audit inspects the current homepage (`src/app/page.tsx`), `public-site.service.ts`, and all Phase 1–4 Tree Wishes artifacts to define a low-risk, reversible Phase 5 integration plan.

**Key Findings:**
1. **Phases 1–4 Code Complete:** Deterministic 150-slot geometry (`tree-slots.ts`), Zod contracts & `site.tree_hero_mode` (`tree-wish-schemas.ts`), isolated 3D preview (`/tree-preview`), `TreeWish` / `TreeConfiguration` Prisma schema & migration `20261129000000_tree_wish`, backend service & 4 API routes, `/tree-wishes` member experience with logout draft cleanup & shared-browser isolation, `TreeFallback2D`, and `/admin/tree-wishes` moderation UI are all implemented and verified against `@prisma/dev`.
2. **Critical Database Prerequisite:** As verified in the backend/DB forensic audit, the owner's local PostgreSQL database (`127.0.0.1:5432/magnificate`) currently has 9 applied migrations (`42` tables) and **does NOT yet have `20261129000000_tree_wish` applied**. Backup and `npx prisma migrate deploy` against `127.0.0.1:5432/magnificate` are mandatory prerequisites before Phase 5 can run against the local DB.
3. **3D Renderer Readiness Gap for Live Wishes:** Phase 2's `src/components/tree/TreeCanvas.tsx` currently renders all 150 placeholder slots deterministically (`TREE_SLOTS.map(...)`) without accepting `wishes: PublicTreeWishDto[]` or handling ornament click/keyboard selection. Phase 5 must either wire `wishes` + selection into a homepage 3D scene (preserving `TreeCanvas.tsx`'s `/tree-preview` behavior) or ship `"2d"` (`TreeFallback2D`) first and wire `"3d"` behind `site.tree_hero_mode`.
4. **Least Invasive Integration Point:** Integrate a dedicated `<HomepageWishTreeSection />` below the existing `<InteractiveChristmasObjects />` (or hero) on `src/app/page.tsx`, controlled by `PlatformSetting` `"site.tree_hero_mode"` (`"legacy" | "2d" | "3d"`, defaulting to `"legacy"`), reusing `getPublicTreeWishes()`, `TreeFallback2D`, and a lightweight authenticated-member CTA linking to `/tree-wishes`.

---

## 2. Git Baseline

Captured read-only on `2026-11-29T03:56:49+05:30`:
- **Branch:** `master`
- **HEAD:** `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8` (`fa2fe2f`)
- **Working Tree Status:** `128` status lines (`git status --short`), including pre-existing uncommitted work and Phases 1–4 artifacts.
- **Homepage & Countdown Diff vs HEAD:** `src/app/page.tsx` (`150` lines changed) and `src/components/public/FestivalCountdown.tsx` (`4` lines changed) — all from earlier pre-Tree-Feature milestones (Magnificat name correction & gallery access control).
- **Preservation:** Zero files modified during this audit (other than creating this report).

---

## 3. Homepage Architecture (`src/app/page.tsx`)

### 3.1 Current Structure & Rendering Model
`src/app/page.tsx` (`324` lines) is an async **Server Component** (`export const dynamic = "force-dynamic"`):
1. Calls `getCurrentAuthContext()` (wrapped in `try/catch` -> `null` on failure) and `canAccessClubCommunityAndGallery(authUser)`.
2. Calls `getPublicHomepageSnapshot(authUser)` (`src/server/services/public-site.service.ts`, lines 654–697), which runs 7 parallel queries (`events`, `galleryItems` if member, `memories` if member, `announcements`, `scheduleItems`, `contentBlocks`, `musicConfig`) plus `getPublicFestivalDates()`.
3. Renders 6 sections inside `<div className="space-y-8">`:
   - **Hero + Live IST Countdown (`storybook-paper`):** Title `"Santa's Christmas Journey"`, `<FestivalCountdown />` (Client), primary CTAs (`Explore All Events`, `Schedule & Archive`, `Club Gallery` if `canAccessMemberSections`, `My Session` if `authUser`), and `<SantaCompanion pose="sleigh-arrive" size="lg" />`.
   - **Optional Audio:** `<BackgroundMusicControl config={snapshot.musicConfig} />` (Client, never autoplays).
   - **Keepsakes Stage:** `<InteractiveChristmasObjects />` (Client, `"use client"`, `Pause animations` toggle).
   - **12-Day Chapters:** `<FestivalChapterSlotCard />` grid (`Twelve Days of Magnificat (Dec 1–12)`).
   - **Published Events Spotlight:** `<EventStoryCard />` grid (up to 6).
   - **Public Announcements & Club Photo Gallery** (2-col grid; Gallery gated by `canAccessMemberSections`) + **Festival Highlights & Community Memories**.

### 3.2 Component Split & Animation/Performance Profile
- **Server-side:** `HomePage`, `EventStoryCard`, `FestivalChapterSlotCard`, `SantaCompanion` (SVG), `public-site.service.ts`.
- **Client-side:** `FestivalCountdown`, `BackgroundMusicControl`, `InteractiveChristmasObjects`, plus root-layout `SnowfallOverlay`, `InitialBootScreen`, `AnimationPreferenceProvider`.
- **Current Performance Profile:** Zero WebGL/Three.js on `/`. Pure HTML/CSS + lightweight SVG + `next/image` (`unoptimized`, `loading="lazy"`).

---

## 4. Phase 1–4 Verification Summary

Verified directly in source:
- **Phase 1:** `src/lib/festival/tree-slots.ts` (`TREE_SLOTS` frozen 150 slots, `CLOCK_EXCLUSION_VOLUME`, `MIN_WORST_CASE_SPACING = 0.21`), `src/lib/validation/tree-wish-schemas.ts` (`ORNAMENT_TYPES` 14 values, `publicTreeWishSchema`, `myTreeWishSchema`, `SITE_TREE_HERO_MODE_SETTING_KEY = "site.tree_hero_mode"`, `DEFAULT_TREE_HERO_MODE = "legacy"`, `parseTreeHeroMode()`).
- **Phase 2:** `src/lib/festival/tree-ornament-geometry.ts`, `src/components/tree/TreeCanvas.tsx` (currently renders all 150 placeholder ornaments without wish data or click handlers), `src/components/tree/ChristmasTreePreview.tsx` (WebGL detection + `TreeErrorBoundary` + dynamic `ssr: false` + reduced motion + DPR cap), `src/app/tree-preview/page.tsx`.
- **Phase 3:** `prisma/schema.prisma` (`TreeWish`, `TreeConfiguration`, `OrnamentType`, `TreeWishModerationStatus`), `prisma/migrations/20261129000000_tree_wish/migration.sql`, `src/server/services/tree-wish.service.ts`, and API routes `GET`/`POST /api/tree-wishes`, `GET /api/tree-wishes/my`, `GET /api/admin/tree-wishes`, `PATCH /api/admin/tree-wishes/[id]`.
- **Phase 4:** `src/components/tree/TreeFallback2D.tsx` (reuses `TREE_SLOTS`, zero WebGL/Three.js, hidden slots reserved, keyboard arrow/Tab + `<dialog>` focus restoration, Semantic List View), `src/components/tree/TreeWishSubmissionCard.tsx` (user-scoped `localStorage` draft + logout cleanup via `POST /api/auth/logout` + `LogoutButton.tsx`), `src/app/tree-wishes/page.tsx`, `src/components/admin/TreeWishesModerationManager.tsx`, `src/app/admin/tree-wishes/page.tsx`.

---

## 5. Proposed Architecture

1. **Preserve Hero & Countdown Untouched:** Keep the `"Santa's Christmas Journey"` hero, `<FestivalCountdown />`, and `<SantaCompanion />` layout intact.
2. **Feature-Flagged Section (`site.tree_hero_mode`):**
   - Read `PlatformSetting` key `"site.tree_hero_mode"` (`isPublic: true`) in `public-site.service.ts` using `parseTreeHeroMode(setting?.value, DEFAULT_TREE_HERO_MODE)`.
   - `"legacy"` (default): renders no 3D/2D tree canvas on `/` (or optionally a subtle link if desired—defaulting to zero visual change until admins enable `"2d"` or `"3d"`).
   - `"2d"`: renders `<TreeFallback2D wishes={snapshot.treeWishes} />` inside a `storybook-paper` section with a `"Place Your Ornament"` CTA link to `/tree-wishes` shown only when `canAccessMemberSections === true`.
   - `"3d"`: renders `<HomepageTreeExperience wishes={snapshot.treeWishes} />` which dynamically loads the 3D WebGL scene (`ssr: false`, `detectWebGLSupport()`, `TreeErrorBoundary`) and automatically falls back to `<TreeFallback2D wishes={snapshot.treeWishes} />` if WebGL is unavailable, fails, or during SSR/loading.
3. **3D Wish Interaction (for `"3d"` mode):**
   - Keep `TreeCanvas.tsx` (Phase 2 `/tree-preview`) intact or pass optional `wishes?: PublicTreeWishDto[]` and `onSelectWish?: (wish: PublicTreeWishDto) => void`.
   - When `wishes` is provided, render **only** slots present in `wishes` (i.e. `PUBLISHED` wishes at their exact `TREE_SLOTS[slotIndex - 1]` coordinates), keeping all other slots empty/reserved, and open the accessible wish-detail `<dialog>` outside `<canvas>` on ornament click—paired with a `"Switch to Accessible 2D / List View"` toggle so keyboard and screen-reader users always have full parity.

---

## 6. Integration Point

- **Recommended Location:** `src/app/page.tsx`, immediately after `<InteractiveChristmasObjects />` (line 109) and before `"Twelve Days of Magnificat (Dec 1–12)"`.
- **Why:**
  - Keeps above-the-fold hero + live IST countdown completely untouched.
  - Fits naturally into the storybook vertical flow (`space-y-8`).
  - Allows zero-downtime rollout via `site.tree_hero_mode` (`"legacy"` → `"2d"` → `"3d"`).

---

## 7. Data Flow Analysis

```text
HomePage (src/app/page.tsx, SSR)
    ↓
getPublicHomepageSnapshot(authUser)  [public-site.service.ts]
    ├── getPublicTreeHeroMode()      [PlatformSetting "site.tree_hero_mode", isPublic: true]
    └── getPublicTreeWishes()        [tree-wish.service.ts -> PostgreSQL TreeWish WHERE moderationStatus = 'PUBLISHED']
    ↓
PublicTreeWishDto[] (id, ornamentType, message, displayName, slotIndex, createdAt)
    ↓
HomepageWishTreeSection (Client wrapper)
    ├── Mode "legacy" -> hidden / inactive
    ├── Mode "2d"     -> TreeFallback2D (projectSlotsTo2D over TREE_SLOTS)
    └── Mode "3d"     -> Dynamic 3D Canvas (if WebGL OK) OR TreeFallback2D (fallback)
    ↓
Ornament Click / Keyboard Enter -> Accessible <dialog> Wish Display
```

- **Are existing APIs sufficient?** **Yes.**
  - SSR initial load uses `getPublicTreeWishes()` directly inside `getPublicHomepageSnapshot()`.
  - Client refresh (if ever needed) uses existing `GET /api/tree-wishes`.
  - Member submission entry point links to existing `/tree-wishes` (which uses `GET /api/tree-wishes/my` and `POST /api/tree-wishes`).
  - **No new API routes are required.**

---

## 8. Public Data and Privacy

- **Public Homepage Projection:** `getPublicTreeWishes()` filters `where: { moderationStatus: "PUBLISHED" }` and selects only `id`, `ornamentType`, `message`, `displayName` (fallback `"Anonymous CMS Member"`), `slotIndex`, `createdAt`.
- **Never Exposed Publicly:** `authorId`, `author` (`name`, `email`), `moderationStatus`, `moderationReason`, `moderatedById`, `moderatedBy`, or `HIDDEN_BY_MODERATOR` wishes.
- **Submission Entry Point Privacy:** The `"Place Your Ornament"` link to `/tree-wishes` is rendered on `/` only when `canAccessClubCommunityAndGallery(authUser)` is `true` on the server; `/tree-wishes` and `POST /api/tree-wishes` continue to enforce server-side authentication and eligibility independently.

---

## 9. Deterministic 150-Slot Protection

- `src/lib/festival/tree-slots.ts` (`TREE_SLOTS`, `CLOCK_EXCLUSION_VOLUME`, `validateAllSlots`) will **not** be modified.
- Both `TreeFallback2D` and the 3D renderer look up `TREE_SLOTS` by `wish.slotIndex`.
- Hiding a wish removes it from `getPublicTreeWishes()`, so it disappears from both 2D and 3D views while its `slotIndex` remains occupied in PostgreSQL (`TreeWish.slotIndex @unique`) and never compacts or shifts other wishes.

---

## 10. Authentication and Eligibility

- Anonymous visitors and `STUDENT` / non-organizing `CLUB_MEMBER` accounts can view published wishes on the homepage (`GET /api/tree-wishes` / SSR `getPublicTreeWishes()`), with no submission UI rendered.
- Active `ADMIN` and active organizing-club `CLUB_MEMBER` users see a link to `/tree-wishes` (where Phase 4's `TreeWishSubmissionCard` and server guards handle submission).

---

## 11. Accessibility Plan

- **2D Fallback as First-Class Experience:** `TreeFallback2D` provides roving arrow-key/Tab navigation, visible focus rings, `<dialog>` focus restoration, and a `"Semantic List View"` (`<ol>`).
- **3D Mode Accessibility:** `<canvas>` container has `role="img"`, descriptive `aria-label`, `aria-live="polite"` wish count readout, an explicit `"Switch to 2D / List View"` button so keyboard/screen-reader users can always browse every wish without 3D pointer raycasting, and reduced-motion (`useAnimationPreference()`) disables `autoRotate`.
- **Loading & Error States:** `role="status"` for loading/empty states, `role="alert"` for error fallback, automatic fallback to `TreeFallback2D` if WebGL fails.

---

## 12. Performance Plan

- **Essential Optimizations:**
  1. **Zero Three.js bundle on `"legacy"` and `"2d"` modes:** Only import the 3D canvas dynamically (`next/dynamic(..., { ssr: false })`) when `treeHeroMode === "3d"` AND `detectWebGLSupport()` is `true`.
  2. **SSR data hydration:** Pass `initialWishes` from `getPublicHomepageSnapshot()` so `/` needs zero extra client `fetch("/api/tree-wishes")` on initial load.
  3. **DPR & GPU caps:** Preserve `dpr={isMobileViewport ? [1, 1.5] : [1, 2]}`, `shadows={false}`, no post-processing, and `geometry.dispose()` on unmount.
  4. **Graceful DB resilience:** If `site.tree_hero_mode` is `"legacy"`, `getPublicHomepageSnapshot()` can skip querying `TreeWish` (`Promise.resolve([])`) until `"2d"` or `"3d"` is enabled!
- **Optional (Defer to Phase 6 if needed):** InstancedMesh batching for 150 ornaments (unnecessary for 14 shared `BufferGeometry` instances at ≤150 meshes).
- **Premature (Do not do):** Custom GLSL shaders, CDN asset loaders, or client-side caching layers.

---

## 13. Database and Backend Dependency

- **Blocking Prerequisite:** The owner's local PostgreSQL database (`127.0.0.1:5432/magnificate`) currently lacks `20261129000000_tree_wish` (`TreeWish`, `TreeConfiguration`, enums).
- **Required Before Live Phase 5 Testing:**
  1. Owner performs PostgreSQL backup of `magnificate`.
  2. Owner authorizes and runs `npx prisma migrate deploy` against `127.0.0.1:5432/magnificate`.
  3. Verify `npx prisma migrate status` shows `10/10` migrations applied.
- **Note:** When `site.tree_hero_mode` is `"legacy"`, skipping the `treeWish` query in `getPublicHomepageSnapshot()` also protects `/` from failing even if `site.tree_hero_mode` has not been turned on yet.

---

## 14. Exact File Change Proposal

### Files Expected to Change
1. `src/server/services/public-site.service.ts` — Add `getPublicTreeHeroMode()` (reading `PlatformSetting` `"site.tree_hero_mode"`, defaulting `"legacy"`) and include `treeHeroMode` + `treeWishes` (empty array when `"legacy"`, `getPublicTreeWishes()` when `"2d"`/`"3d"`) in `getPublicHomepageSnapshot()`. Risk: Low. Tests: `tests/integration/phase4-public-api.test.ts` + new unit/integration tests.
2. `src/app/page.tsx` — Render `<HomepageWishTreeSection />` when `snapshot.treeHeroMode !== "legacy"`, passing `treeHeroMode`, `wishes`, and `canSubmitWish={canAccessMemberSections}`. Risk: Medium (homepage). Tests: `tests/e2e/countdown-homepage.spec.ts` + new homepage tree E2E.
3. `src/components/tree/TreeCanvas.tsx` *(only if `"3d"` mode is included in Phase 5)* — Add optional `wishes?: PublicTreeWishDto[]` and `onSelectWish?: (wish: PublicTreeWishDto) => void` props while preserving `/tree-preview` default rendering when `wishes` is omitted. Risk: Medium. Tests: `tests/unit/tree-renderer.test.ts`.

### New Files Potentially Required
4. `src/components/tree/HomepageWishTreeSection.tsx` (`"use client"`) — Handles `"2d"` vs `"3d"` mode, `detectWebGLSupport()`, `TreeErrorBoundary`, dynamic 3D import (`ssr: false`), `2D / List View` toggle, empty/error states, wish detail `<dialog>`, and member CTA link to `/tree-wishes`.
5. `tests/unit/homepage-tree-integration.test.ts` — Unit tests for `treeHeroMode` gating (`"legacy"`/`"2d"`/`"3d"`), wish-to-slot mapping, empty/error states.
6. `tests/e2e/homepage-tree-wish.spec.ts` — Playwright + `@axe-core/playwright` E2E tests for `"legacy"`, `"2d"`, `"3d"` (WebGL & fallback), ornament click/keyboard, hidden wish privacy, member CTA visibility, desktop + emulated mobile.

### Protected Files That Must Remain Untouched
- `src/lib/festival/tree-slots.ts` (150-slot geometry & `CLOCK_EXCLUSION_VOLUME`)
- `src/lib/festival/days.ts` (countdown state machine)
- `src/components/public/FestivalCountdown.tsx`
- `src/app/countdown/page.tsx`
- `src/app/tree-preview/page.tsx`
- `next.config.ts` (production CSP)
- `prisma/schema.prisma` & `prisma/migrations/*`
- `src/app/member/layout.tsx` & `src/lib/permissions/policy.ts`

---

## 15. Test Plan

- **Unit (`vitest`):** `treeHeroMode` parsing (`"legacy"` default, `"2d"`, `"3d"`), `getPublicHomepageSnapshot` skipping `treeWish` query in `"legacy"` mode, public DTO projection (no `authorId`/`moderationReason`), wish-to-slot mapping & hidden-slot preservation.
- **Integration (`vitest` against `@prisma/dev`):** `getPublicHomepageSnapshot()` with `PlatformSetting` `"site.tree_hero_mode"` set to `"legacy"`, `"2d"`, and `"3d"`; verifying `PUBLISHED`-only wishes returned and unauthorized visitors never receive private fields.
- **E2E & Accessibility (`@playwright/test` + `@axe-core/playwright` — already installed):**
  - Homepage `"legacy"` regression (`tests/e2e/countdown-homepage.spec.ts` passes unchanged).
  - Homepage `"2d"` and `"3d"` (plus WebGL-unavailable fallback) on desktop (`1280×800`) and emulated mobile (`Pixel 7`): ornament interaction, wish dialog, empty state, member CTA visibility (hidden for guests/students, visible for organizing members/admins), keyboard navigation, reduced-motion, `0` Axe violations, `0` horizontal overflow.

---

## 16. Risk Register

| Risk | Prob. | Impact | Mitigation | Verification |
|---|---|---|---|---|
| **Local DB missing `20261129000000_tree_wish`** | High | High | Require DB backup + `prisma migrate deploy` before Phase 5; skip `treeWish` query when mode is `"legacy"` | `prisma migrate status` + integration test |
| **Homepage regression (`/`)** | Medium | High | Gate behind `site.tree_hero_mode` (`"legacy"` default); place below existing interactive section | `tests/e2e/countdown-homepage.spec.ts` |
| **Homepage bundle bloat (Three.js)** | Medium | Medium | `next/dynamic(..., { ssr: false })` only when `treeHeroMode === "3d"` | `npm run build` bundle check |
| **WebGL failure / low-end mobile** | Medium | Medium | `detectWebGLSupport()`, `TreeErrorBoundary` -> `TreeFallback2D`, DPR `[1, 1.5]` | Playwright WebGL-disabled test |
| **Slot compaction / mismatch** | Low | High | Reuse `TREE_SLOTS` read-only by `slotIndex` | `tree-fallback-2d.test.ts` & `tree-wish.test.ts` |
| **Private data exposure on `/`** | Low | Critical | Reuse `getPublicTreeWishes()` (`PublicTreeWishDto[]`); server-gate member CTA | Integration + E2E assertions |
| **CSP violation from 3D canvas** | Low | High | Verified `0` CSP errors in Phase 2 `/tree-preview`; verify on `/` in `next start` | Production preview CSP test |
| **Hydration mismatch** | Low | Medium | `useHydrated()` + `ssr: false` for 3D canvas + `formatIstDateTime` | Playwright `pageerror` check |
| **Accessibility regression** | Medium | High | `TreeFallback2D` toggle + `<dialog>` focus management + `@axe-core/playwright` | Axe `0` violations + keyboard E2E |

---

## 17. Implementation Sequence (Not Executed)

1. **Prerequisite Gate (Owner Action):** Backup `127.0.0.1:5432/magnificate` and run `npx prisma migrate deploy` to apply `20261129000000_tree_wish`.
2. **Step 1 — Backend Snapshot & Feature Flag (`public-site.service.ts`):** Add `treeHeroMode` + `treeWishes` to `getPublicHomepageSnapshot()`. Verify with unit/integration tests. *Rollback:* revert `public-site.service.ts`.
3. **Step 2 — Homepage Section & 2D Mode (`HomepageWishTreeSection.tsx`, `src/app/page.tsx`):** Wire `"2d"` mode (`TreeFallback2D`) + member CTA to `/tree-wishes`. Verify with `countdown-homepage.spec.ts` + new E2E. *Rollback:* set `site.tree_hero_mode` to `"legacy"` or revert `page.tsx`.
4. **Step 3 — 3D Mode Integration (`TreeCanvas.tsx` optional `wishes` + `onSelectWish`):** Wire `PUBLISHED` wishes and click-to-dialog into `HomepageWishTreeSection.tsx` while keeping `/tree-preview` intact. Verify `npm run build`, WebGL fallback, and `0` CSP errors. *Rollback:* switch `site.tree_hero_mode` to `"2d"` or `"legacy"`.
5. **Step 4 — Full Verification & Phase 5 Audit:** Run `tsc`, `eslint`, `vitest`, `npm run build`, and Playwright + Axe E2E, then produce `MAGNIFICAT_TREE_PHASE_5_AUDIT.md`.

---

## 18. Rollback Considerations

- **Runtime Instant Rollback:** Set `PlatformSetting` `"site.tree_hero_mode"` to `"legacy"` (reverts homepage rendering immediately without code deploy) or `"2d"` (disables 3D WebGL while keeping the 2D wish tree live).
- **Code Rollback:** Revert `src/app/page.tsx`, `src/server/services/public-site.service.ts`, and remove `HomepageWishTreeSection.tsx`; Phases 1–4 routes (`/tree-wishes`, `/admin/tree-wishes`, `/api/tree-wishes/*`) continue operating independently.

---

## 19. Unresolved Decisions

1. **Initial Homepage `site.tree_hero_mode` Target for Phase 5:** Should Phase 5 ship with `"legacy"` default (requiring admin toggle in `/admin/settings` or seed), or should Phase 5 also add a `site.tree_hero_mode` selector to `/admin/settings`?
2. **3D vs 2D Scope in Phase 5:** Should Phase 5 implement both `"2d"` and `"3d"` modes on `/` immediately, or land `"2d"` first and `"3d"` in a sub-step?
3. **Host Database Migration Timing:** Confirmation of when PostgreSQL backup + `npx prisma migrate deploy` will be executed on `127.0.0.1:5432/magnificate`.

---

## 20. Final Recommendation

Proceed in two stages:
1. **First:** Owner backs up `127.0.0.1:5432/magnificate` and runs `npx prisma migrate deploy` so the local PostgreSQL database has `TreeWish` and `TreeConfiguration`.
2. **Second:** Authorize Phase 5 implementation starting with `public-site.service.ts` + `HomepageWishTreeSection.tsx` (`"2d"` + `"3d"` behind `site.tree_hero_mode` defaulting to `"legacy"`), preserving the hero, countdown, `TREE_SLOTS`, `/tree-preview`, and production CSP.

---

**PHASE 5 IMPLEMENTATION: NOT AUTHORIZED**

**DATABASE MIGRATION: NOT EXECUTED**

**SOURCE CODE MODIFICATION: NOT PERFORMED**

**DEPLOYMENT: NOT PERFORMED**

**OWNER REVIEW REQUIRED**

# MAGNIFICAT 2026 — CHRISTMAS TREE & COUNTDOWN HERO
## Phase 0 Audit: Architecture, Package Compatibility & Gate 0 Readiness

**Audit Date:** 2026-11-28  
**Phase:** Phase 0 (Read-Only Inspection — Zero application, schema, dependency, or config mutations)  
**Repository Root:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`  
**Status:** COMPLETE — Waiting for explicit Gate 0 owner approval before Phase 1

---

## 1. Repository State & Existing Working Tree

`git status --short` confirms the workspace currently contains uncommitted work from prior completed/audited phases (Phase 4 branding, Snowfall, Boot Screen, Dedicated `/countdown`, Club-Only Community/Gallery, and audit documents). **No files were modified by Phase 0**, and only this audit document (`MAGNIFICAT_TREE_PHASE_0_AUDIT.md`) was created.

Unrelated open backlog items tracked in [`MAGNIFICAT_COMPREHENSIVE_PROJECT_STATUS.md`](./MAGNIFICAT_COMPREHENSIVE_PROJECT_STATUS.md) remain open and are **not** resolved by this tree initiative:
- Pending retirement of legacy `RoleKey.STUDENT` (`FINAL_ACCESS_MODEL_REVIEW.md`, `auth.service.ts`)
- Host PostgreSQL (`127.0.0.1:5432/magnificate`) previously unreachable (`P1001`)
- Live Resend email delivery & signed webhooks unverified
- Cloud media storage (`S3`/`R2`) unimplemented (local disk only)

---

## 2. Verified Existing Architecture

| Layer | Verified Implementation | Key Files |
|---|---|---|
| **Framework & Runtime** | Next.js `^16.4.6` (App Router, `--webpack` in `dev` & `build`), React `^19.3.1`, React DOM `^19.3.1`, TypeScript `^5.9.3`, Tailwind CSS `^4.3.5` | `package.json`, `tsconfig.json`, `next.config.ts` |
| **Root Layout & Layering** | `<AnimationPreferenceProvider>`, `<InitialBootScreen />`, `<SnowfallOverlay />` (`z-45`), burgundy `<header>` (`z-30`), `<main id="main-content">`, `<footer>` | `src/app/layout.tsx`, `src/components/branding/BrandLoadingScreen.tsx`, `src/components/branding/SnowfallOverlay.tsx` |
| **Homepage Hero** | `force-dynamic` Server Component calling `getCurrentAuthContext()` + `getPublicHomepageSnapshot(authUser)`. Renders `storybook-paper` hero (`lg:grid-cols-[1fr_auto]`) with `<FestivalCountdown />`, `<SantaCompanion pose="sleigh-arrive" size="lg" />`, CTAs, followed by `<BackgroundMusicControl />`, `<InteractiveChristmasObjects />`, 12-day chapter grid, events, announcements, and club-only gallery/memories | `src/app/page.tsx` |
| **Dedicated `/countdown`** | `force-dynamic` Server Component calling `getPublicCountdownPageData()`. Uses `CountdownStorybookExperience` + `useCountdownClock` + `FestivalCountdown` targeting Dec 1 opening | `src/app/countdown/page.tsx`, `src/components/countdown/CountdownStorybookExperience.tsx`, `src/lib/hooks/use-countdown-clock.ts` |
| **Existing 2D Gallery Tree** | Separate club-only Polaroid pyramid gallery (`1+2+3+4+5` slots) with accessible modal & `GoldStarTopper`. Completely separate from the homepage Wish Tree | `src/components/public/ChristmasGalleryTree.tsx`, `src/lib/festival/gallery-tree.ts` |
| **Database & APIs** | PostgreSQL + Prisma `^7.10.1` (`@prisma/adapter-pg`), 41 models, 22 enums, 9 migrations. API routes use `withApiHandler`, `assertSameOriginRequest`, `enforceRateLimit`, Zod schemas, and `recordAuditLog` | `prisma/schema.prisma`, `src/lib/http/api-response.ts`, `src/app/api/community/posts/route.ts`, `src/server/services/community-board.service.ts` |
| **Admin Portal** | `src/app/admin/layout.tsx` enforces `ADMIN` role via `AdminShell` (`ADMIN_NAV_GROUPS` in `src/components/admin/AdminShell.tsx` includes `Moderation & Content` group: `/admin/letters`, `/admin/community`, `/admin/gallery`, `/admin/memories`, `/admin/announcements`, `/admin/content`) | `src/app/admin/layout.tsx`, `src/components/admin/AdminShell.tsx` |

---

## 3. Countdown Separation Plan

### Current Behavior (`src/lib/festival/days.ts`, `src/server/services/public-site.service.ts`)
- `getPublicFestivalDates()` reads `PlatformSetting` (`key: "event.festival_dates", isPublic: true`) and `process.env.MAGNIFICATE_OPENING_AT`.
- `resolveAuthoritativeFestivalConfig()` & `getCountdownSnapshot()` compute `BEFORE | LIVE | ENDED | UNAVAILABLE` targeting `openingAtIso` (defaulting to `2026-12-01T00:00:00.000+05:30`).
- `getFestivalDays()` controls the 12-day (`2026-12-01` to `2026-12-12`) chapter release schedule.

### Target Separation Design (For Phase 1 & Phase 11)
1. **Preserve Opening-Day Engine:** Keep `openingAtIso`, `MAGNIFICATE_OPENING_AT`, `getCountdownSnapshot()`, `getFestivalDays()`, and `/countdown` untouched so December 1 opening countdown and 12-day unlocks never regress.
2. **Add Final-Day Target Support:** Extend `event.festival_dates` JSON handling in `resolveAuthoritativeFestivalConfig()` with optional `finalDayAtIso` / `finalDayTimeIst` (and optional `process.env.MAGNIFICATE_FINAL_DAY_AT` fallback), resolving provisionally to `2026-12-12T11:00:00+05:30` (`isFinalDayProvisional: true` when no explicit final-day override is set).
3. **Add Pure Final-Day Snapshot Function:** `getFinalDayCountdownSnapshot(now, config)` returning states `BEFORE_FINAL_DAY`, `FINAL_DAY_COUNTDOWN`, `FINAL_DAY_LIVE`, `ENDED`, and `UNAVAILABLE`.
   - Reaching `2026-12-12T11:00:00+05:30` (or `00:00` on Dec 12) transitions to `FINAL_DAY_LIVE`—never `ENDED` until after `2026-12-12T23:59:59.999+05:30` (IST).
   - `Asia/Kolkata` remains internal; the homepage timepiece displays `MAGNIFICAT FINAL DAY` / `12 DECEMBER 2026` (plus provisional-time note when provisional) with **no** visible `"Asia/Kolkata (IST)"` string.
   - Server `serverNowMs` + `serverSkewOffsetRef` + `visibilitychange` + `1000ms` interval stay outside the 60fps R3F `useFrame` loop.

---

## 4. Package Compatibility Evidence (Read-Only `npm view` Verification)

Queried live npm registry (`dist-tags` and `peerDependencies`) against installed `react@^19.3.1`, `react-dom@^19.3.1`, `next@^16.4.6`:

| Package | Stable `latest` Tag | Verified `peerDependencies` | Compatibility Verdict |
|---|---|---|---|
| `three` | `0.187.0` | — | **COMPATIBLE** (standard WebGL/ESM) |
| `@react-three/fiber` | `9.8.2` | `react: ">=19 <19.4"`, `react-dom: ">=19 <19.4"`, `three: ">=0.156"` | **COMPATIBLE & STABLE** (`9.8.2` is `latest`, not beta; explicitly supports React `19.3.1`) |
| `@react-three/drei` | `10.7.9` | `react: "^19"`, `react-dom: "^19"`, `three: ">=0.159"`, `@react-three/fiber: "^9.0.0"` | **COMPATIBLE & STABLE** (`10.7.9` is `latest`, matches R3F `^9.0.0` and React `^19`) |

- **Audit Correction Confirmed:** The prior audit's concern that R3F v9 was beta-only is superseded by live registry metadata: `@react-three/fiber@9.8.2` and `@react-three/drei@10.7.9` are stable `latest` releases supporting React `19.3.1`.
- **CSP Note (`next.config.ts`):** Production CSP currently has `script-src 'self' 'unsafe-inline'`. Do **not** add `'unsafe-eval'` pre-emptively; verify actual `next build && next start` browser console/CSP behavior in Phase 6.
- **No packages installed in Phase 0.** TypeScript types (`@types/three`) will also be verified before Phase 6 installation.

---

## 5. Security, Eligibility & Database Findings

### Eligibility (`src/lib/permissions/policy.ts`)
- `canAccessClubCommunityAndGallery(user)` checks:
  1. `user && user.status === "ACTIVE"`
  2. `hasRole(user, "ADMIN")` → `true`
  3. Otherwise `Boolean(getOrganizingClubMembership(user))` → requires `hasRole(user, ["CLUB_MEMBER", "ADMIN"])` AND an active `ClubMembership` (`isActive && isOrganizingClub === true && clubIsActive !== false`).
- **Gap / Guardrail:** Because `STUDENT` login is not yet retired in `auth.service.ts`, wish endpoints **must** use `requireClubCommunityAndGalleryAccess()` (or a dedicated `requireTreeWishEligibility()` helper with identical strictness) so `STUDENT`, guest, inactive, and non-organizing-club accounts are always rejected (`401`/`403`).

### Proposed Database Model (For Phase 2 Review — Not Created Yet)
- No `TreeWish` model currently exists in `prisma/schema.prisma`.
- Proposed `TreeWish` model: `id` (UUID PK), `authorId` (`@unique`, UUID FK → `User`), `ornamentType` (14-value `OrnamentType` enum), `message` (plain text, SQL `CHECK (char_length(btrim(message)) BETWEEN 1 AND 500)`), `displayName` (nullable String, falls back to `"Anonymous CMS Member"` in DTO/UI), `slotIndex` (`@unique`, Int `1..150`, SQL `CHECK ("slotIndex" BETWEEN 1 AND 150)`), `moderationStatus` (`PUBLISHED | HIDDEN_BY_MODERATOR`), `moderatedById`, `moderatedAt`, `moderationReason`, `createdAt`.
- Moderation sets `HIDDEN_BY_MODERATOR` without deleting the row, freeing `authorId` quota, or reassigning `slotIndex`.

---

## 6. Visual References & Component Boundaries

- **Verified Assets & References:**
  - `public/branding/cms-logo-animated.svg` + uploaded CMS monogram: Preserve exact proportions on tree mat, wall banner, and CMS ornament.
  - `public/branding/Magnificat Poster.pdf` + uploaded poster: Burgundy (`#54182F`), parchment (`#FDF8EE`), champagne gold (`#D6B477`), deep purple, warm candlelight, pine boughs; displays provisional `12 December 2026 · 11:00AM ONWARDS`.
  - Illuminated golden clock reference: Dark rectangular bezel, warm sparkling gold LED-dot numerals, crimson inner glow → implement via 3D housing mesh + `1 Hz` updated `CanvasTexture` hung from a mid-upper front branch (never lower trunk), with semantic DOM countdown values outside `<canvas>`.
  - Current homepage & countdown screenshots: Confirms replacement target immediately below `<header>` in `src/app/page.tsx`, preserving navigation, CTAs, `BackgroundMusicControl`, `InteractiveChristmasObjects`, and 12-day chapters.
- **Renderer Isolation:**
  - `ChristmasTreeHero.tsx` (`"use client"`) owns WebGL detection, ErrorBoundary, `dynamic(() => import("./TreeCanvas"), { ssr: false })`, `ChristmasTree2DFallback`, `AccessibleWishDirectory`, `WishComposerModal`, and `WishReaderModal`.
  - `TreeCanvas.tsx` receives typed props (`CountdownSnapshot`, `PublicTreeWishDto[]`, `onSelectWish`, `animationsEnabled`) and has zero auth, DB, or countdown logic.

---

## 7. Exact Proposed Phase 1 Scope (Pending Gate 0 Approval)

If Gate 0 is approved, **Phase 1** will cover **only** domain contracts, validation, and the deterministic slot algorithm (zero DB migrations, zero UI/homepage changes, zero npm installs):
1. Extend `src/lib/festival/days.ts` (and unit tests) with final-day countdown types, config resolution (`finalDayAtIso`, provisional `2026-12-12T11:00:00+05:30`), and `getFinalDayCountdownSnapshot()`.
2. Create `src/lib/validation/tree-wish-schemas.ts` (14 `ORNAMENT_TYPES`, 500-char plain-text wish schema, optional `displayName`, moderation schema).
3. Create `src/lib/festival/tree-slots.ts` mapping `slotIndex (1..150)` deterministically to 3D coordinates `(x, y, z, branchAngle)` and 2D coordinates `(row, col)`, with a reserved hanging-clock exclusion zone and geometry-aware minimum-distance collision verification.
4. Define feature-flag contract (`site.tree_hero_mode`: `"3d" | "2d" | "legacy"`) and shared DTO interfaces (`PublicTreeWishDto`, `MyTreeWishStatusDto`).
5. Add unit tests (`tests/unit/tree-wish.test.ts`, final-day countdown tests) and produce `MAGNIFICAT_TREE_PHASE_1_AUDIT.md`.

---

## 8. Unresolved Risks Entering Phase 1

1. **Clock Exclusion & 150-Slot Geometry Spacing:** Deterministic slot coordinates must be validated against actual bounding radii of all 14 ornament types and the hanging clock volume so no overlapping occurs at 150 wishes.
2. **Final-Day State Boundary:** Exact transition threshold between `BEFORE_FINAL_DAY` and `FINAL_DAY_COUNTDOWN` (e.g., whether `FINAL_DAY_COUNTDOWN` is active immediately or within a specific window before Dec 12) should be kept clean and unambiguous in Phase 1 contracts.
3. **Production CSP & Mobile GPU Headroom:** Deferred to Phase 6 / Phase 12 empirical browser testing (no assumptions made in Phase 0).

**Gate 0 Status:** ⏸️ **STOPPED — Awaiting explicit owner approval to begin Phase 1.**

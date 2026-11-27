# MAGNIFICAT 2026 — PUBLIC HOMEPAGE COUNTDOWN IMPLEMENTATION AUDIT

**Audit Date:** 2026-11-28  
**Scope:** Focused implementation of the retro 2D Christmas storybook public homepage countdown experience on the existing Magnificate platform (`/` and shared `Asia/Kolkata` countdown backend/client pipeline).  
**Status:** **Implemented & Verified** (All lint, typecheck, production build, Vitest unit/integration/security, and Playwright desktop/mobile E2E + Axe accessibility checks pass after the final edit; awaiting explicit approval before further Phase 5 work).

---

## 1. Visual Inspection Findings (Before Implementation)

- Inspected `/` (`src/app/page.tsx`), [`FestivalCountdown.tsx`](./src/components/public/FestivalCountdown.tsx), [`days.ts`](./src/lib/festival/days.ts), and [`public-site.service.ts`](./src/server/services/public-site.service.ts):
  - Prior homepage placed the countdown underneath a multi-button CTA band rather than elevating it as the immediate above-the-fold hero focal centerpiece.
  - Prior countdown logic hardcoded `00:00:00+05:30` on `2026-12-01` without supporting an authoritative configurable `openingAtIso` / `openingTimeIst` timestamp, environment override (`MAGNIFICATE_OPENING_AT`), or graceful `UNAVAILABLE` degradation on malformed/missing configurations.
  - Prior `LIVE` UI kept rendering a ticking countdown grid alongside a secondary badge instead of cleanly replacing the countdown timer with a celebratory event-live announcement.
  - Client ticking previously relied on raw `new Date()` without anchoring against SSR `serverNowMs` or resyncing cleanly on `visibilitychange`.

---

## 2. Architecture & Design Choices Implemented

### A. Single Authoritative `Asia/Kolkata` Configuration & Time Engine ([`src/lib/festival/days.ts`](./src/lib/festival/days.ts))
- Introduced `resolveAuthoritativeFestivalConfig()` with explicit precedence (`PlatformSetting` `"event.festival_dates"` -> optional `MAGNIFICATE_OPENING_AT` env override -> validated `2026-12-01..2026-12-12` IST baseline) and strict validation (`isValidIstCalendarDate`, `parseAuthoritativeIstTimestamp` requiring explicit `Z` or `[+-]HH:MM` offset).
- Supports explicit `openingAtIso`, optional `openingTimeIst`, and optional `liveHeadline` while never inventing an unconfirmed ceremony hour:
  - Date-only config sets `configStatus: "PERIOD_START"` and `openingTimeConfigured: false`.
  - Confirmed timestamp sets `configStatus: "CONFIRMED"` and `openingTimeConfigured: true`.
  - Malformed payloads or unsupported timezone overrides return `configStatus: "INVALID"` (`requireExplicitConfig: true` when absent returns `"MISSING"`), driving `phase: "UNAVAILABLE"` with zero exceptions and zero `NaN` / negative digits.
- Added `calculateRemainingBreakdown()` and extended `getCountdownSnapshot()` with `serverNowMs` (UTC epoch ms computed on the server), `targetIso`, `openingAtIso`, `openingLabelIst`, `openingTimeConfigured`, `liveHeadline`, and clamping at zero before transitioning cleanly from `BEFORE` -> `LIVE` -> `ENDED`.

### B. Public Server Data Wiring ([`src/server/services/public-site.service.ts`](./src/server/services/public-site.service.ts))
- Updated `getPublicFestivalDates()` to parse `PlatformSetting` `"event.festival_dates"` plus optional `process.env.MAGNIFICATE_OPENING_AT` through `resolveAuthoritativeFestivalConfig()`, exposing resolved config metadata cleanly to both SSR (`/`) and `GET /api/public/overview` without altering database schemas or migrations.

### C. Accessible Retro 2D Storybook Countdown Component ([`src/components/public/FestivalCountdown.tsx`](./src/components/public/FestivalCountdown.tsx))
- Framed inside a retro 2D painterly storybook aesthetic harmonizing with Magnificate's existing visual identity: Deep Christmas Red (`#7F1D1D` / `#8B1A24`), Warm White & Cream (`#FFFDF7` / `#F8F0DF`), Pine Green (`#14532D`), Soft Gold (`#C89D54` / `#D6B477`), and Powder Blue (`#E6F0F7` / `#1E3A5F`).
- Added `<StorybookHollyDivider />` SVG ornament and `<CountdownUnitTile />` (`Days`, `Hours`, `Minutes`, `Seconds`) with tabular numerals (`tabular-nums`), warm gradient parchment plaque shading, and responsive `2x2` (mobile) / `4x1` (tablet & desktop) geometry.
- **Timer & Clock Accuracy:** Computes server clock delta (`serverSkewOffsetRef = initialSnapshot.serverNowMs - Date.now()`), schedules a clean `1000ms` interval only while `phase === "BEFORE"`, deduplicates unchanged state updates to avoid redundant renders, resyncs immediately via `visibilitychange` when a tab wakes from sleep, and clears all listeners/timers on unmount.
- **Zero -> Live Replacement:** When remaining milliseconds reach `0`, the numeric tile grid is completely removed and replaced in-place by `[data-testid="countdown-live-state"]` (Pine Green celebratory banner, day indicator `Day X of 12`, `Explore Live Events`, and `View Daily Schedule`) with no forced page redirect. `ENDED` and `UNAVAILABLE` states likewise render dedicated accessible banners.
- **Motion, Snow & Accessibility:** Reuses the existing site-wide `<SnowfallOverlay />` and `useAnimationPreference()` provider (no duplicate snow layers or audio autoplay); splits a silent `<dl aria-live="off">` ticking readout from a phase-change-only `aria-live="polite"` announcement so assistive technologies are never spammed every second.

### D. Homepage Focal Hierarchy & Supporting Fixes ([`src/app/page.tsx`](./src/app/page.tsx), [`src/app/globals.css`](./src/app/globals.css), [`src/app/layout.tsx`](./src/app/layout.tsx))
- Elevated `<FestivalCountdown />` (keyed by `${configStatus}:${openingAtIso ?? "none"}`) into the primary hero card (`section.storybook-paper`), positioning `Magnificate 2026`, `Santa's Christmas Journey`, countdown units, dates (`Dec 1–12 IST`), `SantaCompanion`, and primary exploration CTAs (`Explore All Events`, `Schedule & Archive`, `Public Gallery`) cleanly above the fold on desktop, tablet, and mobile (`412x915`) while leaving all existing sections intact below.
- Scoped `@media (prefers-reduced-motion: no-preference)` settle motion without fading opacity below `1` (preventing transient mid-animation WCAG AA contrast dips) and added `@media (forced-colors: active)` border rules in [`globals.css`](./src/app/globals.css).
- Scoped the pre-hydration duplicate route-loader CSS suppressor with `html:not([data-boot-seen="1"])` in [`globals.css`](./src/app/globals.css) + `data-boot-phase='dismissed'` in [`layout.tsx`](./src/app/layout.tsx) (fixing SSR route loading indicator visibility after `boot-seen` is set), eliminated `transition-colors` midpoint contrast flicker on [`AdminShell.tsx`](./src/components/admin/AdminShell.tsx) sidebar links, and applied immediate UI list/banner update upon `DELETE` in [`LettersModerationManager.tsx`](./src/components/admin/LettersModerationManager.tsx).

---

## 3. Preserved Boundaries & Constraints Confirmed

- **No authentication or RBAC weakening:** `/` remains publicly accessible without login; `/admin`, `/member`, and `/account` portal gating, roles, and permissions remain completely untouched.
- **No database schema/migration modifications:** Zero changes to `prisma/schema.prisma` or `prisma/migrations`.
- **No new npm dependencies:** Built solely on native TypeScript, React, `Intl.DateTimeFormat("...", { timeZone: "Asia/Kolkata" })`, Tailwind CSS utilities, and existing internal helpers.

---

## 4. Verification Results (All Executed After Final Code Edit)

- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run build` (`next build --webpack`): **PASS** (compiled in `6.7s`, TypeScript finished `3.4s`, `6 / 6` static pages generated cleanly)
- `npm run test` (Vitest against isolated `@prisma/dev` PostgreSQL): **PASS** (`26 / 26` test files, **`89 / 89`** tests passed in `287.19s` — including [`tests/unit/countdown-homepage.test.ts`](./tests/unit/countdown-homepage.test.ts) (`3` tests), [`tests/unit/phase4-festival.test.ts`](./tests/unit/phase4-festival.test.ts) (`2` tests), and extended configurable/malformed `GET /api/public/overview` integration assertions in [`tests/integration/phase4-public-api.test.ts`](./tests/integration/phase4-public-api.test.ts) (`2` tests))
- `npm run test:e2e` (Playwright + `@axe-core/playwright` across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7`): **PASS** (**`26 / 26`** tests passed in `7.8m` — including [`tests/e2e/countdown-homepage.spec.ts`](./tests/e2e/countdown-homepage.spec.ts) verifying IST timezone invariance under `America/New_York`, live second-by-second ticking, zero-to-`LIVE` replacement & reload persistence, malformed config `UNAVAILABLE` handling, `prefers-reduced-motion: reduce`, zero console/page errors, zero horizontal overflow, and zero Axe WCAG AA violations)

### Captured Visual Evidence (`QA/evidence/countdown/`)
1. [countdown-desktop.png](./QA/evidence/countdown/countdown-desktop.png) — Desktop `1280×800` (`BEFORE` state above the fold)
2. [countdown-tablet.png](./QA/evidence/countdown/countdown-tablet.png) — Tablet `768×1024` (`BEFORE` state)
3. [countdown-mobile.png](./QA/evidence/countdown/countdown-mobile.png) — Mobile `412×915` (`BEFORE` state above the fold)
4. [countdown-live-desktop.png](./QA/evidence/countdown/countdown-live-desktop.png) — Desktop `1280×800` (`LIVE` replacement state after reaching opening timestamp)

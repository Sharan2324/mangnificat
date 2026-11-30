# MAGNIFICATE 2026 — PUBLIC CHRISTMAS COUNTDOWN ARCHITECTURE BRIEF & ROADMAP ADDENDUM

**Date:** 2026-11-28  
**Mode:** Inspection-Only Project Brief & Architecture Proposal (**No code, schema, auth, or deployment edits made**)  
**Status:** **Awaiting Explicit User Approval Before Implementation**

---

## 1. Repository Inspection Findings (Current Baseline)

Direct inspection of the active Next.js `16.4.6` App Router codebase confirms a partial Phase 4 baseline countdown is already implemented without authentication requirements, alongside specific gaps relative to the updated **Magnificat 2026 Countdown** brief:

1. **Public Homepage Integration ([`src/app/page.tsx`](./src/app/page.tsx#L92-L93)):**
   - Currently renders `<FestivalCountdown initialSnapshot={snapshot.countdown} />` on the public homepage (`/`) directly below `<BackgroundMusicControl />` and above `<InteractiveChristmasObjects />`.
2. **Existing Logic / Presentation Separation ([`src/lib/festival/days.ts`](./src/lib/festival/days.ts) & [`src/components/public/FestivalCountdown.tsx`](./src/components/public/FestivalCountdown.tsx)):**
   - `days.ts` contains pure TypeScript calculation utilities (`getCountdownSnapshot()`, `buildFestivalDayDates()`, `getFestivalDays()`) with **zero external countdown dependencies**.
   - `FestivalCountdown.tsx` is a standalone `"use client"` presentation component updating every `1000ms` via `window.setInterval` inside `useEffect`.
3. **Configuration & Data Pipeline ([`src/server/services/public-site.service.ts`](./src/server/services/public-site.service.ts), [`src/app/api/public/overview/route.ts`](./src/app/api/public/overview/route.ts), [`prisma/seed.ts`](./prisma/seed.ts), [`src/components/admin/SettingsManager.tsx`](./src/components/admin/SettingsManager.tsx)):**
   - `PlatformSetting` (`key: "event.festival_dates"`, `isPublic: true`) stores JSON `{ startDate: "2026-12-01", endDate: "2026-12-12" }`, editable in Admin -> Platform Settings (`/admin/settings`, [`settings.service.ts`](./src/server/services/settings.service.ts)) with full RBAC (`SETTINGS_READ` / `SETTINGS_MANAGE`) and audit logging (`setting.upserted`).

### Identified Gaps Against the New Countdown Brief

| Requirement Area | Current Implementation in Workspace | Required Adjustment (Upon Approval) |
| --- | --- | --- |
| **Configurable Opening Date & Time** | `days.ts:97` hardcodes midnight `${startDateIst}T00:00:00.000+05:30` from `event.festival_dates`; no exact opening hour/minute or confirmation state exists (`PHASE_4_AUDIT.md` also notes poster listed Dec 12, 11:00 AM IST while Dec 1–12 calendar unlocks daily). | Extend public configuration (`PlatformSetting`) with explicit configurable opening timestamp (`openingAtIso` in `Asia/Kolkata`, nullable) and `openingConfirmed` flag so no opening time is invented or hardcoded. |
| **Post-Opening State** | When `now >= startMs` (`phase === "LIVE"`), `FestivalCountdown.tsx:51-70` continues displaying the 4-box ticking `<dl>` timer counting down to Dec 12 `23:59:59.999+05:30`. | At `0` / opening time, **replace** the countdown timer cleanly with a dedicated celebratory **"Event Live / In Progress"** Christmas experience panel (and crisp post-festival archive state after Dec 12 IST). |
| **Visual Identity (Purple & Gold)** | `FestivalCountdown.tsx:37-68` uses amber/cream (`#FFFDF7`, `#B45309`, `#F8F0DF`) and crimson (`#7F1D1D`, `#9B1C1C`) cards. | Restyle into an **elegant royal/plum purple and champagne gold (`#D6B477` / `#E8CEA0`) Christmas focal experience** harmonized with CMS branding (`CmsLogoMark`, `storybook-heading`, `storybook-script`) and seasonal ornaments. |
| **Cross-Device Accuracy** | `FestivalCountdown.tsx:18` ticks using client `new Date()` directly inside `setInterval`. | Pass server timestamp anchor (`serverNowMs`) in `CountdownSnapshot` so client tick calculation applies `serverOffsetMs` + `visibilitychange` resync, preventing drift across skewed device clocks and refreshes. |
| **Reduced Motion & A11y** | No explicit `useAnimationPreference()` or `prefers-reduced-motion` hook on transitions/sparkles; unit cards lack explicit per-unit accessible context. | Integrate [`AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx) (`prefers-reduced-motion`), suppress decorative sparkle/glow animations under reduced motion, keep numeric readout accessible without noisy per-second `aria-live` chatter, and announce phase transitions politely. |

---

## 2. Recommended Placement & UX Integration

- **Primary Integration (`/` — Public Homepage):**
  - Keep `/` publicly accessible without authentication and elevate the **Magnificat 2026 Christmas Countdown** inside [src/app/page.tsx](./src/app/page.tsx) prominently beneath the opening hero banner (preserving existing layout rhythm above `<InteractiveChristmasObjects />` and the 12 festival chapter cards).
- **Optional Secondary Reference (`/events` / `/schedule`):**
  - Can surface a compact read-only status pill or deep link back to `/` or the live daily chapter once approved, avoiding duplicate timers across secondary views to protect runtime performance.
- **Configuration States (No Invented Opening Time):**
  1. **`UNCONFIRMED` (or `openingConfirmed: false` / `openingAtIso: null`):** Displays the confirmed Dec 1–12, 2026 (`Asia/Kolkata`) festival window and CMS festive announcement (`"Opening date & time to be announced — Dec 1–12, 2026 IST"`) without inventing a fake clock target.
  2. **`COUNTDOWN` (`now < openingMs`):** Prominent responsive `Days · Hours · Minutes · Seconds` timer in purple & champagne gold, updating every second cleanly without reload.
  3. **`LIVE` (`openingMs <= now <= endMs`):** Countdown digits hit `00` and transition cleanly out, replaced by an interactive **"Magnificat 2026 Is Live — Enter Today's Christmas Chapter"** showcase.
  4. **`ENDED` (`now > endMs`):** Displays the **Magnificat 2026 Festive Archive** summary state.

---

## 3. Existing Modules & Components Reused (Zero Reinvention)

- **Configuration Storage & Validation:** Reuse existing Prisma `PlatformSetting` model (JSONB value + `isPublic: true` — **zero database schema migration required**), [`settings.service.ts`](./src/server/services/settings.service.ts), [`SettingsManager.tsx`](./src/components/admin/SettingsManager.tsx), and [`admin-schemas.ts`](./src/lib/validation/admin-schemas.ts) (extend validation specifically for `event.festival_dates` / `event.countdown_config`).
- **Public Server Data Pipeline:** Reuse [`public-site.service.ts`](./src/server/services/public-site.service.ts) (`getPublicFestivalDates()`, `getPublicHomepageSnapshot()`) and [`/api/public/overview`](./src/app/api/public/overview/route.ts).
- **Domain Time & Calculation Logic:** Extend pure functions in [`src/lib/festival/days.ts`](./src/lib/festival/days.ts) and [`src/lib/format/date.ts`](./src/lib/format/date.ts) (`Asia/Kolkata` explicit formatting & ISO validation), keeping 100% of time math cleanly isolated from UI components.
- **Branding, Motion & Visual System:** Reuse [`CmsLogoMark.tsx`](./src/components/branding/CmsLogoMark.tsx) / `public/branding/cms-logo-animated.svg` identity cues, [`AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx) (`useAnimationPreference`), [`SnowfallOverlay.tsx`](./src/components/branding/SnowfallOverlay.tsx), and `globals.css` design tokens (2D CSS/SVG only, zero external libraries).

---

## 4. Proposed Configuration Schema (`PlatformSetting`)

Store public countdown configuration inside existing PostgreSQL `PlatformSetting` (`isPublic: true`) editable by Admins at `/admin/settings` and audited via `AuditLog`:

```json
{
  "key": "event.festival_dates",
  "isPublic": true,
  "value": {
    "startDate": "2026-12-01",
    "endDate": "2026-12-12",
    "openingAtIso": null,
    "openingConfirmed": false,
    "timezone": "Asia/Kolkata",
    "liveHeadline": "Magnificat 2026 is Live!"
  }
}
```

- When confirmed by organizers, an Admin updates `openingAtIso` (e.g. an explicit `+05:30` IST ISO timestamp within the festival calendar) and sets `openingConfirmed: true` directly in `/admin/settings` (or an optional dedicated form section reusing `PUT /api/admin/settings`) — zero code edits or redeployments required.

---

## 5. Roadmap Alignment & Implementation Gate

- **Implementation Placement in Roadmap ([`PROJECT_STATUS.md`](./PROJECT_STATUS.md)):**
  - Scheduled cleanly as part of **Pre-Phase 5 / Phase 5 (Full Platform Integration & QA)** alongside any approved visual refinements, keeping Phase 1–4 deliverables intact.
  - **Planned Implementation Verification Scope (Post-Approval):**
    - Unit tests in `tests/unit/` validating unconfirmed state, exact `Asia/Kolkata` boundary math, zero-reaching transition, server clock offset calculation, and Zod rejection of malformed `openingAtIso`.
    - Integration test confirming `/api/public/overview` exposes public countdown config cleanly and `PUT /api/admin/settings` updates live SSR countdown state.
    - Playwright E2E + `@axe-core/playwright` (`chromium-desktop` & `Pixel 7` mobile) verifying live ticking, `0 -> LIVE` transition replacement, `prefers-reduced-motion`, purple/gold contrast (`>= 4.5:1`), and zero mobile overflow.
- **Approval Gate:** **No application files, Prisma schemas, auth flows, or deployment files were changed.** Awaiting explicit project-owner approval to implement.

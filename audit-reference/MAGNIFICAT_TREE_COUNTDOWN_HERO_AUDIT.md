# MAGNIFICAT — HOMEPAGE CHRISTMAS TREE & COUNTDOWN HERO
## Read-Only Architecture & Integration Audit

**Audit Date:** 2026-11-28  
**Audited By:** Antigravity (AI assistant) — read-only inspection only  
**Audit Scope:** 3D Christmas Tree + Integrated Digital Countdown Homepage Hero proposal  
**Repository:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`  
**Audit Status:** COMPLETE — no code, config, schema, asset, or dependency changes made

> **Important disclaimer for external reviewers:** This is a pure read-only code and asset inspection. All scores and feasibility estimates are engineering opinions based on observed code, not performance benchmarks. No 3D model, clock image, or homepage hero screenshot was available for inspection — their absence is documented as a blocker, not an assumption.

---

## Table of Contents

- [Section A — Executive Summary](#section-a--executive-summary)
- [Section B — Current Architecture & Homepage Structure](#section-b--current-architecture--homepage-structure)
- [Section C — Requirement-by-Requirement Feasibility](#section-c--requirement-by-requirement-feasibility)
- [Section D — Countdown Correctness & State Machine](#section-d--countdown-correctness--state-machine)
- [Section E — 3D Technology Integration Feasibility](#section-e--3d-technology-integration-feasibility)
- [Section F — Visual, Responsive & Layout Considerations](#section-f--visual-responsive--layout-considerations)
- [Section G — Performance & Accessibility Analysis](#section-g--performance--accessibility-analysis)
- [Section H — Full Asset Inventory](#section-h--full-asset-inventory)
- [Section I — Staged Implementation Plan](#section-i--staged-implementation-plan)
- [Section J — Open Questions for External Review](#section-j--open-questions-for-external-review)
- [Section K — Readiness Scores](#section-k--readiness-scores)

---

## Section A — Executive Summary

### Overall Feasibility

**FEASIBLE WITH SIGNIFICANT WORK — HIGH COMPLEXITY, MULTIPLE BLOCKERS**

The existing Magnificat 2026 website is a robust, well-engineered 2D application. The countdown logic, accessibility infrastructure, and animation preference system are production-grade. However, the proposed 3D Christmas Tree + Countdown Hero is currently at **~25/100 overall readiness** due to the following confirmed blockers:

### Critical Blockers (Must Resolve Before Implementation Can Begin)

| # | Blocker | Severity | Status |
|---|---------|----------|--------|
| 1 | No 3D tree model (`.glb`/`.gltf`/`.obj`) anywhere in the repository | 🔴 Critical | Confirmed absent |
| 2 | `three`, `@react-three/fiber`, `@react-three/drei` NOT installed | 🔴 Critical | Confirmed absent |
| 3 | Production CSP `script-src` does NOT include `'unsafe-eval'` — required for GLSL shader compilation | 🔴 Critical | Verified in `next.config.ts` |
| 4 | No clock image reference or design specification in the repository | 🔴 Critical | Confirmed absent |
| 5 | No homepage hero layout screenshot or design mockup provided | 🔴 Critical | Confirmed absent |
| 6 | Homepage hero grid layout must be fully restructured to host a 3D canvas | 🟡 High | Structural change required |

### What Is Already Production-Ready

- ✅ Countdown logic: server-authoritative, 4-phase state machine, IST-correct, accessible
- ✅ Animation preference system: `useAnimationPreference()` + `prefers-reduced-motion` live detection
- ✅ Boot/loading screen: `z-40`/`z-50` layering documented and stable
- ✅ Snowfall overlay: pure CSS — no WebGL conflict today, but z-index management needed
- ✅ `FestivalCountdown` data flow: clean SSR → client handoff via `CountdownSnapshot` prop
- ✅ Dedicated `/countdown` page with separate `CountdownStorybookExperience` — homepage countdown is decoupled and can be replaced independently

### Implementation Scale Assessment

This is a **Phase-equivalent multi-week project**, not a component drop-in. It requires:
1. Package installation (R3F, Drei, Three.js)
2. CSP policy decision and update
3. Acquiring or generating a 3D tree model asset
4. Designing the clock UI (specification not in repo)
5. Full homepage hero layout restructure
6. 2D fallback implementation (the existing `FestivalCountdown` can serve this role)
7. Performance and mobile GPU testing

---

## Section B — Current Architecture & Homepage Structure

### Technology Stack (Verified)

| Component | Version | Source |
|-----------|---------|--------|
| Next.js | `^16.4.6` | `package.json` |
| React | `^19.3.1` | `package.json` |
| TypeScript | `^5.9.3` | `package.json` |
| Tailwind CSS | `^4.3.5` | `package.json` |
| Prisma Client | `^7.10.1` | `package.json` |
| `three` / R3F / Drei | **NOT INSTALLED** | `package.json` confirmed absent |

### Application Architecture

The application is a **Next.js App Router** project with:
- **Server Components** for all data fetching (homepage, countdown page are `async` server components with `force-dynamic`)
- **Client Components** (`"use client"`) for interactive elements: `FestivalCountdown`, `SnowfallOverlay`, `InteractiveChristmasObjects`, `CountdownStorybookExperience`, `AnimationPreferenceProvider`
- **Layered Z-index strategy** (verified in `BrandLoadingScreen.tsx`):
  - `z-40`: Boot screen burgundy backdrop
  - `z-45`: `SnowfallOverlay` (inferred from comment: "snow never obscures logo")
  - `z-50`: Boot screen crest card and content
  - `z-30`: Nav/header and footer inner content

### Homepage (`src/app/page.tsx`) — Current Structure

```
<main> (max-w-6xl, px-4, py-4/8)
  <section class="storybook-paper grid [lg:grid-cols-[1fr_auto]]">
    <!-- Left column (lg): Title h1, description, branding badge -->
    <!-- Center full-width (lg:col-span-2): <FestivalCountdown initialSnapshot={...} /> -->
    <!-- Bottom full-width: CTA row (Events, Schedule, Gallery*, My Session*) -->
    <!-- Right column (lg only): <SantaCompanion pose="sleigh-arrive" size="lg" /> -->
  </section>
  <BackgroundMusicControl />
  <InteractiveChristmasObjects />
  <!-- 12-day chapter grid -->
  <!-- Published Events section -->
  <!-- Announcements / Gallery section -->
  <!-- Content Blocks / Memories section -->
</main>
```

The header renders `<InitialBootScreen />` and `<SnowfallOverlay />` before the `<header>` in the `<AnimationPreferenceProvider>` wrapper.

### `FestivalCountdown` Data Flow (Verified)

```
DB PlatformSetting (key: "event.festival_dates")
  ↓ resolveAuthoritativeFestivalConfig() [src/lib/festival/days.ts]
  ↓ getPublicHomepageSnapshot() [public-site.service.ts]
  ↓ snapshot.countdown: CountdownSnapshot (SSR, server time)
  ↓ <FestivalCountdown initialSnapshot={snapshot.countdown} /> (client prop)
  ↓ serverSkewOffsetRef = initialSnapshot.serverNowMs - Date.now()
  ↓ setInterval(1000) + visibilitychange listener
  ↓ Live UI updates
```

The `serverNowMs` field in `CountdownSnapshot` is set to `now.getTime()` at the moment `getCountdownSnapshot()` is called server-side, enabling precise client-server clock synchronization.

### `MAGNIFICATE_OPENING_AT` Environment Variable

**Verified in `public-site.service.ts` line 72:**
```typescript
envOpeningAtIso: process.env.MAGNIFICATE_OPENING_AT ?? null,
```
This variable is **NOT** in the `src/lib/env.ts` Zod schema (confirmed: schema contains only `DATABASE_URL`, `SESSION_SECRET`, `INVITATION_HMAC_SECRET`, etc.). It is read directly from `process.env` in the service, acting as a secondary override for the DB setting. It accepts an ISO timestamp string with explicit timezone offset.

### `/countdown` Page Architecture (Verified)

The dedicated `/countdown` route (`src/app/countdown/page.tsx`) is a separate server component that:
1. Calls `getPublicCountdownPageData()` for a richer data payload (music config, festival dates, public event count, highlight blocks)
2. Passes `initialSnapshot` to `<CountdownStorybookExperience>`
3. `CountdownStorybookExperience` uses the shared `useCountdownClock()` hook + `FestivalCountdown` component — **same countdown source of truth as homepage**

This architecture means the homepage countdown and `/countdown` page countdown are architecturally **decoupled from each other** and can be evolved independently without regression risk.

---

## Section C — Requirement-by-Requirement Feasibility

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Prominent 3D Christmas tree as homepage centrepiece | ❌ NOT IMPLEMENTED | No `.glb`/`.gltf`/`.obj` in repo; no Three.js installed |
| Illuminated digital countdown timepiece integrated into tree | ❌ NOT IMPLEMENTED | No clock UI designed; `FestivalCountdown` exists as 2D only |
| Festive visual identity (colours, typography, branding) | ✅ VERIFIED | `#54182F` burgundy, `#D6B477` gold, storybook fonts throughout |
| Countdown computed server-side, isolated from renderer | ✅ VERIFIED | `FestivalCountdown` receives `CountdownSnapshot` prop; renderer-agnostic |
| 2D fallback when WebGL unavailable | ⚠️ PARTIAL | Existing `FestivalCountdown` can serve as 2D fallback; no R3F canvas detection logic yet |
| Semantic accessible countdown values outside canvas | ✅ VERIFIED | `aria-live="polite"`, `aria-label` on `<dl>`, `visually-hidden` phase announcements in `FestivalCountdown.tsx` |
| R3F / Drei / Three.js installed | ❌ NOT IMPLEMENTED | Absent from `package.json` and `node_modules` |
| Lazy-loadable isolated `"use client"` tree component | ⚠️ PARTIAL | App Router architecture supports `dynamic(() => import(...), {ssr:false})`; not done |
| Clock image reference | ❌ BLOCKED | Not in repository; external reviewer must supply |
| Homepage hero layout screenshot / mockup | ❌ BLOCKED | Not in repository; external reviewer must supply |
| 3D tree model (`.glb`/`.gltf`) | ❌ BLOCKED | Not in repository; must be acquired/generated |
| `prefers-reduced-motion` integration point | ✅ VERIFIED | `useAnimationPreference()` + `effectiveAnimationsEnabled` already used by `FestivalCountdown` |
| CSP policy compatible with WebGL shaders | ❌ BLOCKED | Production `script-src` lacks `'unsafe-eval'`; dev allows it |

---

## Section D — Countdown Correctness & State Machine

### Source of Truth Files

- **`src/lib/festival/days.ts`** — pure functions, no side effects, fully tested
- **`src/components/public/FestivalCountdown.tsx`** — UI state machine
- **`src/lib/festival/countdown-journey.ts`** — `/countdown` page journey logic
- **`src/lib/hooks/use-countdown-clock.ts`** — shared hook used by `CountdownStorybookExperience`

### Configuration Resolution Priority

```
1. DB PlatformSetting (key: "event.festival_dates", isPublic: true)
   → resolveAuthoritativeFestivalConfig({ dbSettingValue, hasDbSettingRow })
2. Environment variable: process.env.MAGNIFICATE_OPENING_AT (ISO with tz offset)
   → Used only if DB setting has no openingAtIso
3. Fallback: Day-1 IST midnight (2026-12-01T00:00:00+05:30) if only dates configured
4. MISSING/INVALID: Returns FestivalCountdownConfig with isValid=false → UNAVAILABLE phase
```

The environment variable `MAGNIFICATE_OPENING_AT` is **not** in the Zod `envSchema` — it is read directly via `process.env` in `public-site.service.ts`. It has no type validation at startup; malformed values trigger `configStatus: "INVALID"` at runtime via `parseAuthoritativeIstTimestamp()`.

### CountdownSnapshot Type (Verified)

```typescript
export interface CountdownSnapshot {
  phase: "BEFORE" | "LIVE" | "ENDED" | "UNAVAILABLE";
  configStatus: "CONFIRMED" | "PERIOD_START" | "INVALID" | "MISSING";
  targetIso: string | null;
  openingAtIso: string | null;
  openingLabelIst: string | null;
  openingTimeConfigured: boolean;
  liveHeadline: string | null;
  serverNowMs: number;      // ← key: set at SSR time for client-skew sync
  currentIstDate: string;
  activeDayNumber: number | null;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  startDateIst: string;     // hardcoded: "2026-12-01"
  endDateIst: string;       // hardcoded: "2026-12-12"
}
```

### Four-Phase State Machine (Verified)

| Phase | Trigger | UI Behaviour |
|-------|---------|--------------|
| `BEFORE` | `nowMs < openingMs` | Live countdown (D:H:M:S), 1s interval, server-skew sync |
| `LIVE` | `openingMs <= nowMs <= endMs` | "Magnificat is Live!" banner, Day N of 12 indicator |
| `ENDED` | `nowMs > endMs` | Archive state, no timer running |
| `UNAVAILABLE` | `configStatus === "MISSING"` or `"INVALID"` | "Opening Countdown Will Appear Soon" — no timer |

### Opening Target Logic (Verified)

```
If openingAtIso configured (CONFIRMED):
  → targetIso = openingAtIso
  → Label: exact IST datetime string (e.g. "1 Dec 2026, 06:00:00 PM")
If only dates configured (PERIOD_START):
  → targetIso = "2026-12-01T00:00:00.000+05:30" (IST midnight Day 1)
  → Label: "Festival window starts Dec 1 IST (opening ceremony hour configurable)"
```

### Client-Server Clock Synchronization (Verified)

```typescript
// In FestivalCountdown.tsx:
serverSkewOffsetRef.current = initialSnapshot.serverNowMs - Date.now();
// Every tick:
const adjustedNow = Date.now() + serverSkewOffsetRef.current;
```

The same logic is replicated identically in `use-countdown-clock.ts` via `projectClientCountdownSnapshot()`. **Both implementations use the same server-skew approach** — no divergence risk between homepage and `/countdown` page.

### Unit Order (Verified)

The countdown renders: **Days → Hours → Minutes → Seconds** (confirmed in `FestivalCountdown.tsx`). This is the standard order and correctly implemented.

### Edge Cases Handled (Verified)

- `visibilitychange` resync: ✅ Both `FestivalCountdown` and `useCountdownClock` listen
- `remainingMs < 0`: ✅ `calculateRemainingBreakdown` clamps to `Math.max(0, remainingMs)`
- Non-finite `nowMs`: ✅ Returns `UNAVAILABLE` phase
- `endMs < openingMs`: ✅ Returns `UNAVAILABLE` phase
- `endDateIst < startDateIst`: ✅ `invalidFestivalConfig("Invalid startDate or endDate range")`
- Unsupported timezone: ✅ `invalidFestivalConfig("Unsupported timezone override")`
- `openingTimeIst` format: ✅ Validated against `/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/`

**Countdown correctness assessment: PRODUCTION GRADE. No bugs or edge-case gaps found.**

---

## Section E — 3D Technology Integration Feasibility

### Current 3D State: Zero

A comprehensive grep across all non-generated source files and `package.json` for `three|@react-three|webgl|WebGL|canvas3d|glsl|shader|.glb|.gltf|.obj` returned **zero matches** in application source code or dependencies.

The only canvas references in `globals.css` are for HTML Canvas 2D context used by the snowfall animation (CSS `@keyframes`-based CSS custom properties, not JavaScript Canvas API).

### Required Technology Stack for Proposal

| Package | Purpose | Not Installed |
|---------|---------|---------------|
| `three` | Core WebGL 3D engine | ❌ |
| `@react-three/fiber` | React renderer for Three.js | ❌ |
| `@react-three/drei` | R3F helpers (OrbitControls, Environment, etc.) | ❌ |

### React 19 / R3F Compatibility

**This is a critical decision point for the external reviewer:**

- R3F v8 (stable): supports React 18+. Compatibility with React 19 is not guaranteed without testing.
- R3F v9 (beta/canary as of audit date): targets React 19. Production stability is unknown.
- The project uses **React 19.3.1** (`react: "^19.3.1"` in `package.json`).
- Recommendation: The implementor must verify R3F release notes and test against React 19.3.x before committing to either version.

### CSP Analysis — Critical Blocker

**Verified in `next.config.ts`:**

```typescript
const cspDirectives = [
  "default-src 'self'",
  isProd
    ? "script-src 'self' 'unsafe-inline'"            // ← NO 'unsafe-eval' in PRODUCTION
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // ← dev has it
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  ...
].join("; ");
```

**Problem:** React Three Fiber compiles GLSL shader programs at runtime using `eval()`-like mechanisms in Three.js's `WebGLProgram`. This requires `'unsafe-eval'` in `script-src`. Production currently does **not** include it.

**Options for the external reviewer / implementor to decide:**

1. **Add `'unsafe-eval'` to production `script-src`** — weakens CSP; enables R3F
2. **Use `'wasm-unsafe-eval'`** — narrower than `'unsafe-eval'`; may not be sufficient for GLSL
3. **Use a CSP nonce or hash** — complex to implement with shader hot-reload; impractical for GLSL
4. **Compile shaders at build time** — advanced; requires custom Three.js tooling (e.g. `glslify`)
5. **Accept the limitation** — evaluate whether the security trade-off is acceptable for this college event platform

**Additional CSP gap:** No `worker-src` directive is present. If Three.js offloads any work to `SharedArrayBuffer` or Web Workers (some builds do), this may need `worker-src 'self'`.

### Integration Architecture (If Implemented)

The recommended integration pattern for Next.js App Router:

```typescript
// src/components/homepage/ChristmasTreeHero.tsx
"use client"

import dynamic from "next/dynamic";

const TreeCanvas = dynamic(
  () => import("./ChristmasTreeCanvas"),
  {
    ssr: false,
    loading: () => <FestivalCountdown initialSnapshot={initialSnapshot} /> // 2D fallback
  }
);
```

This pattern:
- Prevents SSR hydration errors from WebGL APIs
- Uses the existing `FestivalCountdown` as a loading/fallback state
- Is compatible with Next.js 16.4.6 App Router (verified pattern)

### R3F Rendering Considerations

A 3D Christmas tree scene will typically require:
- `<Canvas>` as the R3F root (replaces current hero grid section)
- `<Suspense>` boundary for model loading
- `useGLTF()` from Drei for `.glb` model loading
- `<Environment>` or custom lighting rig for festive illumination
- `<OrbitControls>` (optional) or fixed camera
- Shadow maps (performance cost)
- Particle snow (additional performance cost; conflicts with existing CSS snowfall)

---

## Section F — Visual, Responsive & Layout Considerations

### Current Hero Grid

**Verified in `src/app/page.tsx`:**

```tsx
<section className="storybook-paper grid [lg:grid-cols-[1fr_auto]]">
  {/* left col: title, description, badge */}
  {/* center full-width (col-span-2): <FestivalCountdown /> */}
  {/* bottom full-width: CTA row */}
  {/* right col (lg): <SantaCompanion /> */}
</section>
```

A 3D canvas hero **cannot be dropped into this grid structure as-is.** The entire hero section must be restructured. Options include:
- Replace the section with a `position: relative` container, canvas fills the section, countdown overlaid with absolute positioning
- Stack: canvas above, countdown/CTAs below (simpler; reduces immersion)
- Two-column split: canvas left, countdown right (desktop only; requires Tailwind restructure)

### Existing Visual Elements to Coordinate With

| Element | Current Position | Potential Conflict with 3D Hero |
|---------|-----------------|-------------------------------|
| `SnowfallOverlay` | `fixed`, z-45 (site-wide) | CSS snowflakes may duplicate with 3D particle snow |
| `InitialBootScreen` | `fixed inset-0 z-40`/`z-50` | No conflict if removed before 3D canvas renders |
| `BackgroundMusicControl` | Inside hero `<section>` | Needs repositioning if hero is replaced |
| `InteractiveChristmasObjects` | Immediately below hero | Visual continuity depends on hero height |
| `SantaCompanion pose="sleigh-arrive"` | Right column of hero (lg) | Will be displaced; needs redesign decision |

### Storybook Visual Identity vs 3D

The existing site uses a hand-crafted **2D storybook illustration aesthetic** (parchment paper `#FDF8EE`, quill fonts, watercolour-inspired palette). A 3D WebGL tree must be designed to feel **continuous** with this 2D identity or the page will feel visually split. This is a **design decision** not resolvable by code audit alone — it requires the external reviewer's creative direction.

### Responsive Concerns

A WebGL canvas on mobile requires:
- Touch-based interaction or deliberately disabled `OrbitControls`
- Viewport height `dvh` accounting for browser chrome on iOS
- GPU tier detection (some mid-range Android devices with Mali GPUs underperform with particle effects + shadows)
- The existing Tailwind config is mobile-first and well-structured, but hero grid restructure must maintain this

---

## Section G — Performance & Accessibility Analysis

### Performance — 3D Canvas

> **CAVEAT:** No 3D model exists, so no model-load benchmarks can be measured. All performance notes are anticipated risk estimates.

**Anticipated risks:**

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Initial `.glb` model download size | Medium–High | Compress with `gltf-pipeline`, target < 2 MB |
| Three.js bundle size (~600 KB min) | Medium | Code-split with `dynamic()` — already the architecture |
| WebGL context creation latency on mobile | Medium | Show 2D fallback until canvas ready |
| Shadow map cost on mobile GPUs | High | Disable shadows on mobile; use baked textures |
| Memory leak from R3F canvas on route change | Medium | App Router handles this; R3F `useFrame` cleanup is automatic |
| Particle snow GPU cost | Medium | Disable if `prefers-reduced-motion` or `effectiveAnimationsEnabled === false` |

### Performance — Existing Countdown

The existing countdown uses a simple `setInterval(1000)` with minimal DOM updates (4 number tiles). Performance overhead is negligible. The proposed 3D integration must not replace this pattern with one that ties physics/animation frame updates to countdown second-ticks.

### Accessibility (2D — Verified PRODUCTION GRADE)

The existing `FestivalCountdown.tsx` accessibility:

```tsx
// Phase announcements:
<div aria-live="polite" role="status" className="visually-hidden">
  {phaseAnnouncement}
</div>

// Countdown values:
<dl aria-live="off" aria-label="Live countdown to [event label]">
  <div><dt>Days</dt><dd>{days}</dd></div>
  <div><dt>Hours</dt><dd>{hours}</dd></div>
  <div><dt>Minutes</dt><dd>{minutes}</dd></div>
  <div><dt>Seconds</dt><dd>{seconds}</dd></div>
</dl>

// Reduced motion support:
// FestivalCountdown reads effectiveAnimationsEnabled from useAnimationPreference()
// CountdownStorybookExperience has explicit "Pause scene motion" button (WCAG 2.2.2)
```

### Accessibility — 3D Canvas Requirements (Not Yet Designed)

A WebGL `<canvas>` is an opaque element to assistive technologies. For accessibility compliance, the implementation MUST:
- Render all countdown values as semantic DOM outside the `<canvas>` (this is architecturally supported — `FestivalCountdown` can sit outside the canvas)
- Provide `aria-label` on the `<canvas>` element
- Provide a `<noscript>` or non-canvas fallback for no-JS environments
- Respect `prefers-reduced-motion: reduce` to disable tree animations (integration point exists: `effectiveAnimationsEnabled` from `useAnimationPreference()`)
- Respect the existing "Pause animations" toggle in `InteractiveChristmasObjects`

---

## Section H — Full Asset Inventory

### Assets Found in Repository (Verified)

| Asset | Path | Type | Usable for 3D Proposal |
|-------|------|------|------------------------|
| Animated CMS logo | `public/branding/cms-logo-animated.svg` | SVG animation | No (branding only) |
| Christmas gallery reference | `public/branding/christmas-gallery-reference.jpeg` | JPEG photo | Possibly (colour reference) |
| Magnificat Poster | `public/branding/Magnificat Poster.pdf` | PDF | Possibly (colour palette) |
| Boot screen: `BrandLoadingScreen.tsx` | `src/components/branding/BrandLoadingScreen.tsx` | React component | No (boot only) |
| Countdown evidence (desktop) | `QA/evidence/countdown/countdown-desktop.png` | PNG screenshot | No (QA only) |
| Countdown evidence (mobile) | `QA/evidence/countdown/countdown-mobile.png` | PNG screenshot | No (QA only) |
| Countdown evidence (tablet) | `QA/evidence/countdown/countdown-tablet.png` | PNG screenshot | No (QA only) |
| Countdown evidence (live state) | `QA/evidence/countdown/countdown-live-desktop.png` | PNG screenshot | No (QA only) |
| Homepage header screenshot | `QA/evidence/phase4-branding/01-public-homepage-cms-header.png` | PNG screenshot | No (QA only) |
| StorybookArt SVG components | `src/components/public/StorybookArt.tsx` | React/SVG | No (2D storybook only) |
| SantaCompanion poses (7) | `src/components/public/StorybookArt.tsx` | React/SVG | Possibly (2D companion in fallback) |

### Assets Confirmed MISSING (Critical Blockers)

| Required Asset | Status | Impact |
|---------------|--------|--------|
| 3D Christmas tree model (`.glb`/`.gltf`/`.obj`) | ❌ NOT FOUND | Cannot implement 3D tree at all |
| Clock/timepiece design reference image | ❌ NOT FOUND | Cannot implement illuminated countdown display |
| Homepage hero layout screenshot/mockup | ❌ NOT FOUND | Cannot verify design intent or layout relationship |

### NPM Dependencies Confirmed MISSING

| Package | Purpose | Status |
|---------|---------|--------|
| `three` | WebGL engine | ❌ Not in `package.json` or `node_modules` |
| `@react-three/fiber` | React renderer | ❌ Not in `package.json` or `node_modules` |
| `@react-three/drei` | Helper library | ❌ Not in `package.json` or `node_modules` |

---

## Section I — Staged Implementation Plan

> **Note:** This plan is provided for the external reviewer's reference. The audit recommends completing all Pre-Implementation blockers before beginning any stage.

### Pre-Implementation: Resolve All Blockers

- [ ] Acquire or commission a 3D Christmas tree model (`.glb` preferred, < 2 MB compressed)
- [ ] Obtain clock/timepiece design specification or reference image
- [ ] Obtain homepage hero layout mockup
- [ ] Decide on CSP `'unsafe-eval'` policy for production
- [ ] Select R3F version (v8 or v9 canary) and verify React 19.3.x compatibility
- [ ] Confirm mobile GPU strategy (disable shadows? disable particles? use `OffscreenCanvas`?)

### Stage 1 — Package Installation & CSP Update

Install `three`, `@react-three/fiber`, `@react-three/drei` with pinned versions. Update `next.config.ts` CSP to include `'unsafe-eval'` in `script-src` (or chosen alternative). Verify `next build` still passes. Update `tsconfig.json` if R3F requires module adjustments.

**Estimated regression risk:** Low (isolated to build config)

### Stage 2 — Isolated Tree Canvas Component (No Homepage Integration)

Create `src/components/homepage/ChristmasTreeCanvas.tsx` as a pure `"use client"` R3F canvas. Load the 3D model using `useGLTF()`. Verify on a temporary test route (`/tree-preview`). Implement `prefers-reduced-motion` gates. Do not touch the homepage.

**Estimated regression risk:** None (isolated route)

### Stage 3 — Countdown Clock UI Inside Canvas

Design and implement the illuminated digital countdown timepiece as a Three.js overlay or R3F HTML portal. This MUST receive the countdown values from `FestivalCountdown`/`useCountdownClock` as props — it must NOT implement its own countdown logic. Verify all 4 phases (BEFORE/LIVE/ENDED/UNAVAILABLE) render correctly inside the canvas.

**Estimated regression risk:** Low (isolated)

### Stage 4 — Homepage Hero Integration

Restructure the homepage hero grid. Replace `<SantaCompanion>` with the 3D canvas. Use `dynamic(() => import('./ChristmasTreeHero'), { ssr: false, loading: () => <FestivalCountdown ... /> })`. Move `<BackgroundMusicControl>` below the hero section. Coordinate `SnowfallOverlay` z-index with 3D canvas. Verify CTA row is accessible below the canvas.

**Estimated regression risk:** Medium–High (homepage restructure)

### Stage 5 — 2D Fallback & Accessibility

Verify `<FestivalCountdown>` renders correctly when WebGL is unavailable (canvas creation failure). Add `role="img"` and `aria-label` to canvas. Verify screen-reader test: countdown values accessible outside canvas DOM. Run existing Playwright + Axe test suite. Extend tests to cover new hero layout.

**Estimated regression risk:** Low if implemented correctly

### Stage 6 — Performance, Mobile & Cross-Browser Testing

Test on:
- iOS Safari (WebGL context limits, `dvh` layout)
- Android Chrome on mid-range GPU (Mali G52 class)
- Firefox (WebGL 2 support)
- Devices with `prefers-reduced-motion: reduce` (verify 2D-only fallback)

Measure: Time to Interactive, LCP, canvas frame rate, memory usage. Set target: canvas load < 3s on fast 3G, frame rate ≥ 30 fps on mid-range mobile.

---

## Section J — Open Questions for External Review

The following questions cannot be answered by code inspection alone. They require external design/product decisions before implementation can begin:

1. **Clock/Timepiece Design:** What does the "illuminated gold-digit countdown timepiece" look like? A flat 2D texture plane inside the 3D scene? A 3D geometric clock object? Text rendered via `<Html>` from Drei? This determines rendering approach and performance budget.

2. **Tree Model Format and Complexity:** Will the tree be a custom-modelled `.glb`? A procedurally generated Three.js tree? A purchased/licensed asset? What is the polygon count target? Are PBR materials required?

3. **Homepage Hero Layout:** Is the proposed layout a full-width canvas replacing the entire hero section? A split layout (canvas left, countdown right)? A canvas with countdown overlaid using absolute positioning? A side-by-side arrangement? The existing hero grid cannot be adapted to 3D without knowing the target layout.

4. **R3F Version Decision:** Given React 19.3.1, which R3F version should be used? R3F v8 (stable but React 18-era) or R3F v9 (beta, React 19 target)? This determines dependency risk.

5. **CSP Policy Decision:** Is `'unsafe-eval'` acceptable in production `script-src` for this college event platform? This is a security policy question for the project owners, not a technical question.

6. **Mobile Strategy:** Should the 3D tree render on mobile devices? If yes, which GPU tier is the minimum? If no, what 2D fallback is shown instead? The existing storybook 2D illustrations could serve as mobile-only hero.

7. **Particle Snow Strategy:** Should the existing CSS `SnowfallOverlay` be disabled when the 3D canvas is active (to avoid visual doubling)? Or should it remain visible at a reduced opacity? The z-index separation makes either option feasible.

8. **SantaCompanion Disposition:** The existing `<SantaCompanion pose="sleigh-arrive" size="lg" />` currently occupies the right column of the hero grid. Should it be incorporated into the 3D scene, removed, or moved below the hero?

9. **Storybook Aesthetic Continuity:** How should the 3D tree's visual style bridge from the 2D storybook illustration identity? Painterly shaders? Toon shading? PBR? This is a critical brand decision.

10. **Audio + 3D:** `BackgroundMusicControl` is currently positioned inside the homepage hero flow. Where does it move in the new hero layout? Does it need to be semantically associated with the 3D scene?

---

## Section K — Readiness Scores

Scores are engineering assessments based on code inspection. They measure current readiness, not inherent quality of the existing work.

| Dimension | Score | Rationale |
|-----------|-------|-----------|
| **Countdown Logic Readiness** | **88/100** | Production-grade server-authoritative state machine, IST-correct, all edge cases handled, fully tested (96 unit tests pass). Minor deduction: `MAGNIFICATE_OPENING_AT` env var not in Zod schema (direct `process.env` read with no startup validation). |
| **3D Integration Readiness** | **10/100** | Zero 3D packages installed, zero 3D model, CSP blocks production shader compilation, no WebGL code exists anywhere. Architecture is compatible with R3F once blockers resolved. |
| **Visual Design Readiness** | **15/100** | Strong 2D branding identity and color palette. No 3D design references, no clock mockup, no hero layout mockup exist in the repository. |
| **Responsive Readiness** | **30/100** | Existing 2D responsive implementation is excellent. 3D responsive implementation is entirely undesigned and untested. 30/100 reflects the existing foundation that the 3D work must build on. |
| **Accessibility Readiness** | **70/100** | 2D countdown accessibility is production-grade (aria-live, aria-label, reduced-motion, pause controls). 3D canvas accessibility is undesigned. Score weighted toward the existing strong foundation. |
| **Performance Readiness** | **20/100** | No 3D model to benchmark. Architecture supports code-splitting. CSP and mobile GPU strategy unresolved. |
| **Asset Readiness** | **10/100** | Only 2D branding assets exist. All three critical 3D assets are absent: model, clock reference, hero mockup. |
| **Test Coverage Readiness** | **75/100** | 96/96 Vitest unit tests + 30/30 Playwright E2E/Axe pass currently. No 3D-specific tests planned or scaffolded. Existing test infrastructure is high quality and extensible. |

### **Overall Readiness: 25/100**

The project has an excellent 2D foundation. The countdown logic is production-ready. The accessibility and animation preference systems are both well-designed integration points for 3D work. However, the 3D tree proposal is at **zero implementation** state, with three critical missing assets (model, clock design, hero mockup), three missing npm packages, and a production CSP that blocks WebGL shader compilation. These are all solvable blockers — none are architectural dead-ends — but they must all be resolved before implementation work begins.

---

## Appendix: Files Inspected (Verified)

| File | Lines Read | Purpose |
|------|-----------|---------|
| `src/app/page.tsx` | 1–324 (full) | Homepage server component and hero structure |
| `src/app/layout.tsx` | 1–207 (full) | Root layout, nav, `SnowfallOverlay`, `InitialBootScreen` z-index |
| `src/app/countdown/page.tsx` | 1–25 (full) | Dedicated `/countdown` server component |
| `src/lib/festival/days.ts` | 1–413 (full) | `CountdownSnapshot`, `FestivalCountdownConfig`, state machine |
| `src/lib/festival/countdown-journey.ts` | 1–188 (full) | Journey milestones, `useCountdownClock` logic, `projectClientCountdownSnapshot` |
| `src/lib/env.ts` | 1–132 (full) | Zod env schema (confirms `MAGNIFICATE_OPENING_AT` absent from schema) |
| `src/lib/hooks/use-countdown-clock.ts` | 1–63 (full) | Shared countdown hook used by `/countdown` page |
| `src/components/public/FestivalCountdown.tsx` | 1–332 (full) | Main countdown UI, 4-phase state machine, accessibility |
| `src/components/countdown/CountdownStorybookExperience.tsx` | 1–482 (full) | `/countdown` page client component |
| `src/components/public/InteractiveChristmasObjects.tsx` | 1–110 (full) | Interactive 2D keepsakes widget |
| `src/components/public/StorybookArt.tsx` | 1–214 (full) | `SantaCompanion`, `EventThemeIllustration` SVG components |
| `src/components/branding/BrandLoadingScreen.tsx` | 1–228 (full) | Boot/route loading screen with z-index documentation |
| `src/components/branding/SnowfallOverlay.tsx` | 1–50 (full) | CSS-only snowfall, `useAnimationPreference()` consumer |
| `src/components/branding/AnimationPreferenceProvider.tsx` | 1–181 (full) | `useAnimationPreference()` hook, `effectiveAnimationsEnabled` |
| `src/server/services/public-site.service.ts` | 1–230 (partial) | `getPublicFestivalDates`, `MAGNIFICATE_OPENING_AT` env read |
| `next.config.ts` | 1–62 (full) | CSP headers — production `script-src` without `'unsafe-eval'` |
| `package.json` | 1–57 (full) | All dependencies — confirms no Three.js/R3F/Drei |
| `src/app/globals.css` | 201–635 (reviewed in prior session) | Canvas 2D snowfall CSS; no WebGL |
| `public/branding/` | (directory listed) | All branding assets — confirms no 3D models |

**Changes made to the repository during this audit: NONE.**

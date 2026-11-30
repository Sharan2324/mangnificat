# MAGNIFICAT 2026 — STAGE 5B-2
# ACTIVATION READINESS & CONTROLLED ROLLOUT PLAN

**Mode:** Audit & Planning Only (No activation, no deployment, no code/DB/flag changes)  
**Current Feature Flag:** `site.tree_hero_mode` = unset / `"legacy"`  
**Approval Gate:** Readiness Plan Review (Authorization A)

---

## 1. Executive Summary

The Magnificat 2026 immersive Christmas Wish Tree (Milestones 7B–7E) is **technically verified and visually approved** in the local workspace, but **cannot be activated in production until Stage 0 host, build-sync, backup, and read-only DB checks are completed**.

Key architectural findings:
- **Zero-restart, zero-cache flag propagation (VERIFIED):** `src/app/page.tsx` uses `export const dynamic = "force-dynamic"`, and `getPublicTreeHeroMode()` queries PostgreSQL `PlatformSetting` (`key = "site.tree_hero_mode"`, `isPublic = true`) on every homepage request. Changing the flag takes effect immediately on new requests across all app instances without restarting Next.js or clearing a cache.
- **Fail-safe default (VERIFIED):** Missing, invalid, non-public, or DB-error reads fall back to `"legacy"` (`DEFAULT_TREE_HERO_MODE`), hiding the Wish Tree and skipping `getPublicTreeWishes()` and Three.js chunks.
- **Safest activation path:** `legacy` → `2d` (Stage 1–2: validates DB wish query, slot mapping, dialog, accessibility, and room stage with zero WebGL/GPU risk) → `3d` (Stage 3: controlled real-device GPU/WebGL validation) → `legacy` (Stage 4: instant rollback).
- **Critical operational gap (UNKNOWN):** The repository contains no Oracle Free Tier VM, PM2/systemd, reverse-proxy, or backup scripts, and the sandbox cannot reach the host/production DB. Stage 0 must verify that the latest uncommitted Stage 5B-2 code is actually built and running on the target host and that a fresh DB backup exists.

---

## 2. Current Baseline

- **Git Branch & HEAD (VERIFIED):** `master` @ `fa2fe2fbf6d88cfdd63b3831e5ad4e2437b269f8`
- **Git Dirty State (VERIFIED):** `159` status lines (`git status --short | Measure-Object -Line`); all Stage 5A/5B-2 work is preserved uncommitted locally, with zero commits/staging.
- **Last Approved Milestone (VERIFIED):** Stage 5B-2 Milestone 7E (`STAGE_5B_2_MILESTONE_7E_FINAL_AUDIT.md`: **APPROVED — READY FOR ACTIVATION PLANNING**).
- **Feature Flag Key (VERIFIED):** `site.tree_hero_mode` (`SITE_TREE_HERO_MODE_SETTING_KEY` in `src/lib/validation/tree-wish-schemas.ts:159`).
- **Flag Baseline (REPORTED / UNKNOWN on live host):** Observed as `[]` (unset / `"legacy"`) on local host DB before sandboxed checks; live Oracle/host DB unreachable from sandbox (`ETIMEDOUT 127.0.0.1:5432`).

---

## 3. Deployment Architecture

- **Framework & Build (VERIFIED):** Next.js `16.4.6` (`package.json`), built with `npm run build` (`next build --webpack`) and served with `npm run start` (`next start`).
- **Homepage Rendering Mode (VERIFIED):** `src/app/page.tsx:23` sets `export const dynamic = "force-dynamic"`.
- **Database Client (VERIFIED):** Prisma `7.10.1` with `@prisma/adapter-pg` + `pg` (`package.json`), schema in `prisma/schema.prisma`.
- **Oracle Free Tier Host Details (UNKNOWN):** VM shape (CPU/RAM), OS, process manager (e.g., PM2 or systemd), reverse proxy (e.g., Nginx/Caddy), instance count, PostgreSQL host/port, and whether the remote host is running the latest Stage 5B-2 build are **not** stored in the repository and must be confirmed by the operator in Stage 0.

---

## 4. Feature-Flag Architecture

- **Storage (VERIFIED):** `PlatformSetting` table in PostgreSQL (`key = "site.tree_hero_mode"`, `isPublic = true`, `value` JSON).
- **Valid Values (VERIFIED):** `"3d" | "2d" | "legacy"` (`TREE_HERO_MODES`, `tree-wish-schemas.ts:161`), accepted either as a JSON string (`"2d"`) or object (`{ "mode": "2d" }`) via `parseTreeHeroMode()` (case-insensitive, trimmed).
- **Missing / Invalid / Non-public / DB-Error Behavior (VERIFIED):**
  - `getPublicTreeHeroMode()` (`public-site.service.ts:675-686`) queries `isPublic: true` and returns `DEFAULT_TREE_HERO_MODE` (`"legacy"`) on missing row, invalid value, or caught Prisma error.
- **Caching & TTL (VERIFIED):** **None.** Read from PostgreSQL on every `GET /` request (`force-dynamic`).
- **Restart / Cache Invalidation (VERIFIED):** **Not required.** Changes apply immediately to all subsequent HTTP requests across all instances reading the same DB.
- **Existing vs. New Sessions (VERIFIED):**
  - Already-open browser tabs keep their rendered DOM until reload/navigation.
  - New requests/reloads immediately receive the updated `treeHeroMode` from SSR.
- **Client Hydration Safety (VERIFIED):**
  - `resolveEffectiveTreeView()` (`homepage-tree-controller.ts:76-79`) renders `"2d"` while `!hydrated` when `serverMode === "3d"`, then upgrades to `"3d"` post-hydration if WebGL is available and `localStorage["magnificat:tree-view-mode"]` is not `"2d"` or `"list"`.
- **State Transitions (VERIFIED):**
  - **`legacy → 2d`:** `getPublicHomepageSnapshot()` begins calling `getPublicTreeWishes()` (1 read query for up to 150 `PUBLISHED` wishes); `HomepageWishTreeSection` renders `TreeFallback2D` inside the living-room stage; **no Three.js/R3F chunks are downloaded**.
  - **`2d → 3d`:** Same server query; client dynamically imports `HomepageTree3DCanvas` (`next/dynamic`, `ssr: false`) if `detectWebGLSupport()` passes, falling back to `TreeFallback2D` on WebGL failure/context loss. Returning visitors who previously selected `"2d"` or `"list"` retain that preference in `localStorage`; new visitors see `"3d"`.
  - **`3d → legacy` (or `2d → legacy`):** Next request to `/` stops calling `getPublicTreeWishes()`, `HomepageWishTreeSection` returns `null` (ignoring `localStorage`), and zero Three.js chunks are loaded.

---

## 5. Host & Database Readiness

- **Health Endpoint (VERIFIED):** `GET /api/health` (`src/app/api/health/route.ts`) checks `checkDatabaseHealth()` and returns HTTP `200` (`status: "ok"`) or `503` (`status: "degraded"`).
- **Host / DB Connectivity & Backups (UNKNOWN):** Cannot be verified from sandbox (`ETIMEDOUT 127.0.0.1:5432`). Operator must verify:
  1. Target host is running the exact Stage 5B-2 Milestone 7E build (`npm run build` from latest workspace).
  2. PostgreSQL is reachable from the app process (`/api/health` returns `200`).
  3. A fresh `pg_dump` backup exists and restore procedure is tested/known before touching `PlatformSetting`.

**Safe Read-Only Flag Verification (for authorized operator on host):**
- **SQL (read-only):**
  ```sql
  SELECT key, value, "isPublic", "updatedAt"
  FROM "PlatformSetting"
  WHERE key = 'site.tree_hero_mode';
  ```
  Expected baseline: `0` rows (unset) or `"legacy"` / `{"mode":"legacy"}`.
- **Or Admin API (read-only, authenticated Admin session):**
  `GET /api/admin/settings` and inspect entry `key === "site.tree_hero_mode"`.

---

## 6. Mode-by-Mode Release Analysis

### Mode A — `legacy` (Rollback Target)
- **Behavior (VERIFIED):** `HomepageWishTreeSection` returns `null`; `getPublicTreeWishes()` is not called; Three.js/R3F chunks are excluded from `/` (verified by Playwright `homepage-tree-5b.spec.ts`).
- **Role:** Instant, zero-restart rollback baseline.

### Mode B — `2d` (Recommended First Activation)
- **Behavior (VERIFIED):** Renders `TreeFallback2D` inside the Christmas living-room backdrop (`bg-transparent`), projects up to 150 `PUBLISHED` wishes onto exact `TREE_SLOTS`, supports `Arrow`/`Home`/`End` keyboard navigation, `TreeWishDetailDialog`, and Semantic List view.
- **Why Safest First Candidate (VERIFIED):** Exercises the full TreeWish DB query, privacy DTOs, slot mapping, dialog, and mobile/desktop room stage with **zero WebGL, zero GPU, and zero Three.js bundle download**.

### Mode C — `3d` (Controlled Second Activation)
- **Behavior (VERIFIED in code & headless Chromium):** Lazy-loads `HomepageTree3DCanvas` (`ssr: false`), checks `detectWebGLSupport()`, handles `Tree3DErrorBoundary` and `webglcontextlost` fallback to `TreeFallback2D`, pauses animation when offscreen (`IntersectionObserver`), hidden (`document.hidden`), or `prefers-reduced-motion: reduce` (`frameloop="demand"`), and renders in `15` draw calls.
- **Limitation (VERIFIED):** Headless Playwright used SwiftShader software WebGL; **real physical desktop & mobile GPU behavior is unverified** until Stage 3 testing on real devices.

---

## 7. Oracle Free Tier Risk Assessment

| Category | Risk | Severity | Reality / Evidence |
|---|---|---|---|
| **Server-side** | SSR CPU/RAM spike on `/` | **Low (INFERRED)** | 3D rendering is **100% client-side** (`ssr: false`). Server work added by `2d`/`3d` is only 1 indexed read (`getPublicTreeWishes()`, max 150 rows). |
| **Database** | Query load on `TreeWish` / `PlatformSetting` | **Low (INFERRED)** | 2 small read queries per `/` load (`PlatformSetting` by unique `key`, `TreeWish` `PUBLISHED` <= 150 rows). |
| **Network** | Static asset & 3D JS chunk download | **Medium (INFERRED)** | `three` + `@react-three/fiber` + `@react-three/drei` + room WebP images increase mobile bandwidth on first visit; `"2d"` avoids the 3D chunk. |
| **Client / GPU** | Slow/failing WebGL on low-end mobile GPUs, battery drain | **Medium (INFERRED)** | Mitigated by `dpr` capping, `15` draw calls, `shadows={false}`, `IntersectionObserver`/`document.hidden` pause, and automatic 2D fallback. |
| **Deployment** | Host running stale build without 7E code | **High if unchecked (UNKNOWN)** | Must verify deployed build hash/files in Stage 0 before setting `"2d"` or `"3d"`. |

---

## 8. Minor P2 Issue Recommendation (`HomepageWishTreeSection.tsx:44`)

- **Observation (VERIFIED):** `HomepageWishTreeSection.tsx:44` `next/dynamic` loading placeholder uses `h-[440px] w-full ... sm:h-[560px] lg:h-[620px]`, while `HomepageTree3DCanvas.tsx` uses `h-[350px] w-full sm:h-[560px] lg:h-[620px]`.
- **Impact (INFERRED):** Brief `90px` vertical shift on mobile (`< 640px`) during the short 3D chunk download; no overlap, no clipped content, no desktop impact.
- **Recommendation:** **NON-BLOCKING** (safe to leave as-is for Stage 1–2; optionally align to `h-[350px]` during activation prep if a build is already being prepared).

---

## 9. Stage 0 — Activation Readiness Gate Checklist

- [ ] **Build Sync:** Confirm target host runs the exact approved Stage 5B-2 Milestone 7E build (`npm run build` succeeded with `0` errors).
- [ ] **Host Health:** `GET /api/health` returns HTTP `200` (`status: "ok"`, `database.connected: true`).
- [ ] **Read-Only Flag Check:** Verify `site.tree_hero_mode` is unset or `"legacy"` via read-only SQL or `GET /api/admin/settings`.
- [ ] **Fresh DB Backup:** Take and verify a fresh `pg_dump` backup; confirm restore command/location.
- [ ] **Process & Logs Access:** Confirm operator has SSH/console access to app logs, DB logs, and reverse-proxy logs.
- [ ] **Baseline Metrics:** Record current HTTP 5xx rate, RAM/CPU usage, and homepage latency before changing anything.
- [ ] **Authorization A & B:** Obtain explicit written owner approval for Readiness Plan (Auth A) and 2D Activation (Auth B).

---

## 10. Stage 1 — Activate `2d` (Controlled Plan — Do Not Execute Yet)

- **Preconditions:** Stage 0 checklist 100% complete; Authorization B granted.
- **Authorized Operator:** Designated Admin / Release Operator.
- **Exact Action:** Update `site.tree_hero_mode` to `{"mode":"2d"}` (`isPublic: true`, `category: "site"`) via Admin Settings UI or `PUT /api/admin/settings` (authenticated `ADMIN` with `SETTINGS_MANAGE` permission; automatically writes `AuditLog`).
- **Restart / Cache Required:** None (`force-dynamic` reads DB per request).
- **Expected Behavior:** `/` renders `Christmas Wish Tree` (`TreeFallback2D`) in the cozy living room; zero Three.js chunks loaded.
- **Success Criteria:** All Stage 2 smoke checks pass; zero HTTP 5xx; zero console/hydration errors.
- **Failure Criteria:** Any 5xx spike, DB error, layout breakage, or broken wish dialog → **execute Stage 4 rollback to `"legacy"` immediately**.

---

## 11. Stage 2 — `2d` Validation Plan

**Recommended Observation Window:** **30–60 minutes** of active operator smoke testing + passive log monitoring (long enough to cover cold/warm requests, desktop + real mobile browsers, and member/guest sessions without rushing directly into 3D).

**Real-Host Smoke-Test Checklist:**
- [ ] Homepage `/` loads HTTP `200`; header & festival countdown unaffected.
- [ ] Wish Tree section appears inside living-room backdrop; published wishes appear in exact `slotIndex` positions; empty slots show subtle reserved dots.
- [ ] Clicking an ornament opens `TreeWishDetailDialog`; Close button and `Escape` close it and restore focus.
- [ ] `Arrow` / `Home` / `End` keyboard navigation and `Semantic List` view work cleanly.
- [ ] Real mobile (`360px` & `412px`) shows zero horizontal overflow and readable HUD.
- [ ] Network tab confirms **no Three.js / WebGL chunks** downloaded.
- [ ] Browser console and server logs show zero errors; auth, eligibility, submission (`/tree-wishes`), moderation, and `/countdown` remain unaffected.

---

## 12. Stage 3 — Controlled `3d` Activation Plan (Only After Stage 2 Passes)

- **Preconditions:** Stage 2 passed with zero issues; Authorization C explicitly granted.
- **Exact Action:** Update `site.tree_hero_mode` to `{"mode":"3d"}` via `PUT /api/admin/settings`.
- **Restart / Cache Required:** None.
- **Real-Device & Browser Validation:**
  - Desktop Chrome/Edge/Firefox/Safari: 3D tree brightness, foliage depth, fairy lights, `Slot #1` & `Slot #2` visibility, orbit/zoom, ornament click → dialog.
  - Real iOS Safari & Android Chrome (`360px` / `412px`): smooth FPS, no thermal/memory crash, clean `654px` framing, `2D Tree` / `Semantic List` switcher works.
  - WebGL-disabled / context-loss test: cleanly falls back to `TreeFallback2D` with notice banner.
  - Reduced motion (`prefers-reduced-motion: reduce`): static tree (`frameloop="demand"`).
  - Verify `data-draw-calls` (`<= 20` preferred, `<= 45` max).
- **Recommended Observation Window:** **2–4 hours** across real desktop and mobile devices before considering full release (Authorization D).
- **Immediate Rollback Conditions:** WebGL crash/blank canvas without 2D fallback, severe mobile lag/freeze, failed 3D chunk 404/500, JS runtime errors, or HTTP 5xx increase.

---

## 13. Stage 4 — Rollback Plan (`3d → legacy` or `2d → legacy`)

- **Exact Action:** Set `site.tree_hero_mode` to `{"mode":"legacy"}` via `PUT /api/admin/settings` (or fallback SQL `UPDATE "PlatformSetting" SET value = '{"mode":"legacy"}'::jsonb, "updatedAt" = NOW() WHERE key = 'site.tree_hero_mode';`).
- **Restart / Cache Required:** **None.**
- **Rollback Time:** Immediate on all new page requests (sub-second after DB write; already-open tabs revert on refresh).
- **Post-Rollback Verification:**
  1. Reload `/` in an incognito window → confirm Wish Tree section is absent (`[data-testid="homepage-wish-tree-section"]` not rendered).
  2. Confirm zero Three.js chunks requested and `/api/health` returns `200`.
  3. Confirm `/countdown` and all core festival sections load normally.

---

## 14. Monitoring & Incident Response

| Signal | Availability in Repo | How to Monitor |
|---|---|---|
| **DB & App Health (`/api/health`)** | **VERIFIED (Exists)** | Poll `GET /api/health` (`200` vs `503`). |
| **Server Errors / Structured Logs** | **VERIFIED (`withApiHandler` logs)** | Tail Next.js stdout/stderr via host process manager (PM2/systemd). |
| **Admin Audit Trail (`AuditLog`)** | **VERIFIED (`setting.upserted`)** | Query `AuditLog` or Admin Audit Logs UI for `site.tree_hero_mode` changes. |
| **Host CPU / RAM / 5xx / Latency** | **UNKNOWN (Host-level)** | Reverse-proxy access/error logs + VM `htop`/`free -m`. |
| **Client JS / WebGL / Chunk Errors** | **NOT INSTRUMENTED** | No client telemetry service (e.g., Sentry) in repo; monitor via browser DevTools during Stage 2–3 and user reports. |

**Incident Response:** On any Sev-1/Sev-2 issue (blank hero, 5xx spike, DB pool exhaustion, widespread mobile crash), **execute Stage 4 rollback to `"legacy"` first**, then inspect server logs and browser console before any retry.

---

## 15. Authorization Checkpoints

- **Authorization A:** Approve this Readiness & Rollout Plan (no live changes).
- **Authorization B:** Authorize **Stage 1 (`legacy → 2d`)** only.
- **Authorization C:** Authorize **Stage 3 (`2d → 3d`)** only after Stage 2 sign-off.
- **Authorization D:** Authorize **Full Release** after Stage 3 real-device observation.

---

## 16. Risks & Mitigations Summary

- **Unverified host build sync** → Mitigated by Stage 0 build/version check.
- **No client error telemetry in repo** → Mitigated by `2d`-first activation, `Tree3DErrorBoundary` auto-fallback, and active Stage 2–3 real-device testing.
- **Oracle Free Tier resource limits** → Mitigated by client-side 3D rendering, small `getPublicTreeWishes()` query (`<= 150` rows), and instant `"legacy"` rollback.

---

## 17. Final Recommendation

**READY FOR AUTHORIZATION A — READINESS PLAN APPROVAL**

Do **not** modify `site.tree_hero_mode`, deploy, or activate `2d`/`3d` until Stage 0 checks pass and explicit Authorization A & B are granted.

# PROJECT STATUS — Magnificate (Christmas 2026 College Event Platform)

**Last Updated:** 2026-11-28  
**Current Phase:** Phase 4 + Public Homepage Countdown Complete — Pending Approval for Phase 5 ([`COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md`](./COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md) & [`FINAL_ACCESS_MODEL_REVIEW.md`](./FINAL_ACCESS_MODEL_REVIEW.md))  
**Repository Root:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`

---

## 1. Completed Work

- **Phase 0 — Existing Repository Audit ([`PHASE_0_AUDIT.md`](./PHASE_0_AUDIT.md)):**
  - Inspected greenfield workspace, verified local runtimes, and documented full-platform architecture & project decisions.
- **Phase 1 — Shared Application Foundation ([`PHASE_1_AUDIT.md`](./PHASE_1_AUDIT.md)):**
  - Initialized Next.js `16.4.6` (App Router, TypeScript `5.9.3`, Tailwind CSS `4.3.5`, Zod `4.6.7`, PostgreSQL + Prisma `7.10.1` via `@prisma/adapter-pg`).
  - Implemented DB-backed HTTP-only cookie sessions, `scrypt` password hashing, HMAC-SHA256 invitation/session/reset tokens, same-origin CSRF checks, DB-backed rate limiting, `LocalMediaStorageProvider`, secret-redacting logging, and initial domain services.
- **Phase 2 — Complete Admin Portal ([`PHASE_2_AUDIT.md`](./PHASE_2_AUDIT.md) & Pre-Phase 3 Review [`PRE_PHASE_3_REVIEW.md`](./PRE_PHASE_3_REVIEW.md)):**
  - Expanded schema (`20261125195440_phase2_admin_models`) and applied Pre-Phase 3 Secret Santa club ownership (`20261126020500_secret_santa_club_ownership`).
  - Implemented shared backend services (`admin-dashboard`, `schedule`, `club`, `participation`, `secret-santa`, `treasure-hunt`, `community`, `settings`, `audit-query`) plus extended `user`, `event`, `letter`, and `media` services.
  - Built protected Admin Portal layout (`src/app/admin/layout.tsx`) with responsive sidebar + `<dialog>` drawer and all **17 Admin UI modules** + `/api/admin/*` endpoints.
- **Phase 3 — Complete Club Member Portal ([`PHASE_3_AUDIT.md`](./PHASE_3_AUDIT.md)):**
  - Applied schema migration `20261126080500_phase3_club_member_portal`: added `TaskStatus` enum, `Club.isOrganizingClub` boolean + PostgreSQL partial unique index `"Club_isOrganizingClub_true_key"`, and `MemberResponsibility` task tracking fields (`status`, `memberNotes`, `completedAt`, `updatedAt`).
  - Updated `prisma/seed.ts` to idempotently designate `"magnificate-organizing-club"` (`isOrganizingClub: true`) and extended `ClubMembersManager.tsx` + `club.service.ts` for atomic admin organizing-club management while preserving multi-club compatibility for Secret Santa.
  - Enforced strict organizing-club membership gating (`getOrganizingClubMembership`, `requireOrganizingClubMember`, `canOperateClubAssignedEvent`) across `/member/*` SSR pages and all `/api/club/*` handlers, explicitly blocking unauthenticated users, `STUDENT`s, non-member `ADMIN`s, unclubbed `CLUB_MEMBER`s, inactive memberships, secondary non-organizing club members, and Secret Santa pairing exposure.
  - Delivered all **8 Club Member Portal modules** (`/member`, `/member/tasks`, `/member/events`, `/member/check-in`, `/member/participation`, `/member/submissions`, `/member/announcements`, `/member/activity`) backed by `src/server/services/club-portal.service.ts`, `src/lib/validation/club-schemas.ts`, `src/lib/format/date.ts` (`Asia/Kolkata` hydration-safe formatting), and **16 scoped `/api/club/*` routes**.
  - **Phase 3 Independent QA & Alignment ([`PHASE_3_QA_REVIEW.md`](./PHASE_3_QA_REVIEW.md)):** Removed remaining multi-club assumptions across Secret Santa, club management, invitations, and `CLUB_ONLY` events without destructive schema drops; applied migration `20261126093000_phase3_single_organizing_club_and_integrity`; resolved `MAG-P2-DEF-001` (`FOR UPDATE` + `409 Conflict` rematch block); hardened row locks, private-media checks, `@prisma/dev` E2E pool isolation (`DB_POOL_MAX`), and UI error/focus handling; and triaged all 17 Phase 1–2 QA defects.
  - **Phase 3 Final Blocker Remediation ([`PHASE_3_FINAL_REMEDIATION_AUDIT.md`](./PHASE_3_FINAL_REMEDIATION_AUDIT.md)):** Resolved all `9` Phase 4 blockers (`MAG-P1-DEF-001`, `MAG-P1-DEF-005`, `MAG-P1-DEF-008`, `MAG-P2-DEF-002`, `MAG-P2-DEF-003`, `MAG-P2-DEF-004`, `MAG-P2-DEF-005`, `MAG-P2-DEF-006`, `MAG-P2-DEF-009`) plus `MAG-P2-DEF-008` Admin CRUD UI controls, added `useHydrated()` SSR form guards, added `DELETE /api/admin/letters/[id]`, and applied migration `20261126103000_phase3_blocker_check_constraints`.
- **Resend Transactional Email Integration & Final Review ([`RESEND_INTEGRATION_REVIEW.md`](./RESEND_INTEGRATION_REVIEW.md)):**
  - Installed `resend` (`^6.40.1`), added optional `RESEND_API_KEY`, `EMAIL_FROM`, and `EMAIL_DAILY_QUOTA` (default `80`) validation in `src/lib/env.ts` and `.env.example`, and applied non-destructive migration `20261126211500_resend_email_integration` (`EmailType`, `EmailDeliveryStatus`, `Invitation` delivery tracking fields, and `EmailDeliveryLog`).
  - Implemented XSS-escaped HTML + plain-text email templates (`src/lib/email/templates.ts`) and `src/server/services/email.service.ts` with a shared UTC-day quota counter (`80/day` default across invitations, event updates, and single-recipient test emails), failure preservation and `FOR UPDATE` token-rotating retry/resend, manual organizing-club event updates (`idempotencyKey` double-submit protection, bounded concurrency, no CC/BCC, quota-exhaustion deferral & partial-failure batch retry skipping `ACCEPTED_BY_PROVIDER` recipients), and `POST /api/admin/email-test` for safe single-recipient verification.
  - Added `/api/admin/invitations/[id]/resend`, `/api/admin/events/[id]/email-update` (`GET` preview + quota + `POST` send/retry), `/api/admin/email-history`, and `/api/admin/email-test`, updated `AdminInvitePanel.tsx`, `StudentsManager.tsx`, `EventsManager.tsx`, and added `EventEmailUpdatePanel.tsx` plus mocked-Resend integration tests (`tests/integration/resend-email.test.ts`).
- **Admin-Only Gallery & Media Upload Remediation ([`GALLERY_PERMISSION_REMEDIATION_AUDIT.md`](./GALLERY_PERMISSION_REMEDIATION_AUDIT.md)):**
  - Removed `MEDIA_UPLOAD` and `GALLERY_SUBMIT` from `CLUB_MEMBER` and `STUDENT` in `src/lib/permissions/catalog.ts`, updated `syncSystemRolesAndPermissions` (`src/server/services/rbac-bootstrap.ts`) to prune stale `RolePermission` rows, and added migration `20261126234500_admin_only_gallery_media_permissions`.
  - Enforced `ADMIN` role checks in `uploadMediaAsset` (`POST /api/media`) and `submitGalleryByClubMember` (`POST /api/club/submissions/gallery`), removed gallery/photo upload controls from `MemberSubmissionsClient.tsx` while preserving text-based memory submissions and historical tables.
- **Phase 4 — Public Website, Christmas Gallery & CMS Branding ([`PHASE_4_AUDIT.md`](./PHASE_4_AUDIT.md)):**
  - **Festival Engine & APIs:** Created `Asia/Kolkata` 12-day festival calendar & countdown engine (`src/lib/festival/days.ts`), 12-chapter visual theme registry + 7 Santa animations & 7 Christmas keepsakes (`src/lib/festival/themes.ts`), read-only `src/server/services/public-site.service.ts` (enforcing `canAccessEvent`, `isPublic` media filtering, `PUBLISHED` + `PUBLIC` announcements, and midnight IST daily content gating), and `/api/public/*` endpoints (`overview`, `gallery`, `schedule`, `announcements`).
  - **Official CMS Branding, Header & Branded Loader:** Inspected and preserved official assets in `public/branding/` (`cms-logo-animated.svg`, `christmas-gallery-reference.jpeg`, `Magnificat Poster.pdf`); built [`CmsLogoMark.tsx`](./src/components/branding/CmsLogoMark.tsx) integrated into [`layout.tsx`](./src/app/layout.tsx) (Deep Wine Burgundy `#54182F`, Champagne Gold `#D6B477`, Soft Gold `#E8CEA0`, `#FDF8EE` parchment crest backing across Public, Auth, Admin, and Club Member sections with contextual landing links) and [`BrandLoadingScreen.tsx`](./src/components/branding/BrandLoadingScreen.tsx) wired via `loading.tsx` in `/gallery`, `/schedule`, and `/announcements`.
  - **Christmas Tree Gallery & Lightbox:** Implemented [`gallery-tree.ts`](./src/lib/festival/gallery-tree.ts) and [`ChristmasGalleryTree.tsx`](./src/components/public/ChristmasGalleryTree.tsx) in [`src/app/gallery/page.tsx`](./src/app/gallery/page.tsx) (burgundy vignette, gold star topper, dynamic `0`/`1`/`4`/`15+` rotated Polaroid tree frames, gold Christmas greeting, graceful broken-image fallback, and native accessible `<dialog>` lightbox with keyboard/swipe/outside-click navigation and straightened aspect-ratio display).
  - **Phase 4 Final Review Remediation ([`PHASE_4_AUDIT.md`](./PHASE_4_AUDIT.md)):** Removed the `/student` UI route (`src/app/student/page.tsx`), `STUDENT` header navigation item (`layout.tsx`), and `/student` post-login/logo redirects (`LoginForm.tsx`, `CmsLogoMark.tsx`) while preserving backend `STUDENT` identity checks on Unsent Letters (`POST /api/letters`), Event Registration (`POST /api/events/[id]/register`), and Memories submission (explicitly flagged in `PHASE_4_AUDIT.md` pending owner approval); converted all `8` `<img>` tags to `<Image unoptimized ... />` (`0` ESLint warnings); isolated ephemeral E2E uploads into `os.tmpdir()` (`scripts/run-e2e.ts`) and saved 7 verified screenshots in `QA/evidence/phase4-branding/`.
- **Pre-Phase 5 Final Access Model Review ([`FINAL_ACCESS_MODEL_REVIEW.md`](./FINAL_ACCESS_MODEL_REVIEW.md)) — Pending Approval:**
  - Audited all remaining `STUDENT` identity dependencies across Unsent Letters, Event Registration, Memories Submission, `SELECTED_PARTICIPANTS` event access, `RoleKey.STUDENT` / RBAC / login & invite flows, and `/admin/students` (plus downstream impacts on `ParticipationRecord`, `EventRegistrationParticipant`, `AnnouncementAudience.STUDENTS`, `TreasureHuntParticipant`, and `TrustProxy`/rate-limit keys).
  - Documented required schema/migration paths (non-destructive nullable `authorId`/`userId` with `SetNull`, guest registrant snapshots, optional `EventAudienceInvite`), multi-layer abuse/spam/quota/moderation safeguards, and impacted test suites without modifying any code, schema, migrations, permissions, or auth.
- **Site-Wide Subtle Christmas Snowfall UI Enhancement ([`SNOW_EFFECT_IMPLEMENTATION_AUDIT.md`](./SNOW_EFFECT_IMPLEMENTATION_AUDIT.md)):**
  - Implemented lightweight, CSS-composited falling snow ([`SnowfallOverlay.tsx`](./src/components/branding/SnowfallOverlay.tsx), [`snowfall.ts`](./src/lib/festival/snowfall.ts)) mounted once in root [`layout.tsx`](./src/app/layout.tsx) across all Public, Admin, Club Member, and Auth routes (`24` desktop / `12` mobile particles, `pointer-events: none`, `aria-hidden="true"`, stacking context `z-20` below `z-30` interactive controls/header/footer/Polaroids and `z-50`/top-layer overlays, `prefers-reduced-motion` + `forced-colors` support).
  - Added SSR-safe shared global preference provider [`AnimationPreferenceProvider.tsx`](./src/components/branding/AnimationPreferenceProvider.tsx) (`useAnimationPreference`) prepared for future footer Play/Pause animation controls without rendering any inactive UI toggle now; added dev-only E2E watch ignores in [`next.config.ts`](./next.config.ts) and verified `4` screenshots under `QA/evidence/snow-effect/`.
- **Christmas Storybook Boot-Up / Initial Loading Screen ([`BOOT_UP_SCREEN_IMPLEMENTATION_AUDIT.md`](./BOOT_UP_SCREEN_IMPLEMENTATION_AUDIT.md)):**
  - Implemented public-route initial boot-up overlay ([`InitialBootScreen.tsx`](./src/components/branding/InitialBootScreen.tsx)) unified with route loading boundaries via [`BrandLoadingScreen.tsx`](./src/components/branding/BrandLoadingScreen.tsx), preserving the exact official `public/branding/cms-logo-animated.svg` (`426×432`) asset with pine/holly SVG accent, semantic indeterminate `<progress>` bar, and pre-hydration `CMS 2026` fallback handling.
  - Integrated `<head>` pre-paint session suppression (`magnificate:boot-seen` via `useSyncExternalStore` + `data-boot-seen`/`data-boot-loaded` guards), non-stacking `z-40` backdrop / `z-45` active snowfall / `z-50` crest card viewport layering, `prefers-reduced-motion` + `forced-colors` support, and portal route exclusion (`/admin/*`, `/member/*`, `/account`, `/login`, `/invite`) in [`layout.tsx`](./src/app/layout.tsx) and [`globals.css`](./src/app/globals.css); verified `2` screenshots under `QA/evidence/boot-up-screen/`.
- **Magnificat 2026 Public Homepage Countdown Implementation ([`COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md`](./COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md)):**
  - Elevated `<FestivalCountdown />` (`src/components/public/FestivalCountdown.tsx`) inside a retro 2D Christmas storybook hero centerpiece (`src/app/page.tsx`) across desktop (`1280×800`), tablet (`768×1024`), and mobile (`412×915`), pairing Deep Christmas Red, Warm Cream, Pine Green, Powder Blue, and Soft Gold styling with pine holly accents, `SantaCompanion`, and clear event/schedule/gallery CTAs above the fold without requiring login.
  - Upgraded `src/lib/festival/days.ts` and `src/server/services/public-site.service.ts` with single-source authoritative `Asia/Kolkata` resolution (`resolveAuthoritativeFestivalConfig`, `PlatformSetting` `"event.festival_dates"` + optional `MAGNIFICATE_OPENING_AT`), configurable `openingAtIso` / `openingTimeIst`, graceful `UNAVAILABLE` degradation (`INVALID` / `MISSING`), SSR `serverNowMs` delta sync + `visibilitychange` resync, silent `<dl aria-live="off">` ticking paired with phase-change-only `aria-live="polite"`, and clean countdown replacement upon reaching zero (`LIVE` state).
  - Scoped pre-hydration route loading suppression (`html:not([data-boot-seen="1"])` in `globals.css` / `layout.tsx`), removed `transition-colors` midpoint contrast flicker in `AdminShell.tsx`, added optimistic deletion state cleanup in `LettersModerationManager.tsx`, added unit/integration/E2E+Axe coverage (`tests/unit/countdown-homepage.test.ts`, `tests/integration/phase4-public-api.test.ts`, `tests/e2e/countdown-homepage.spec.ts`), and archived 4 verified screenshots under `QA/evidence/countdown/`.

---

## 2. Current Architecture

- **Implemented Stack:** Single unified Next.js `16.4.6` App Router TypeScript monolith serving the Admin Portal (`/admin/*`), Club Member Portal (`/member/*`), public festival routes (`/`, `/events`, `/events/[slug]`, `/gallery`, `/schedule`, `/announcements`), auth routes (`/login`, `/invite`, `/account`; `/student` removed -> `404`), backend APIs (`/api/*`), shared domain services (`src/server/services/*`), shared validation (`src/lib/validation/*`), RBAC & scope policy (`src/lib/permissions/*`), local storage abstraction (`src/lib/storage/*`), and PostgreSQL via Prisma `7.10.1` + `@prisma/adapter-pg`.
- **2D-Only Public Constraint:** Preserved for Phase 4 (no Three.js, WebGL, or 3D libraries installed).

### Phased Delivery Order
1. **Phase 0 (Done):** Existing repository audit & architectural plan (`PHASE_0_AUDIT.md`, plus inspection-only addendum in `COUNTDOWN_REQUIREMENT_ARCHITECTURE_BRIEF.md`).
2. **Phase 1 (Done — QA Fixes Tracked):** Shared application foundation (`PHASE_1_AUDIT.md`).
3. **Phase 2 (Done — QA Fixes Tracked):** Complete Admin Portal across all 17 modules (`PHASE_2_AUDIT.md`).
4. **Phase 3 (Done):** Complete Club Member Portal across all 8 modules, organizing-club enforcement, scoped `/api/club/*`, and unit/integration/security/E2E+axe tests (`PHASE_3_AUDIT.md`).
5. **Phase 4 (Done):** Complete Public Website & Student Experience (`Magnificate 2026 — Santa's Christmas Journey`, [`PHASE_4_AUDIT.md`](./PHASE_4_AUDIT.md)).
6. **Phase 5 (Next — Pending Approval):** Full platform integration and QA (incorporating any remaining approved items from [`FINAL_ACCESS_MODEL_REVIEW.md`](./FINAL_ACCESS_MODEL_REVIEW.md) and optional festival ceremony-hour/audio admin configuration).
7. **Phase 6:** Production and deployment readiness.

---

## 3. Database Schema

- **Active PostgreSQL Schema (`prisma/schema.prisma` — verified 38 models, 21 enums):**
  - Identity & Auth: `User`, `Session`, `Invitation` (with Resend email delivery tracking), `PasswordResetToken`, `RateLimitEntry`
  - Transactional Email: `EmailDeliveryLog` (`EmailType`, `EmailDeliveryStatus`)
  - RBAC: `Role`, `Permission`, `RolePermission`, `UserRole`, `UserPermission`
  - Clubs & Assignments: `Club` (`isOrganizingClub` + partial unique index), `ClubMembership`, `MemberResponsibility` (`status`, `memberNotes`, `completedAt`, `updatedAt`), `EventAssignment`
  - Events, Schedule, Registrations & Participation: `Event`, `ScheduleItem`, `EventAudienceParticipant`, `EventRegistration`, `EventRegistrationParticipant`, `ParticipationRecord`
  - Secret Santa: `SecretSantaCampaign`, `SecretSantaParticipant`, `SecretSantaPair`
  - Unsent Letters & Community CMS: `UnsentLetter`, `GalleryItem`, `MemoryItem`, `Announcement`, `PublicContentBlock`
  - Treasure Hunt: `TreasureHuntConfig`, `TreasureHuntTeam`, `TreasureHuntParticipant`, `TreasureHuntClue`, `TreasureHuntSubmission`, `TreasureHuntProgress`
  - Media, Config & Auditing: `MediaAsset`, `PlatformSetting`, `AuditLog`

---

## 4. Routes and APIs

### Implemented UI Routes
- **Public Festival & Auth:** `/`, `/events`, `/events/[slug]`, `/gallery`, `/schedule`, `/announcements`, `/login`, `/invite`, `/account` (`/student` removed — returns `404`)
- **Complete Admin Portal:** `/admin`, `/admin/events`, `/admin/schedule`, `/admin/registrations`, `/admin/students`, `/admin/club-members`, `/admin/roles`, `/admin/participation`, `/admin/secret-santa`, `/admin/treasure-hunt`, `/admin/letters`, `/admin/gallery`, `/admin/memories`, `/admin/announcements`, `/admin/content`, `/admin/settings`, `/admin/audit-logs`
- **Complete Club Member Portal (Phase 3):** `/member`, `/member/tasks`, `/member/events`, `/member/check-in`, `/member/participation`, `/member/submissions`, `/member/announcements`, `/member/activity`

### Implemented API Endpoints
- **Health & Auth:** `/api/health`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/invitations/validate`, `/api/auth/invitations/accept`
- **Public Festival Read-Only APIs (Phase 4):** `/api/public/overview`, `/api/public/gallery`, `/api/public/schedule`, `/api/public/announcements`
- **Public / Authenticated User:** `/api/events`, `/api/events/[id]`, `/api/events/[id]/register`, `/api/events/[id]/registrations`, `/api/letters`, `/api/media`, `/api/media/[id]`, `/api/users/[id]`
- **Club Member Portal (`/api/club/*` — 16 handlers):**
  - `/api/club/dashboard`
  - `/api/club/tasks`, `/api/club/tasks/[id]`
  - `/api/club/events`, `/api/club/events/[id]`, `/api/club/events/[id]/registrations`
  - `/api/club/check-in`, `/api/club/registrations/[id]`
  - `/api/club/participation`, `/api/club/participation/[id]`, `/api/club/participation/sync`
  - `/api/club/submissions`, `/api/club/submissions/gallery`, `/api/club/submissions/memories`
  - `/api/club/announcements`
  - `/api/club/activity`
- **Admin Portal (`/api/admin/*`):**
  - `/api/admin/dashboard`
  - `/api/admin/events`, `/api/admin/events/[id]`, `/api/admin/events/[id]/assignments`, `/api/admin/events/[id]/email-update`
  - `/api/admin/email-history`, `/api/admin/email-test`
  - `/api/admin/schedule`, `/api/admin/schedule/[id]`
  - `/api/admin/registrations`, `/api/admin/registrations/export`
  - `/api/admin/students`, `/api/admin/students/[id]`
  - `/api/admin/users`, `/api/admin/users/[id]/roles`, `/api/admin/users/[id]/status`, `/api/admin/users/[id]/permissions`
  - `/api/admin/invitations`, `/api/admin/invitations/[id]/resend`, `/api/admin/invitations/[id]/revoke`
  - `/api/admin/clubs`, `/api/admin/clubs/[id]`, `/api/admin/clubs/memberships`, `/api/admin/clubs/responsibilities`
  - `/api/admin/roles`
  - `/api/admin/participation`, `/api/admin/participation/[id]`, `/api/admin/participation/sync`
  - `/api/admin/secret-santa`, `/api/admin/secret-santa/[id]`, `/api/admin/secret-santa/[id]/participants`, `/api/admin/secret-santa/[id]/match`, `/api/admin/secret-santa/[id]/pairs`
  - `/api/admin/treasure-hunt`, `/api/admin/treasure-hunt/[id]`, `/api/admin/treasure-hunt/[id]/clues`, `/api/admin/treasure-hunt/[id]/verify`
  - `/api/admin/letters`, `/api/admin/letters/[id]`, `/api/admin/letters/[id]/moderate`
  - `/api/admin/gallery`, `/api/admin/gallery/[id]`
  - `/api/admin/memories`, `/api/admin/memories/[id]`
  - `/api/admin/announcements`, `/api/admin/announcements/[id]`
  - `/api/admin/content`, `/api/admin/content/[id]`
  - `/api/admin/settings`, `/api/admin/media`, `/api/admin/audit-logs`
  - `/api/test/invitations` (`NODE_ENV !== "production"` and `ENABLE_TEST_ENDPOINTS === "true"` only)

---

## 5. Migrations

- `prisma/migrations/20261125190834_init/migration.sql` — Initial PostgreSQL foundation schema.
- `prisma/migrations/20261125195440_phase2_admin_models/migration.sql` — Phase 2 Admin Portal models & enums.
- `prisma/migrations/20261126020500_secret_santa_club_ownership/migration.sql` — Pre-Phase 3 Secret Santa club ownership (`clubId` FK, safe legacy backfill, `(clubId, year)` composite unique index).
- `prisma/migrations/20261126080500_phase3_club_member_portal/migration.sql` — Phase 3 `TaskStatus` enum, `Club.isOrganizingClub` + PostgreSQL partial unique index `"Club_isOrganizingClub_true_key"`, and `MemberResponsibility` task tracking columns/index.
- `prisma/migrations/20261126093000_phase3_single_organizing_club_and_integrity/migration.sql` — Non-destructive single-organizing-club active backfill, `ParticipationRecord` partial unique index `(userId, eventId, LOWER(BTRIM(activityType)))`, and DB `CHECK` invariants (`ParticipationRecord_points_nonnegative`, `SecretSantaPair_no_self_match`).
- `prisma/migrations/20261126103000_phase3_blocker_check_constraints/migration.sql` — Non-destructive SQL `CHECK` constraints for `"Event"`, `"ScheduleItem"`, and `"TreasureHuntParticipant"`.
- `prisma/migrations/20261126211500_resend_email_integration/migration.sql` — Resend transactional email enums (`EmailType`, `EmailDeliveryStatus`), nullable `Invitation` delivery columns, and `EmailDeliveryLog` table.
- `prisma/migrations/20261126234500_admin_only_gallery_media_permissions/migration.sql` — Removes `media.upload` and `gallery.submit` from non-`ADMIN` `RolePermission` and `UserPermission` records.

---

## 6. Known Issues, Password Reset Status & Phase 4 Planning Notes

1. **Turbopack Windows Junction Issue:** `package.json` configures `next dev --webpack` and `next build --webpack` because Next.js 16 Turbopack fails with `os error 5 (Access is denied)` creating NTFS junction points in the Windows sandbox.
2. **Host PostgreSQL & `@prisma/dev` Pool Note:** Use `npm run db:dev` (`@prisma/dev`) for isolated test runs or configure `.env` `DATABASE_URL` for host PostgreSQL (`127.0.0.1:5432/magnificate`). Note that Vitest/Playwright runs migrate isolated `@prisma/dev` instances and do not automatically migrate the persistent host PostgreSQL database — run `npx prisma migrate deploy` against the active `.env` database whenever new migrations land (all `8 / 8` migrations confirmed synced on host PostgreSQL `magnificate` on `2026-11-27`). `scripts/run-e2e.ts` sets `DB_POOL_MAX=1` (`prisma.ts`) to prevent `@prisma/dev` PGlite prepared-statement socket collisions, while production uses `max=15`.
3. **Password Reset Workflow Incomplete (`PRE_PHASE_3_REVIEW.md`):** Only the `PasswordResetToken` DB model, expired-row cleanup (`session.ts`), and `"reset"` HMAC helper (`crypto.ts`) exist; reset request/confirm routes, validation, session invalidation, rate limiting, and live email delivery remain incomplete tracked items (`MAG-P1-DEF-003`).
4. **Email Delivery & Cloud Media:** Resend transactional email delivery is integrated for member invitations and manual organizing-club event updates when `RESEND_API_KEY` and `EMAIL_FROM` are configured in `.env` (with a shared `EMAIL_DAILY_QUOTA` of `80/day`, `devAcceptPath` fallback in `NODE_ENV === "development"` when unconfigured, and `ACCEPTED_BY_PROVIDER` UI semantics — signed Resend webhooks for final `DELIVERED`/bounce confirmation are not yet implemented); cloud object storage adapters remain scheduled for Phase 6.
5. **Phase 4 Daily Release & Deferred Audio Scope ([`PHASE_4_AUDIT.md`](./PHASE_4_AUDIT.md)):** Daily festival chapter unlock & archive logic (`Asia/Kolkata` midnight for Dec 1–12) and the 2D `"Santa's Christmas Journey"` public experience are implemented; **"A Call from Christmas"** (3 admin-configured prerecorded voice notes randomly assigned once per user and persisted across refreshes) and optional `site.background_music` audio remain awaiting Admin audio asset upload and Phase 5 integration.
6. **Storybook Assets:** Vector SVG placeholders (`SantaCompanion`, `EventThemeIllustration`) provide the 2D illustrations cleanly; custom bespoke art files can be swapped in anytime without altering event logic or permissions.
7. **Magnificat 2026 Homepage Countdown ([`COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md`](./COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md)):** Implemented on `/` with authoritative `Asia/Kolkata` configuration (`PlatformSetting` `"event.festival_dates"` / `MAGNIFICATE_OPENING_AT`), configurable `openingAtIso`, graceful `UNAVAILABLE` degradation, server-delta clock sync, clean `LIVE` state replacement at zero, and retro 2D Christmas storybook framing; exact official Dec 1 opening ceremony hour remains `"PERIOD_START"` until configured by administrators.

---

## 7. Test Status & QA Tracking (Verified 2026-11-28 After Public Homepage Countdown Implementation)

### Latest Post-Edit Verification Suite (After Public Homepage Countdown Implementation)
- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run test` (Vitest): **PASS** (`26 / 26` files, **`89 / 89`** tests passed in `287.19s` against isolated `@prisma/dev` PostgreSQL — including `tests/unit/countdown-homepage.test.ts` (`3` tests), `tests/unit/phase4-festival.test.ts` (`2` tests), and `tests/integration/phase4-public-api.test.ts` (`2` tests))
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (**`26 / 26`** tests passed across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7` in `7.8m` — including `tests/e2e/countdown-homepage.spec.ts`, `boot-up-screen.spec.ts`, `phase4-gallery-cms-branding.spec.ts`, `phase4-public-website.spec.ts`, `snowfall-effect.spec.ts`, `admin-portal.spec.ts`, `club-member-portal.spec.ts`, `foundation.spec.ts`, `phase3-blocker-remediation.spec.ts`, `phase3-qa-accessibility.spec.ts`, `4` screenshots under `QA/evidence/countdown/`, zero Axe violations, and zero mobile overflows)
- `npm run build` (`next build --webpack`): **PASS** (compiled cleanly in `6.7s`, TypeScript finished `3.4s`, static pages `(6/6)` in `414ms`)

### Historical Verification Suite (After Boot-Up / Initial Loading Screen Integration)
- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run test` (Vitest): **PASS** (`25 / 25` files, **`85 / 85`** tests passed in `288.14s` against isolated `@prisma/dev` PostgreSQL — including `tests/unit/boot-up-screen.test.ts` and `tests/unit/phase4-gallery-branding.test.ts`)
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (**`24 / 24`** tests passed across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7` in `7.7m` — including `tests/e2e/boot-up-screen.spec.ts`, `tests/e2e/snowfall-effect.spec.ts`, `tests/e2e/phase4-gallery-cms-branding.spec.ts`, `tests/e2e/phase4-public-website.spec.ts`, `2` screenshots under `QA/evidence/boot-up-screen/`, zero Axe violations, and zero mobile overflows)
- `npm run build` (`next build --webpack`): **PASS** (compiled cleanly in `41s`, TypeScript finished `21.0s`, static pages `(6/6)` in `2.9s`)

### Historical Verification Suite (After Site-Wide Christmas Snowfall UI Enhancement)
- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run test` (Vitest): **PASS** (`24 / 24` files, **`82 / 82`** tests passed in `296.42s` against isolated `@prisma/dev` PostgreSQL — including `tests/unit/snowfall-effect.test.ts`)
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (**`20 / 20`** tests passed across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7` in `7.4m` — including `tests/e2e/snowfall-effect.spec.ts`, `4` screenshots under `QA/evidence/snow-effect/`, zero Axe violations, and zero mobile overflows)
- `npm run build` (`next build --webpack`): **PASS** (compiled cleanly in `12.4s`, TypeScript finished `4.3s`, static pages `(6/6)` in `444ms`)

### Historical Verification Suite (After Phase 4 Final Review Remediation)
- `npm run lint` (`eslint .`): **PASS** (`0` errors, **`0` warnings** — all `8` `@next/next/no-img-element` warnings resolved via `next/image`)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run test` (Vitest): **PASS** (`23 / 23` files, **`79 / 79`** tests passed in `293.32s` against isolated `@prisma/dev` PostgreSQL — including `phase4-gallery-branding.test.ts`)
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (**`18 / 18`** tests passed across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7` in `6.7m` — including `phase4-gallery-cms-branding.spec.ts`, `/student` `404` checks, `7` screenshots under `QA/evidence/phase4-branding/`, zero Axe violations, and zero mobile overflows)
- `npm run build` (`next build --webpack`): **PASS** (compiled cleanly in `10.3s`, TypeScript finished `10.1s`, static pages `(6/6)` in `447ms`)

### Historical Verification Suite (After Admin-Only Gallery Upload Remediation)
- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run test` (Vitest): **PASS** (`20 / 20` files, **`72 / 72`** tests passed in `547.22s` against isolated `@prisma/dev` PostgreSQL — including admin-only gallery/media permission enforcement, stale DB permission pruning, and Resend email quota/test-send suites)
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (`14 / 14` tests passed across `chromium-desktop` and `chromium-mobile` in `6.9m`)
- `npm run build` (`next build --webpack`): **PASS** (compiled in `6.9s`, TypeScript finished `5.3s`, static pages `(6/6)` in `426ms`)
- **Phase 4 Readiness Gate Note:** Admin-only gallery/media upload enforcement (`GALLERY_PERMISSION_REMEDIATION_AUDIT.md`) is now resolved and verified. Deferred features (bulk CSV/XLSX invitation import, signed Resend webhooks) remain tracked in [`RESEND_INTEGRATION_REVIEW.md`](./RESEND_INTEGRATION_REVIEW.md).

### Historical Phase 3 Final Blocker Remediation Suite ([`PHASE_3_FINAL_REMEDIATION_AUDIT.md`](./PHASE_3_FINAL_REMEDIATION_AUDIT.md))
- `npm run lint` (`eslint .`): **PASS** (`0` errors, `0` warnings)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npx tsx scripts/verify-seed.ts`: **PASS** (`6` migrations applied; `SEED_VERIFY_COUNTS: {"roles":3,"permissions":40,"rolePermissions":52,"users":1,"settings":2}`)
- `npm run test` (Vitest): **PASS** (`18` files, **`66 / 66`** tests passed in `293.84s` against isolated `@prisma/dev` PostgreSQL — 35 unit, 19 integration, 12 security)
- `npm run test:e2e` (Playwright + `@axe-core/playwright`): **PASS** (`14 / 14` tests passed across `chromium-desktop` `1280×800` and `chromium-mobile` `Pixel 7` in `12.0m`, including `foundation.spec.ts`, `admin-portal.spec.ts`, `club-member-portal.spec.ts`, `phase3-qa-accessibility.spec.ts`, and `phase3-blocker-remediation.spec.ts`)
- `npm run build` (`next build --webpack`): **PASS** (compiled in `12.5s`, TypeScript finished `12.0s`, static pages `(6/6)` in `558ms`)

### Triaged Phase 1 & Phase 2 QA Backlog ([`PHASE_3_QA_REVIEW.md`](./PHASE_3_QA_REVIEW.md#7-phase-1--phase-2-defect-triage-matrix-qaphase_1_defectsmd--qaphase_2_defectsmd))
- **Resolved During Phase 3 QA Alignment & Final Remediation (`11` total):** `MAG-P2-DEF-001` (Phase 3 QA) plus all `9` Phase 4 blockers (`MAG-P1-DEF-001`, `MAG-P1-DEF-005`, `MAG-P1-DEF-008`, `MAG-P2-DEF-002`, `MAG-P2-DEF-003`, `MAG-P2-DEF-004`, `MAG-P2-DEF-005`, `MAG-P2-DEF-006`, `MAG-P2-DEF-009`) and `MAG-P2-DEF-008` Admin CRUD UI controls (Phase 3 Final Remediation), with additional SQL `CHECK` constraints under `MAG-P1-DEF-006`.
- **Remaining Triaged Phase 1–2 Backlog (`6` open items):**
  - **MUST FIX BEFORE PHASE 4 (`0`):** None remaining.
  - **MUST FIX BEFORE PRODUCTION (`6`):** `MAG-P1-DEF-002`, `MAG-P1-DEF-003` (Password Reset), `MAG-P1-DEF-004`, `MAG-P1-DEF-006` (remaining table `CHECK` review), `MAG-P1-DEF-007`, `MAG-P2-DEF-007`.

---

## 8. Next Planned Phase & Approval Gate

- **Current Gate:** **Public Homepage Countdown Implementation Verified ([`COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md`](./COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md)); Final Access Model Review ([`FINAL_ACCESS_MODEL_REVIEW.md`](./FINAL_ACCESS_MODEL_REVIEW.md)) Pending Explicit User Approval** — No `STUDENT` permission removal, schema, migration, or deployment changes have been executed for Phase 5. Implementation of approved Phase 5 items awaits explicit owner sign-off.
- **Audit & QA Documentation Index:**
  - Phase Audits & QA Reviews: [PHASE_0_AUDIT.md](./PHASE_0_AUDIT.md), [PHASE_1_AUDIT.md](./PHASE_1_AUDIT.md), [PHASE_2_AUDIT.md](./PHASE_2_AUDIT.md), [PRE_PHASE_3_REVIEW.md](./PRE_PHASE_3_REVIEW.md), [PHASE_3_AUDIT.md](./PHASE_3_AUDIT.md), [PHASE_3_QA_REVIEW.md](./PHASE_3_QA_REVIEW.md), [PHASE_3_FINAL_REMEDIATION_AUDIT.md](./PHASE_3_FINAL_REMEDIATION_AUDIT.md), [RESEND_INTEGRATION_REVIEW.md](./RESEND_INTEGRATION_REVIEW.md), [GALLERY_PERMISSION_REMEDIATION_AUDIT.md](./GALLERY_PERMISSION_REMEDIATION_AUDIT.md), [PHASE_4_AUDIT.md](./PHASE_4_AUDIT.md), [FINAL_ACCESS_MODEL_REVIEW.md](./FINAL_ACCESS_MODEL_REVIEW.md), [SNOW_EFFECT_IMPLEMENTATION_AUDIT.md](./SNOW_EFFECT_IMPLEMENTATION_AUDIT.md), [BOOT_UP_SCREEN_IMPLEMENTATION_AUDIT.md](./BOOT_UP_SCREEN_IMPLEMENTATION_AUDIT.md), [COUNTDOWN_REQUIREMENT_ARCHITECTURE_BRIEF.md](./COUNTDOWN_REQUIREMENT_ARCHITECTURE_BRIEF.md), [COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md](./COUNTDOWN_PAGE_IMPLEMENTATION_AUDIT.md)
  - Phase 1 QA Pack: [Test Plan](./QA/PHASE_1_TEST_PLAN.md), [Test Cases](./QA/PHASE_1_TEST_CASES.md), [Results](./QA/PHASE_1_TEST_RESULTS.md), [Security](./QA/PHASE_1_SECURITY_REPORT.md), [Defects](./QA/PHASE_1_DEFECTS.md), [Coverage](./QA/PHASE_1_COVERAGE_REPORT.md), [Exit Review](./QA/PHASE_1_EXIT_REVIEW.md)
  - Phase 2 QA Pack: [Test Plan](./QA/PHASE_2_TEST_PLAN.md), [Test Cases](./QA/PHASE_2_TEST_CASES.md), [Results](./QA/PHASE_2_TEST_RESULTS.md), [Security](./QA/PHASE_2_SECURITY_REPORT.md), [Defects](./QA/PHASE_2_DEFECTS.md), [Coverage](./QA/PHASE_2_COVERAGE_REPORT.md), [Exit Review](./QA/PHASE_2_EXIT_REVIEW.md)

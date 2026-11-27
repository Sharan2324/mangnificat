# PHASE 1 DEFECTS — Shared Application Foundation

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  
**Confirmed Phase 1 Defects:** `8` total (`3 HIGH` [including `1` tracked incomplete workflow], `4 MEDIUM`, `1 LOW`)

---

## MAG-P1-DEF-001 — Open Redirect via `/login?next=/\evil.com`
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 1 — Authentication UI ([src/app/login/page.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/login/page.tsx#L12-L18), [src/components/auth/LoginForm.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/auth/LoginForm.tsx#L65-L74))
- **Description:** Login redirect sanitization rejects `//` but accepts `/\...` (`/\evil.com`), which WHATWG browser URL parsers normalize to `http://evil.com/`.
- **Preconditions:** Active user account able to sign in on `/login`.
- **Exact reproduction steps:**
  1. Navigate to `/login?next=%2F%5Cevil.com`.
  2. Sign in with valid credentials (`admin.e2e@college.edu` / `AdminPass2026!`).
- **Expected behavior:** Non-local/protocol-relative redirect targets are rejected; user navigates to `/admin` or `/account` on same origin.
- **Actual behavior:** Confirmed in Chromium desktop and mobile ([browser-audit-evidence-qa-desktop.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/browser-audit-evidence-qa-desktop.json#L21-L26)): browser attempted RSC fetch and navigation directly to `http://evil.com/`.
- **Impact:** Phishing attack vector after valid authentication using trusted college platform login links.
- **Root cause:** `sanitizeNextPath()` (`raw.startsWith("/") && !raw.startsWith("//")`) and client check `nextPath.startsWith("/")` fail to reject backslashes (`\`), control characters, or cross-origin normalized URLs.
- **Recommended correction:** Extract a shared helper validating `raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") && !/[\x00-\x1f\\]/.test(raw)` and verifying `new URL(raw, "https://magnificate.invalid").origin === "https://magnificate.invalid"`. Enforce on both SSR (`login/page.tsx`) and client (`LoginForm.tsx`).
- **Regression test required:** Playwright E2E + unit tests verifying `/\evil.com`, `//evil.com`, `/%2f/evil.com`, and `https://evil.com` all normalize to default internal route without external navigation.

---

## MAG-P1-DEF-002 — Delegated `users.suspend` Can Suspend Sole Active `ADMIN`
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 1 — RBAC & User Management ([src/server/services/user.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/user.service.ts#L202-L238))
- **Description:** Any non-admin user granted a `users.suspend` permission override can suspend an `ADMIN` account — including the last remaining active administrator on the platform.
- **Preconditions:** One active `ADMIN`, one active non-admin with `UserPermission(users.suspend = true)`.
- **Exact reproduction steps:**
  1. Grant `users.suspend` override to a `CLUB_MEMBER`.
  2. Authenticate as that member and call `PATCH /api/admin/users/{soleAdminId}/status` with `{"status":"SUSPENDED"}`.
- **Expected behavior:** Rejected (`403` when actor lacks `ADMIN`/`roles.manage`, and `400` if target is the last active `ADMIN`).
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L22-L30): endpoint returned `200 OK`, suspended the sole admin, and revoked all admin sessions.
- **Impact:** Complete administrative platform lockout requiring manual SQL intervention in production.
- **Root cause:** `updateUserStatus()` checks only `input.actor.id === input.targetUserId`, omitting active-admin count enforcement (present in `updateUserRoles()`) and role-hierarchy protection.
- **Recommended correction:** Inside `updateUserStatus()` transaction, require `ADMIN` role to suspend another `ADMIN` and block suspension if target holds `ADMIN` and active `ADMIN` count would drop below `1`.
- **Regression test required:** Integration/security test reproducing delegated `users.suspend` attempt against last active `ADMIN` expecting `400`/`403`.

---

## MAG-P1-DEF-003 — Password Reset Workflow Incomplete (Tracked Pre-Launch Requirement)
- **Severity:** `HIGH` *(Tracked Incomplete Scope — External Email Dependency)*
- **Affected phase & module:** Phase 1 — Authentication Recovery (`prisma/schema.prisma`, `src/lib/auth/session.ts`, `src/lib/auth/crypto.ts`)
- **Description:** Only `PasswordResetToken` schema, expired token purge, and `hashSecretToken(..., "reset")` helper exist; end-to-end password reset APIs, UI, rate limiting, session revocation, and transactional email delivery are absent.
- **Preconditions:** Registered user forgets password.
- **Exact reproduction steps:** Inspect `src/app/api/auth/` and `src/app/` for forgot-password / reset-password routes or UI.
- **Expected behavior:** Users/admins can securely trigger single-use time-limited password resets invalidating prior sessions.
- **Actual behavior:** Confirmed absent ([PRE_PHASE_3_REVIEW.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/PRE_PHASE_3_REVIEW.md#L49-L61)); zero routes or UI exist.
- **Impact:** Users who forget passwords cannot self-recover and require admin intervention/re-invitation until implemented.
- **Root cause:** Explicitly deferred pending transactional email delivery integration.
- **Recommended correction:** Implement `POST /api/auth/password-reset/request` + `POST /api/auth/password-reset/confirm`, UI pages, per-IP + per-email rate limiting, single-use transactional token consume, full session revocation, and email adapter before launch.
- **Regression test required:** Integration & security tests covering single-use reset consumption, expiry, rate limits, and revocation of prior sessions.

---

## MAG-P1-DEF-004 — SSR `/invite` Page Uses Shared Global Rate-Limit Key (`invite-validate:ip:unknown`)
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 1 — Controlled Invitations ([src/app/invite/page.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/invite/page.tsx#L44-L46), [src/server/services/invitation.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/invitation.service.ts))
- **Description:** Server Component `InvitePage` calls `inspectInvitationToken(token)` without extracting client IP, collapsing all users onto a single `"invite-validate:ip:unknown"` rate-limit bucket (30 reqs / 15 min).
- **Preconditions:** Multiple invitees opening `/invite?token=...` within 15 minutes (or attacker probing 30 invalid `/invite?token=` SSR loads).
- **Exact reproduction steps:**
  1. Clear `RateLimitEntry`.
  2. Call `inspectInvitationToken("invalid-...")` 31 times omitting `ipAddress` (matching `invite/page.tsx:44`).
- **Expected behavior:** Rate-limit buckets isolate per requester IP (with trusted proxy config) rather than sharing `"ip:unknown"`.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L126-L134): 31st call triggered `429 RateLimitError`, locking out legitimate visitors globally.
- **Impact:** Easy campus-wide DoS against new student/member onboarding during event invitation rollout.
- **Root cause:** SSR page component omitted Next.js `headers()` IP resolution when invoking `inspectInvitationToken()`.
- **Recommended correction:** Pass trusted client IP from `headers()` inside `InvitePage` (respecting `TRUST_PROXY`) and combine/fallback safely on token-digest prefix buckets.
- **Regression test required:** Test verifying SSR/service invocations across distinct IPs do not trip each other's buckets.

---

## MAG-P1-DEF-005 — Solo Registration Bypasses `teamSizeMin > 1` & Public Event DTO Omits Fields
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 1 — Events & Registrations ([src/server/services/event.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/event.service.ts#L32-L50))
- **Description:** `registerForEvent()` ignores `event.teamSizeMin`, allowing solo users to register for team-only events (`teamSizeMin = 3`). Furthermore `EVENT_PUBLIC_FIELDS` omits `registrationOpensAt`, `registrationClosesAt`, and `bannerMediaId`.
- **Preconditions:** Published `PUBLIC` event with `teamSizeMin = 3, teamSizeMax = 5`, plus banner and registration window dates.
- **Exact reproduction steps:**
  1. Authenticate as `STUDENT`.
  2. `POST /api/events/{eventId}/register` with `{}`.
  3. Inspect `GET /api/events`.
- **Expected behavior:** Registration rejects solo signup when `teamSizeMin > 1` (requiring team roster); `GET /api/events` includes `registrationOpensAt`, `registrationClosesAt`, and `bannerMediaId`.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L32-L40): returned `201 Created`; `EVENT_PUBLIC_FIELDS` (`event.service.ts:32-50`) omits all three fields.
- **Impact:** Invalid solo entries into team-based events (Treasure Hunt/Choir/Competitions) and missing public display metadata for Phase 4.
- **Root cause:** `registerEventSchema` / `registerForEvent()` lacks `teamMemberIds` minimum count check against `event.teamSizeMin`; `EVENT_PUBLIC_FIELDS` projection omitted newer columns.
- **Recommended correction:** Validate participant count (`1 + additionalMemberIds`) against `[teamSizeMin, teamSizeMax]` and create `EventRegistrationParticipant` rows atomically; add `registrationOpensAt`, `registrationClosesAt`, and `bannerMediaId` to `EVENT_PUBLIC_FIELDS`.
- **Regression test required:** Integration test asserting `400` on solo registration when `teamSizeMin = 3` and verifying public DTO fields.

---

## MAG-P1-DEF-006 — Zero PostgreSQL `CHECK` Constraints on Critical Schema Invariants
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 1 & Phase 2 — PostgreSQL Schema ([prisma/schema.prisma](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/schema.prisma))
- **Description:** Querying `pg_constraint WHERE contype = 'c'` returns `0` domain `CHECK` constraints; database itself permits `SecretSantaPair` self-matches, negative capacity/points, and `endsAt <= startsAt` if service code has a bug or raw SQL writes occur.
- **Preconditions:** Deployed Prisma migrations on PostgreSQL.
- **Exact reproduction steps:**
  1. Query `SELECT conname FROM pg_constraint WHERE contype = 'c'`.
  2. Execute raw SQL inserting `SecretSantaPair` where `giverParticipantId = receiverParticipantId`.
- **Expected behavior:** Defense-in-depth `CHECK` constraints block impossible states at PostgreSQL level.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L116-L124): `domainCheckConstraintsCount = 0` and `dbRejectedSelfMatchInsert = false`.
- **Impact:** Loss of database-level invariant protection against bugs, race conditions, or direct SQL scripts.
- **Root cause:** Prisma schema relied strictly on application Zod validation without SQL migration `ADD CONSTRAINT ... CHECK (...)`.
- **Recommended correction:** Add SQL migration adding `CHECK` constraints (`"SecretSantaPair"."giverParticipantId" <> "receiverParticipantId"`, `"Event"."endsAt" > "startsAt"`, `"capacity" > 0`, `"teamSizeMin" >= 1`, `"teamSizeMax" >= "teamSizeMin"`, `"ParticipationRecord"."points" >= 0`, `"ScheduleItem"."endTime" > "startTime"`).
- **Regression test required:** Automated DB test asserting constraint errors on invalid SQL inserts.

---

## MAG-P1-DEF-007 — Missing HSTS Header Option & Hardcoded Unauth Deep-Link Redirect
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 1 — Security Headers & Auth Layout Redirect ([next.config.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/next.config.ts), [src/app/admin/layout.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/admin/layout.tsx#L19-L21))
- **Description:** HTTP responses emit `strict-transport-security: null` (delegating HSTS entirely to reverse proxy), and unauthenticated requests to `/admin/events` redirect to `/login?next=/admin` rather than preserving the requested path. Also `SENSITIVE_KEYS` in `logger.ts` excludes `"answer"` / `"clueanswer"` heuristics.
- **Preconditions:** Request `/admin/events` logged out; inspect `GET /` response headers.
- **Exact reproduction steps:**
  1. Visit `/admin/events` logged out and inspect `?next=`.
  2. Inspect HTTP headers of `GET /`.
- **Expected behavior:** Conditional HSTS when `APP_URL=https://`; deep links preserved safely across login; `clueAnswer` pattern redacted if ever logged.
- **Actual behavior:** Confirmed in [browser-audit-evidence-qa-desktop.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/browser-audit-evidence-qa-desktop.json#L11): `strict-transport-security: null`, `deepLinkRedirectTarget: "/admin"`.
- **Impact:** Minor security posture dependency on external TLS proxy; admin bookmarks lose subpath across session expiry.
- **Root cause:** `next.config.ts` does not emit conditional HSTS; `AdminLayout` lacks pathname propagation (or middleware-preserved `next`).
- **Recommended correction:** Emit `Strict-Transport-Security` conditionally in production HTTPS config; preserve safe internal pathname on unauth redirect; extend `SENSITIVE_KEYS` substring checks (`answer`, `joincode`).
- **Regression test required:** Playwright check verifying `/admin/events` -> `/login?next=%2Fadmin%2Fevents` -> `/admin/events`.

---

## MAG-P1-DEF-008 — Stale `"Phase 1"` Navigation Branding & Minor Sanitized Filename Leading Hyphen
- **Severity:** `LOW`
- **Affected phase & module:** Phase 1 — Global Layout & Storage Naming ([src/app/layout.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/layout.tsx#L46-L50), [src/app/page.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/page.tsx), [src/lib/storage/local-storage.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/storage/local-storage.ts))
- **Description:** Top header still displays `"Magnificate Foundation"` with a `"Phase 1"` badge across every Admin Portal page; uploading `"..//secret photo.png"` sanitizes safely to `"-secret-photo.png"` (retaining a leading dash).
- **Preconditions:** Render `/` or `/admin`.
- **Exact reproduction steps:** Navigate to `/admin` and inspect navbar header text; inspect `sanitizedFilename` from `backend-audit-evidence.json`.
- **Expected behavior:** Platform-appropriate title badge and trimmed clean filenames.
- **Actual behavior:** Confirmed in [desktop-dashboard.png](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/desktop-dashboard.png) & [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L71).
- **Impact:** Cosmetic confusion in internal admin sessions.
- **Root cause:** Static Phase 1 copy in `layout.tsx` left intact pending Phase 4 public shell; regex replacement preserves leading hyphen.
- **Recommended correction:** Update header label (`Magnificate 2026`) cleanly during Phase 3/4 transition and trim leading/trailing `-`/`.` on sanitized filenames.
- **Regression test required:** Unit test for filename trimming + E2E check verifying header branding.

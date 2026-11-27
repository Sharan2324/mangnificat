# FINAL ACCESS MODEL REVIEW — Magnificate (Christmas 2026 Platform)

**Date:** 2026-11-27  
**Review Status:** **PENDING USER APPROVAL** *(Read-only audit — no application code, Prisma schema, migrations, RBAC permissions, or authentication logic has been modified.)*  
**Scope:** Pre-Phase 5 architectural and security review of all remaining `STUDENT` identity dependencies following Phase 4 completion ([`PHASE_4_AUDIT.md`](./PHASE_4_AUDIT.md)).

---

## Executive Summary & Product Alignment

Our target access model is:
1. **Public Website Without Login:** Visitors immediately browse the festival experience (`/`, `/events`, `/events/[slug]`, `/gallery`, `/schedule`, `/announcements`) and interact with approved public features without creating an account.
2. **No General Student Registration or Login Portal:** `/student` UI (`src/app/student/page.tsx`) and `STUDENT` header navigation are already removed (`404`), and general students must neither register accounts nor authenticate through `/login`.
3. **Strict Two-Role Portal Authentication:** Only **`ADMIN`** and **`CLUB_MEMBER`** accounts should authenticate through `/login` (`POST /api/auth/login`) and receive onboarding invitations (`/admin/invitations` -> `/invite`).
4. **Defense-in-Depth on Public Interaction:** Public submission or participation flows must retain mandatory pre-publication moderation (`PENDING`), schema validation, CSRF protections, multi-layer rate limiting, anti-bot friction, PII isolation, and historical accountability without destructive database loss.

### Critical Cross-Cutting Findings Identified in Current Codebase

1. **`POST /api/auth/login` Currently Allows `STUDENT`-Only Logins:** [`loginWithPassword`](./src/server/services/auth.service.ts) authenticates any `ACTIVE` user with a `passwordHash` regardless of role. Even with `/student` removed (`404`), legacy or newly invited `STUDENT` accounts can still log in at `/login`, hold active sessions (`GET /api/auth/me`, `/account`), and invoke permissioned APIs (`POST /api/letters`, `POST /api/events/[id]/register`).
2. **Invitations Still Default to `STUDENT`:** [`invitableRoleSchema`](./src/lib/validation/schemas.ts), [`createInvitationSchema`](./src/lib/validation/schemas.ts), and [`AdminInvitePanel.tsx`](./src/components/admin/AdminInvitePanel.tsx) still expose and default to `"STUDENT"`.
3. **`getClientIp(req)` Returns `null` When `TRUST_PROXY=false`:** In [`api-response.ts`](./src/lib/http/api-response.ts), when `TRUST_PROXY` (`env.ts`) is `false`, `getClientIp(req)` returns `null` (protecting against spoofed `X-Forwarded-For` headers). Any public unauthenticated endpoint using [`enforceRateLimit`](./src/lib/auth/rate-limit.ts) **must not** rely solely on `ipAddress ?? "unknown"`, or all anonymous visitors collapse into a single shared bucket—and on live campus Wi-Fi, hundreds of genuine students share a single NAT egress IP.
4. **Shared `80/day` Resend Quota ([`email.service.ts`](./src/server/services/email.service.ts)):** Public visitors must not automatically trigger outbound Resend emails (e.g., on every guest event registration) unless email verification/quota protections exist; otherwise unauthenticated traffic can exhaust the shared `EMAIL_DAILY_QUOTA` used for organizer invitations and broadcasts.
5. **Admin-Only Media Uploads Must Remain Intact ([`GALLERY_PERMISSION_REMEDIATION_AUDIT.md`](./GALLERY_PERMISSION_REMEDIATION_AUDIT.md)):** Public visitors must **not** be granted file/photo upload access (`POST /api/media` remains strictly `ADMIN`-only); public community memory submissions must remain text-only.
6. **Downstream `User` Foreign Keys in Event Operations:** `EventRegistration`, `EventRegistrationParticipant`, and `ParticipationRecord` all enforce non-nullable `userId` foreign keys today and are consumed directly by Admin/Club Member check-in, CSV export, and participation sync services. Removing student `User` accounts requires migrating those operational tables cleanly rather than simply dropping auth checks.

---

## Summary Decision Matrix

| # | Feature / Surface | Current Auth Requirement | Safely Public? | Recommended Model | DB / Migration Impact |
|---|---|---|---|---|---|
| 1 | **Unsent Letters** (`POST /api/letters`) | Logged-in user + `LETTERS_SUBMIT` (`STUDENT` / `CLUB_MEMBER` / `ADMIN`) | **Yes** (with moderation & anti-abuse) | Unauthenticated `POST /api/letters` -> mandatory `PENDING` moderation + CSRF/rate-limit/honeypot/challenge/duplicate hash | Make `UnsentLetter.authorId` nullable (`SetNull`); add `contentHash`, `submissionSource` |
| 2 | **Event Registration** (`POST /api/events/[id]/register`) | Logged-in user + `REGISTRATIONS_CREATE_OWN` | **Yes for `PUBLIC` events** (`CLUB_ONLY` stays `CLUB_MEMBER` / `ADMIN`) | Public form with inline registrant/team details; normalized email & student ID partial unique indexes; no Resend email per guest; updated check-in & participation joins | Make `userId` nullable (`SetNull`) on `EventRegistration`, `EventRegistrationParticipant`, `ParticipationRecord`; add registrant snapshot columns & partial unique indexes |
| 3 | **Memories Submission** (`MemoryItem`) | Only `CLUB_MEMBER` (`/member/submissions`) & `ADMIN` (`/admin/memories`); no public POST route | **Yes (text-only)** (no file upload) | Public `POST /api/memories` (text-only, `mediaAssetId` disallowed, `PENDING` queue, optional non-public contact) + keep `/member/submissions` | Make `MemoryItem.authorId` nullable (`SetNull`); add `submitterName`, `submissionIpHash`, `contentHash` |
| 4 | **Selected-Participant Access** (`SELECTED_PARTICIPANTS`) | Logged-in user in `EventAudienceParticipant` (`userId`); `404` otherwise | **No (Restricted)** — works login-free via scoped pass | Replace/augment `User` allowlist with **Event-Scoped Invite Token** (`EventAudienceInvite` + `HttpOnly` single-event pass cookie) OR deprecate external `SELECTED_PARTICIPANTS` in favor of `requiresApproval: true` | Add `EventAudienceInvite` table (`tokenHash`, `email`, `eventId`) if keeping invite-only external events |
| 5 | **`STUDENT` Role & Permissions** (`RoleKey.STUDENT`) | `STUDENT` role active; `/api/auth/login` allows `STUDENT`; 4 default permissions | **Retire from Login & Invites** | Block `STUDENT`-only login at `/api/auth/login` & session loader; remove `STUDENT` from invitations; clear `DEFAULT_ROLE_PERMISSIONS.STUDENT = []`; keep enum non-destructively until history migrated | Revoke active `STUDENT`-only sessions, expire pending `STUDENT` invites, clear `STUDENT` `RolePermission` rows |
| 6 | **Admin Student Management** (`/admin/students`) | Strict `ADMIN` (`USERS_READ` / `USERS_UPDATE` / `INVITATIONS_*`) | **Admin-Only** (Repurpose UI) | Rename `"Students & Invites"` -> `"Accounts & Invites"` for `CLUB_MEMBER`/`ADMIN` onboarding + move active festival attendee roster cleanly to registration/participation directory | No destructive changes; update queries once registration/participation hold guest registrant metadata |

---

## Feature-by-Feature Detailed Review

### 1. Unsent Letters

- **Current Authentication Requirement:**
  - `GET /api/letters` ([src/app/api/letters/route.ts](./src/app/api/letters/route.ts)) is **public / unauthenticated** and calls `listPublicApprovedLetters()` ([src/server/services/letter.service.ts](./src/server/services/letter.service.ts)).
  - `POST /api/letters` requires `requireAuthenticatedUser()` (`401` if unauthenticated). No public frontend submission page/widget is mounted yet; moderation lives at `/admin/letters` ([LettersModerationManager.tsx](./src/components/admin/LettersModerationManager.tsx)).
- **Database Identity Dependencies:**
  - `UnsentLetter` ([prisma/schema.prisma](./prisma/schema.prisma#L660-L681)):
    - `authorId String @db.Uuid` (non-nullable FK to `User`, `onDelete: Cascade`).
    - `submissionIpHash String?` (already populated via `hashSecretToken(ipAddress, "ip")`).
  - `listLettersForModeration` ([letter.service.ts](./src/server/services/letter.service.ts#L100-L134)) selects `author: { select: { id, name, email, studentIdentifier } }`, and `LettersModerationManager.tsx` renders `letter.author.name`, `letter.author.email`, and `letter.author.studentIdentifier`.
  - `AuditLog.actorUserId` is already nullable (`String? @db.Uuid`).
- **Existing Authorization Checks:**
  - `POST /api/letters`: `requireAuthenticatedUser()` -> `requirePermission(actor, PERMISSIONS.LETTERS_SUBMIT)` -> `enforceRateLimit({ key: "letters:submit:${actor.id}", maxAttempts: 5, windowSeconds: 3600 })` -> Zod validation (`createUnsentLetterSchema`: `recipientLabel` 1..120 chars, `title` <=160, `body` 10..3000, `moodTag` <=40) -> hardcodes `moderationStatus: "PENDING"` -> `assertSameOriginRequest` (inside `withApiHandler`).
  - `GET /api/admin/letters`, `PATCH /api/admin/letters/[id]/moderate`, `DELETE /api/admin/letters/[id]`: require `PERMISSIONS.LETTERS_MODERATE` (`ADMIN` only); viewing letters for moderation writes an `AuditLog` entry (`letter.moderation_viewed`).
- **Abuse, Spam and Privacy Risks:**
  - **Moderation Queue Flooding:** Automated scripts submitting thousands of `PENDING` letters can overwhelm moderators and push legitimate student letters beyond `listLettersForModeration`'s `take: 200` window.
  - **Harassment, Defamation, Self-Harm, and PII Leaks:** Without verified sender identity, bad actors face lower deterrence against targeted bullying, doxxing (putting phone numbers/hostel rooms in `body`), or spam links; moderators lose guaranteed campus accountability when triaging alarming content.
  - **Rate-Limit Bucket Collapse:** Because `getClientIp()` returns `null` when `TRUST_PROXY=false`, IP-only rate limiting fails open or collides across all visitors unless paired with signed browser/challenge tokens and proxy config verification.
  - **Consequences of Removing Author Fields / Weakening Moderation:**
    - **If `authorId` column were dropped completely:** Existing student-authored records and audit lineage would be permanently lost, `ADMIN`/`CLUB_MEMBER` test or internal submissions could no longer be traced, and cascade/historical forensic links would vanish.
    - **If `authorId` becomes nullable without safeguards:** New anonymous letters lose verified user attribution (`author = null`); moderators must rely only on `submissionIpHash` + optional non-public sender notes, increasing impersonation/harassment risk if pre-publication `PENDING` moderation is ever relaxed. **Pre-publication moderation (`moderationStatus: "PENDING"`) MUST remain mandatory.**
- **Whether It Can Safely Become Public:**
  - **Yes** — Unsent Letters is designed for anonymous public reading (`PublicUnsentLetterDto` already strips `authorId` and `moderationNotes`). Public submission is safe **only if** `PENDING` pre-moderation remains mandatory, multi-layer rate/spam controls are added, and `authorId` is made *nullable* (preserved for existing/logged-in users) rather than deleted.
- **Recommended Implementation:**
  - Permit unauthenticated `POST /api/letters` (while still attaching `actor?.id` if a signed-in `ADMIN`/`CLUB_MEMBER` submits).
  - Keep `assertSameOriginRequest` + strict `createUnsentLetterSchema` bounds (optionally tighten public max length e.g. `body <= 2000`, reject control characters & external URL spam if desired).
  - Add **4-layer public abuse defense**:
    1. **Short-lived signed challenge token & honeypot:** Issue an HMAC-signed form token with timestamp (`minElapsedMs >= 3000`) + hidden decoy input (ignored by assistive tools via `aria-hidden` / `tabIndex={-1}`); upgradeable to Cloudflare Turnstile / hCaptcha if internet traffic abuses it.
    2. **Compound rate limiting ([`rate-limit.ts`](./src/lib/auth/rate-limit.ts)):**
       - Per-client anonymous cookie/token ID (`letters:submit:cid:<tokenHash>`, e.g., 3/hr, 8/day).
       - Per-IP (`letters:submit:ip:<ipHash>`, when `getClientIp()` is available, e.g., 10/hr to allow shared campus NAT Wi-Fi).
       - Global pending-queue circuit breaker (e.g., reject or throttle new `PENDING` public letters when unmoderated queue exceeds configured ceiling, e.g., 300 pending).
    3. **Duplicate suppression:** Compute HMAC `contentHash` over normalized `recipientLabel + body` and return `409 Conflict` or idempotent reject if identical content was submitted recently.
    4. **Safe Moderator UI:** Update [`LettersModerationManager.tsx`](./src/components/admin/LettersModerationManager.tsx) to display `letter.author` when present or `"Public visitor (anonymous)"` with truncated IP hash correlation ID + pagination/bulk reject in `/admin/letters` so a spike never hides older letters behind `take: 200`.
  - Keep `GET /api/letters` response strictly limited to `PublicUnsentLetterDto` (`id`, `recipientLabel`, `title`, `body`, `moodTag`, `publishedAt`).
- **Required Schema and Migration Changes:**
  - Make `UnsentLetter.authorId` nullable (`String? @db.Uuid`, change relation `onDelete` from `Cascade` to `SetNull`).
  - Add `submissionSource` (`String @default("PUBLIC")`) and `contentHash` (`String?`, indexed with `createdAt`).
  - Non-destructive SQL migration (`ALTER TABLE "UnsentLetter" ALTER COLUMN "authorId" DROP NOT NULL;` + update FK constraint). All historical `authorId` rows remain intact.
- **Tests That Must Be Added or Changed:**
  - **Update existing:**
    - [`tests/security/authorization.test.ts`](./tests/security/authorization.test.ts): replace assertion expecting guest `POST /api/letters` -> `401` with tests verifying guest submission creates `PENDING`, enforces rate limits/CSRF/honeypot, and cannot set `moderationStatus: "APPROVED"`.
    - [`tests/integration/foundation.test.ts`](./tests/integration/foundation.test.ts): convert Unsent Letter test from inviting/logging in a `STUDENT` to unauthenticated guest `POST /api/letters` -> `PENDING` -> hidden from `GET /api/letters` -> Admin `APPROVED` -> public anonymous output with zero PII.
    - [`tests/integration/phase3-blocker-remediation.test.ts`](./tests/integration/phase3-blocker-remediation.test.ts): update actor setup where `STUDENT` submitted letters.
  - **Add new:** Duplicate `contentHash` rejection, queue/IP/client-token `429` rate limit test, `LettersModerationManager` / `GET /api/admin/letters` handling `author: null`, and Playwright E2E public letter submission + moderation + public rendering.

---

### 2. Event Registration

- **Current Authentication Requirement:**
  - `POST /api/events/[id]/register` ([src/app/api/events/[id]/register/route.ts](./src/app/api/events/%5Bid%5D/register/route.ts)) calls `requireAuthenticatedUser()`. No public registration UI form is currently rendered on `/events/[slug]` ([src/app/events/[slug]/page.tsx](./src/app/events/%5Bslug%5D/page.tsx) displays schedule, details, and registration window metadata only).
- **Database Identity Dependencies:**
  - `EventRegistration` ([prisma/schema.prisma](./prisma/schema.prisma#L532-L553)):
    - `userId String @db.Uuid` (non-nullable FK to `User`, `onDelete: Cascade`), `@@unique([eventId, userId])`.
    - `checkInCode String @unique` (`MAG-${generateShortCode(4)}`).
  - `EventRegistrationParticipant` ([prisma/schema.prisma](./prisma/schema.prisma#L555-L566)): `userId String @db.Uuid` (non-nullable), `@@unique([registrationId, userId])`.
  - **Critical Downstream Dependencies Across Admin & Club Member Portals:**
    1. `listAdminRegistrations`, `exportRegistrationsCsv` ([event.service.ts](./src/server/services/event.service.ts#L1096-L1339)), `listEventRegistrationsForManager` ([event.service.ts](./src/server/services/event.service.ts#L608-L639)), and [`RegistrationsManager.tsx`](./src/components/admin/RegistrationsManager.tsx#L193-L194) read `reg.user.name`, `reg.user.email`, `reg.user.studentIdentifier`, `reg.user.department` as non-null.
    2. Club Member check-in & registration lists ([`club-portal.service.ts`](./src/server/services/club-portal.service.ts)) query `reg.user`.
    3. **Participation & Attendance Sync (`ParticipationRecord`):** Both `syncParticipationByClubMember` / `listParticipationForClubMember` ([`club-portal.service.ts`](./src/server/services/club-portal.service.ts#L1189-L1244,L1468-L1562)) and Admin `syncParticipationFromRegistrations` ([`participation.service.ts`](./src/server/services/participation.service.ts)) copy `EventRegistration.userId` directly into **non-nullable** `ParticipationRecord.userId`, while `listParticipationRecordsAdmin` & [`ParticipationManager.tsx`](./src/components/admin/ParticipationManager.tsx) join `User` and group leaderboard points by `userId`. If public registrants have `userId = null` without updating `ParticipationRecord`, checked-in guest attendees **cannot sync into Participation Management or earn attendance records**.
- **Existing Authorization Checks:**
  - `requireAuthenticatedUser()` + `requirePermission(actor, PERMISSIONS.REGISTRATIONS_CREATE_OWN)`.
  - `registerForEvent` ([event.service.ts](./src/server/services/event.service.ts#L402-L606)) locks the `Event` row with `SELECT ... FOR UPDATE`, enforces `canAccessEvent`, `publicationStatus === "PUBLISHED"`, open window checks (`endsAt`, `registrationOpensAt`, `registrationClosesAt`), duplicate checks on `(eventId, userId)` & `EventRegistrationParticipant`, team-size `[teamSizeMin, teamSizeMax]`, active organizing-club checks for `CLUB_ONLY` team members, capacity (`CONFIRMED` / `PENDING` / `WAITLISTED`), and `requiresApproval`.
- **Abuse, Spam and Privacy Risks:**
  - **Capacity Squatting / Seat Exhaustion DoS:** Unauthenticated attackers can script dummy registrations to consume capped seats (`capacity`), blocking legitimate students.
  - **Duplicate Registration & Identity Spoofing:** Without login, someone can register multiple times using alias emails (`+tag`), different casing, or impersonate another student's `studentIdentifier` / email.
  - **Team Enumeration (`teamMemberIds`):** Passing existing `User` UUIDs publicly must be removed; otherwise callers could probe or attach arbitrary users without consent.
  - **Passcode (`checkInCode`) Enumeration & Resend Quota Drain:** Unauthenticated endpoints must never allow probing/looking up existing registrations by email or `checkInCode` (privacy leak), and must **never** auto-send Resend confirmation emails for unauthenticated submissions against the `80/day` limit!
  - **Privacy in Admin Exports:** `registrantEmail`, `registrantPhone`, `studentIdentifier`, and `answers` collected on public registrations remain sensitive PII; CSV formula sanitization (`buildCsvDocument`) and `ADMIN`/`CLUB_MEMBER` authorization on `GET /api/admin/registrations` & `/api/club/.../registrations` must remain strict.
- **Whether It Can Safely Become Public:**
  - **Yes for `visibility === "PUBLIC"` events** (the primary festival user journey).
  - **No for `CLUB_ONLY` events** (must continue requiring active organizing-club `CLUB_MEMBER` or `ADMIN` session).
  - **No for `DRAFT` / `CANCELLED` / `ARCHIVED` events** (strictly forbidden / `404`).
  - **`SELECTED_PARTICIPANTS` events** must require a valid scoped event access pass/invite (see Feature 4).
- **Recommended Implementation:**
  - Support public `POST /api/events/[id]/register` for published `PUBLIC` events (and scoped-pass holders for `SELECTED_PARTICIPANTS`; still require login + active membership for `CLUB_ONLY`).
  - Collect validated inline participant details in `publicRegisterEventSchema`:
    - Primary registrant: `registrantName` (2..120), `registrantEmail` (trimmed lowercased email; optionally configurable campus-domain restriction in `PlatformSetting`), optional `registrantPhone` (6..24), optional `studentIdentifier` (2..64, normalized uppercase), optional `department`, optional `yearOfStudy` (1..8), optional `teamName`, optional `answers` (`<= 8 KB`), and for team events (`teamSizeMax > 1`) inline `teamMembers: Array<{ name, email?, studentIdentifier? }>` validated strictly against `[teamSizeMin, teamSizeMax]`.
  - **Enforce Server-Side Uniqueness & Capacity Integrity:**
    - Keep `SELECT "id" FROM "Event" ... FOR UPDATE` row locking and capacity waitlisting intact.
    - Deduplicate cleanly per event via partial unique indexes on `LOWER(BTRIM(registrantEmail))` and `UPPER(BTRIM(studentIdentifier))` (ignoring `CANCELLED` / `REJECTED`), returning `409 Conflict` cleanly.
  - **Abuse Prevention:**
    - Enforce `assertSameOriginRequest` + DB rate limits keyed on `(ipHash / anonymous client cookie)` (e.g., max 5 registrations/hr/browser, max 10/hr/IP on NAT) + `(eventId, normalizedEmail)` cooldown + honeypot & signed form dwell-time token (or CAPTCHA toggle via `PlatformSetting` for high-demand limited-capacity events).
  - **Confirmation Pass Without Burning Email Quota:** Return the registration summary + `checkInCode` (`MAG-XXXX`) + status (`CONFIRMED` / `PENDING` / `WAITLISTED`) directly in the HTTP `201` response and render a printable pass receipt on `/events/[slug]` (never store/expose lookups afterward by public GET). Reserve Resend's `80/day` quota strictly for Admin invitations and manual event updates.
  - **Seamless Admin & Club Member Integration:**
    - Introduce a unified participant display helper in `event.service.ts`, `club-portal.service.ts`, `participation.service.ts`, `RegistrationsManager.tsx`, and check-in UIs resolving `reg.user ?? { name: reg.registrantName, email: reg.registrantEmail, studentIdentifier: reg.studentIdentifier, department: reg.department }`.
    - Update `ParticipationRecord` sync (`syncParticipationByClubMember`, `syncParticipationFromRegistrations`, `listParticipationForClubMember`) to link `registrationId` + snapshot fields when `reg.userId` is `null`, preserving Club Member check-in -> participation sync end-to-end without `STUDENT` logins!
- **Required Schema and Migration Changes:**
  - `EventRegistration`: make `userId String? @db.Uuid` (`onDelete: SetNull`), add `registrantName String`, `registrantEmail String`, `registrantPhone String?`, `studentIdentifier String?`, `department String?`, `yearOfStudy Int?`. Drop strict `@@unique([eventId, userId])` and replace with partial unique indexes:
    - `(eventId, userId) WHERE "userId" IS NOT NULL`
    - `(eventId, LOWER(BTRIM("registrantEmail"))) WHERE "status" NOT IN ('CANCELLED', 'REJECTED')`
    - `(eventId, UPPER(BTRIM("studentIdentifier"))) WHERE "studentIdentifier" IS NOT NULL AND "status" NOT IN ('CANCELLED', 'REJECTED')`
  - `EventRegistrationParticipant`: make `userId String? @db.Uuid` (`onDelete: SetNull`), add `participantName String`, `participantEmail String?`, `studentIdentifier String?`.
  - `ParticipationRecord`: make `userId String? @db.Uuid` (`onDelete: SetNull`), add `registrationId String? @db.Uuid` (FK to `EventRegistration`), `participantName String?`, `participantEmail String?`, `studentIdentifier String?`, and adjust unique partial indexes cleanly (`userId` vs `registrationId`).
  - Migration **must backfill** existing rows from `"User"` before applying `NOT NULL` on `registrantName`/`registrantEmail` (preserving 100% of existing registrations & participation records).
- **Tests That Must Be Added or Changed:**
  - **Update existing:** [`tests/integration/foundation.test.ts`](./tests/integration/foundation.test.ts#L220-L520), [`tests/integration/admin-portal.test.ts`](./tests/integration/admin-portal.test.ts#L166-L330), [`tests/integration/club-member-portal.test.ts`](./tests/integration/club-member-portal.test.ts), [`tests/integration/phase3-blocker-remediation.test.ts`](./tests/integration/phase3-blocker-remediation.test.ts), [`tests/security/authorization.test.ts`](./tests/security/authorization.test.ts), [`tests/e2e/club-member-portal.spec.ts`](./tests/e2e/club-member-portal.spec.ts) (all currently create/login a `STUDENT` account solely to register before check-in/sync/CSV tests).
  - **Add new:** Public `PUBLIC`-event registration (`CONFIRMED` / `PENDING` / `WAITLISTED`), concurrent `FOR UPDATE` capacity waitlisting for guest emails, duplicate email & student ID `409 Conflict` tests, `CLUB_ONLY` still rejecting guests (`403`), Club Member `MAG-XXXX` check-in & `syncParticipationByClubMember` with `userId: null`, Admin CSV formula injection neutralization on guest names, rate-limit `429` + E2E `/events/[slug]` registration + check-in flow.

---

### 3. Memories Submission

- **Current Authentication Requirement:**
  - Viewing featured/approved memories on `/` ([src/app/page.tsx](./src/app/page.tsx) -> `listPublicMemories` in [public-site.service.ts](./src/server/services/public-site.service.ts#L477-L516)) is **public / unauthenticated** and returns `title`, `story`, `yearOrTag`, public `mediaAssetId`, `altText` — exposing **no `author` details**.
  - Creating memories currently exists **only** for authenticated internal accounts:
    - `POST /api/club/submissions/memories` ([src/app/api/club/submissions/memories/route.ts](./src/app/api/club/submissions/memories/route.ts) -> `submitMemoryByClubMember` in [club-portal.service.ts](./src/server/services/club-portal.service.ts#L1726-L1794)): requires `CLUB_MEMBER` in active organizing club + `PERMISSIONS.MEMORIES_SUBMIT`; blocks `STUDENT` and non-member `ADMIN`.
    - `POST /api/admin/memories` ([src/app/api/admin/memories/route.ts](./src/app/api/admin/memories/route.ts) -> `createMemoryItem` in [community.service.ts](./src/server/services/community.service.ts#L299-L352)): requires `ADMIN` + `PERMISSIONS.MEMORIES_MODERATE`.
- **Database Identity Dependencies:**
  - `MemoryItem` ([prisma/schema.prisma](./prisma/schema.prisma#L712-L731)): `authorId String @db.Uuid` (non-nullable FK to `User`, `onDelete: Cascade`).
  - `listMemoriesAdmin` ([community.service.ts](./src/server/services/community.service.ts#L293)) selects `author: { select: { id, name, email } }` and [`MemoriesManager.tsx`](./src/components/admin/MemoriesManager.tsx#L224) renders `By {row.author.name}` (directly dereferencing non-null `row.author`).
  - Unlike `UnsentLetter`, `MemoryItem` does **not** currently store `submissionIpHash`.
- **Existing Authorization Checks:**
  - `submitMemoryByClubMember` enforces `requireOrganizingClubMember` + `PERMISSIONS.MEMORIES_SUBMIT`, hardcodes `moderationStatus: "PENDING"` and `isFeatured: false`, and verifies `mediaAsset.isPublic === true && deletedAt === null`.
  - Admin CRUD (`/api/admin/memories`, `/api/admin/memories/[id]`) requires `PERMISSIONS.MEMORIES_MODERATE`.
  - Public photo uploads (`POST /api/media`) are strictly `ADMIN`-only (`GALLERY_PERMISSION_REMEDIATION_AUDIT.md`).
- **Abuse, Spam and Privacy Risks:**
  - **Unauthorized Media Upload Vector:** If public memory submissions were allowed to upload images or attach arbitrary `mediaAssetId` UUIDs, unauthenticated users could bypass Admin-only photo control or probe/link non-public `MediaAsset` records.
  - **Queue Flooding, Spam & Impersonation:** Bots or trolls flooding `PENDING` stories (currently up to 5000 chars in admin schema), falsely attributing stories to real students/faculty (`submitterName`), or posting PII/harassment.
  - **Missing IP Hash Traceability & UI Crash Risk:** Without adding `submissionIpHash` and null-safe `author` handling in `MemoriesManager.tsx`, guest moderation lacks abuse correlation and triggers client runtime errors on `row.author.name`.
  - **Consequences of Removing Author Identity / Weakening Moderation:**
    - **If `MemoryItem.authorId` were dropped completely:** Existing Club Member and Admin memory provenance and `/member/submissions` `"My Memory Submissions"` tracking (`where: { authorId: actor.id }`) would break completely.
    - **If public memory submission bypassed `PENDING` moderation:** Unvetted defamation, spam, or inappropriate text would publish immediately on `/` homepage. **Mandatory `PENDING` default + text-only restriction MUST stay.**
- **Whether It Can Safely Become Public:**
  - **Yes — safely convertible to public *text-only* submission**, preserving `/member/submissions` and `/admin/memories` untouched for authenticated Club Members & Admins, keeping `authorId` nullable (not removed), prohibiting `mediaAssetId` uploads/references from unauthenticated callers, and keeping strict `PENDING` Admin moderation.
- **Recommended Implementation:**
  - Add a public read/write endpoint pair `GET /api/memories` (`listPublicMemories`) + `POST /api/memories` (`submitPublicMemory`), plus a moderated public memory submission form section (text-only, e.g., title 3..120, story 15..2000, optional `yearOrTag` <=40, optional display attribution / optional private email).
  - **Strictly disallow file uploads & `mediaAssetId` on `POST /api/memories`** (`mediaAssetId` rejected or forced `null` for public callers); Admins can still attach an approved public photo in `/admin/memories` during moderation if desired.
  - Hardcode `moderationStatus: "PENDING"` and `isFeatured: false`.
  - Enforce `assertSameOriginRequest` + honeypot + dwell-time form token + `enforceRateLimit` (IP + client cookie + global daily `PENDING` cap) + `submissionIpHash` + duplicate `contentHash`.
  - Keep `authorId` populated for authenticated `CLUB_MEMBER` (`/api/club/submissions/memories` untouched!) and `ADMIN` (`/api/admin/memories` untouched!).
  - Update `listMemoriesAdmin` and [`MemoriesManager.tsx`](./src/components/admin/MemoriesManager.tsx) to handle `author: null` safely (`row.author?.name ?? row.submitterName ?? "Public Visitor"`), keeping optional submitter contact private to Admin moderation only.
- **Required Schema and Migration Changes:**
  - `MemoryItem`: make `authorId String? @db.Uuid` (`onDelete: SetNull`), add `submitterName String?`, `submitterContact String?`, `submissionIpHash String?`, `contentHash String?`, `submissionSource String @default("PUBLIC")`, and index `[moderationStatus, createdAt]`.
  - Non-destructive migration altering `authorId` nullability while keeping all existing `MemoryItem.authorId` FKs intact.
- **Tests That Must Be Added or Changed:**
  - **Preserve existing:** Keep `club-member-portal.test.ts`, `club-portal-security.test.ts`, `club-member-portal.spec.ts`, and `GALLERY_PERMISSION_REMEDIATION_AUDIT.md` tests (`POST /api/media` -> `403` for non-admin, Club Member memory submission -> `PENDING`).
  - **Add new:** Public `POST /api/memories` creates `PENDING` text-only item; attempts to supply `moderationStatus: "APPROVED"`, `isFeatured: true`, or `mediaAssetId` rejected (`400`); rate-limit `429` & duplicate `contentHash` protection; Admin approval publishes onto `/` & `GET /api/memories` with zero `authorId` / `submissionIpHash` / `submitterContact` leakage; `MemoriesManager` / `listMemoriesAdmin` renders mixed Club-authored & Public-visitor rows safely.

---

### 4. Selected-Participant Event Access (`EventVisibility.SELECTED_PARTICIPANTS`)

- **Current Authentication Requirement:**
  - Requires authenticated `User` login (`status === "ACTIVE"`): `canAccessEvent` ([policy.ts](./src/lib/permissions/policy.ts#L163-L165)) checks `event.audienceUserIds?.includes(user.id)` (alongside `ADMIN`, `EVENTS_READ_ALL`, owner, and active `EventAssignment`).
  - Public endpoints/pages (`GET /api/events`, `GET /api/events/[id]`, `/events`, `/events/[slug]`) filter out `SELECTED_PARTICIPANTS` events for anonymous visitors and return `404` (`NotFoundError`), while `POST /api/events/[id]/register` throws `403`.
  - Admin configures allowed users in [`EventsManager.tsx`](./src/components/admin/EventsManager.tsx#L651-L677) from `listUsers(user)` (`selectedParticipantIds: uuid[]`) on `/admin/events`.
- **Database Identity Dependencies:**
  - `EventAudienceParticipant` ([prisma/schema.prisma](./prisma/schema.prisma#L517-L530)): `(eventId, userId)` with non-nullable `userId String @db.Uuid`.
  - Without general `STUDENT` accounts, `listUsers` only contains `ADMIN` and `CLUB_MEMBER` accounts, leaving no `User` IDs to grant access to shortlisted external students/finalists.
- **Existing Authorization Checks:**
  - Fail-closed `404` hiding of event existence, banner media, linked `ScheduleItem` slots, and linked `GalleryItem` photos from unauthenticated guests and unselected users (`canAccessEvent`, `listPublicEventsDirectory`, `getPublicEventBySlug`).
  - Admin validation in `createEvent` / `updateEvent` ([event.service.ts](./src/server/services/event.service.ts#L166-L179,L807-L880)) verifies all `selectedParticipantIds` exist in `User`.
- **Abuse, Spam and Privacy Risks:**
  - **Opening `SELECTED_PARTICIPANTS` to public defeats its confidentiality purpose** (finalist-only briefs, private campus showcases, or VIP slots would become public).
  - **Shared static passcodes / guessable links:** A single weak shared code (`"SANTA26"`) per event can be brute-forced or shared publicly, breaking exclusivity; distinguishing `"403 Wrong code"` vs `"404 Not found"` leaks whether an invite-only slug exists.
  - **Cross-event session privilege leakage:** Any invite redemption cookie must strictly authorize **only the target `eventId`**, never `/admin`, `/member`, `/account`, or other restricted events!
- **Whether It Can Safely Become Public:**
  - **No** — by specification, `SELECTED_PARTICIPANTS` is an **invited/shortlisted exclusive audience**. It must **not** become freely open to all public visitors.
  - However, **it does NOT require `/login` or general `STUDENT` accounts** to remain functional! Two clean design options exist:
    - **Recommended Option A (Preserves True Invite-Only External Access Without `/login`):** **Event-Scoped Invite Token Pass** (`EventAudienceInvite`). Admins add participant emails/names (and optionally select internal `CLUB_MEMBER`/`ADMIN` users via existing `EventAudienceParticipant`), generating high-entropy per-invitee HMAC-hashed single/bounded-use invite links (`/events/[slug]` + one-click `/events/[slug]?invite=...` -> POST redemption validating token & optional email confirmation -> sets signed `HttpOnly` `SameSite=Lax` cookie scoped exclusively to `{ eventId, inviteId }`!). Invitee views & registers for *only that event* without any `User` account or `/login` session. *(Note: sending invite emails would draw from the shared `80/day` Resend quota if toggled on, so copyable invite links + manual/quota-checked send must be explicit.)*
    - **Option B (Simplest Scope Reduction — Requires Explicit Confirmation):** Restrict `SELECTED_PARTICIPANTS` strictly to internal `CLUB_MEMBER`/`ADMIN` users (if finalist events are handled publicly via `visibility = "PUBLIC"` + `requiresApproval = true`, where anyone applies and Admins approve shortlisted entrants).
- **Recommended Implementation (Option A):**
  - Keep `canAccessEvent` fail-closed `404` when neither logged-in portal `User` nor valid scoped event-pass cookie authorizes that `eventId`.
  - Add server-side scoped event-pass verification helper (`getScopedEventAccessIdsFromCookies()`), signed with `INVITATION_HMAC_SECRET` / `SESSION_SECRET` (`HMAC-SHA256`), short TTL (e.g., until `event.endsAt` or 7 days), binding `{ eventId, inviteId, exp }` — **zero `User` session minted**, **zero access outside that single `eventId`**.
  - On `/events/[slug]` or `/api/events/[id]/access`: enforce strict per-IP/per-event rate limits (`enforceRateLimit`), constant-time token comparison, revocation support, and identical `404` / generic invalid-pass behavior on missing/unauthorized slugs.
  - Update [`EventsManager.tsx`](./src/components/admin/EventsManager.tsx) for `SELECTED_PARTICIPANTS` so Admins can invite external participants (email/name list, generate copyable pass links / Resend-quota-aware send, revoke pass) in addition to or instead of internal `User` selection.
- **Required Schema and Migration Changes:**
  - Option A: Add `EventAudienceInvite` model (`id`, `eventId` FK `Cascade`, `email`, `participantName`, `studentIdentifier?`, `tokenHash @unique`, `redeemedAt?`, `revokedAt?`, `expiresAt`, `grantedById` FK, `createdAt`) with `[eventId, email]` unique/index. Keep existing `EventAudienceParticipant` intact for internal `ADMIN`/`CLUB_MEMBER` users without breaking migrations.
  - Option B: No schema migration required immediately.
- **Tests That Must Be Added or Changed:**
  - **Update existing:** [`tests/security/authorization.test.ts`](./tests/security/authorization.test.ts#L404-L443) & [`tests/integration/admin-portal.test.ts`](./tests/integration/admin-portal.test.ts#L171-L260) (replace `studentA`/`studentB` login checks for `SELECTED_PARTICIPANTS` with scoped invite pass vs uninvited anonymous/wrong-event checks, alongside `CLUB_MEMBER` check); keep [`tests/unit/permissions.test.ts`](./tests/unit/permissions.test.ts#L130-L142) or update `canAccessEvent` signature if extended for scoped invite IDs.
  - **Add new:** Scoped token issuance, HMAC verification, single-event boundary enforcement (Event A pass gets `404` on Event B), revoked/expired pass rejection, brute-force `429` rate limit, public `POST /api/events/[id]/register` authorized by valid scoped pass without login.

---

### 5. `STUDENT` Role and Permissions

- **Current Authentication Requirement & Surface:**
  - Enum `RoleKey.STUDENT` ([prisma/schema.prisma](./prisma/schema.prisma#L20-L24)), seeded by [`syncSystemRolesAndPermissions`](./src/server/services/rbac-bootstrap.ts) from [`catalog.ts`](./src/lib/permissions/catalog.ts#L105-L132).
  - `DEFAULT_ROLE_PERMISSIONS.STUDENT` grants 4 permissions:
    - `REGISTRATIONS_CREATE_OWN`
    - `LETTERS_SUBMIT`
    - `MEMORIES_SUBMIT`
    - `TREASURE_HUNT_PARTICIPATE`
  - **Gaps Still Active in Codebase:**
    1. `POST /api/auth/login` (`loginWithPassword` in [`auth.service.ts`](./src/server/services/auth.service.ts)) & `getAuthContextFromToken` ([`session.ts`](./src/lib/auth/session.ts)) still allow `STUDENT`-only accounts to authenticate and hold sessions.
    2. `POST /api/admin/invitations` (`invitableRoleSchema` in [`schemas.ts`](./src/lib/validation/schemas.ts#L24)) and [`AdminInvitePanel.tsx`](./src/components/admin/AdminInvitePanel.tsx#L26,L149-L159) still accept and default to `"STUDENT"`.
    3. `PATCH /api/admin/users/[id]/roles` ([`schemas.ts`](./src/lib/validation/schemas.ts#L23)) and [`RolesPermissionsManager.tsx`](./src/components/admin/RolesPermissionsManager.tsx) expose `"STUDENT"` role assignment.
    4. `/account` ([`src/app/account/page.tsx`](./src/app/account/page.tsx)) and `GET /api/users/[id]` still work for logged-in `STUDENT` sessions.
    5. **Secondary `STUDENT` References Across Other Modules:**
       - `AnnouncementAudience.STUDENTS` ([`schema.prisma`](./prisma/schema.prisma#L118), [`AnnouncementsManager.tsx`](./src/components/admin/AnnouncementsManager.tsx#L201)): currently unreadable on any UI/public route (`listPublicAnnouncements` filters `PUBLIC` only; `listInternalAnnouncementsForClubMember` filters `["CLUB_MEMBERS", "ALL_INTERNAL", "PUBLIC"]`) — dead audience bucket!
       - `TreasureHuntParticipant.userId` & `TreasureHuntTeam.captainUserId` ([`schema.prisma`](./prisma/schema.prisma#L801-L830)) + `PERMISSIONS.TREASURE_HUNT_PARTICIPATE`: Treasure Hunt currently has Admin clue/verification management (`/admin/treasure-hunt`), with no public/student submission UI built yet.
       - `SecretSantaParticipant`: **Already isolated strictly to active organizing-club `ClubMembership`** ([`secret-santa.service.ts`](./src/server/services/secret-santa.service.ts#L133-L145)); **does NOT depend on `STUDENT` accounts**.
- **Database Identity Dependencies:**
  - `Role` (`key = 'STUDENT'`), `UserRole` links, `RolePermission` rows, `Invitation` rows pointing to `STUDENT`, `Session` rows for active `STUDENT` users, plus historical FK chains on `EventRegistration`, `ParticipationRecord`, `UnsentLetter`, `MemoryItem`, `EventAudienceParticipant`, `TreasureHuntParticipant`, and `AuditLog`.
- **Existing Authorization Checks:**
  - No `POST /api/auth/login` role check exists today; authorization checks use `PERMISSIONS.*` (`policy.ts`), which fails on `STUDENT` for `/admin/*` and `/member/*` (`403` / `Access denied`), while still permitting `LETTERS_SUBMIT`, `REGISTRATIONS_CREATE_OWN`, `MEMORIES_SUBMIT`, and `TREASURE_HUNT_PARTICIPATE`.
- **Abuse, Spam and Privacy Risks:**
  - **Shadow Login Portal Risk:** Allowing `STUDENT` authentication at `POST /api/auth/login` violates the requirement (*"Only ADMIN and CLUB_MEMBER accounts should authenticate through the normal application login"*). Leftover or freshly created `STUDENT` credentials stay valid for authenticated session abuse on `/account` or API endpoints.
  - **Premature Deletion Risk:** Dropping the `STUDENT` enum or deleting legacy `STUDENT` `User` rows *before* converting Features 1–4 & `ParticipationRecord` would cascade-delete historical audit/attendance data or break queries.
- **Whether It Can Safely Be Retired:**
  - **Yes — retire from login, invitations, and active role permissions**, while handling database history safely in a two-stage strategy.
- **Recommended Implementation:**
  - **Stage 1 (Access & Onboarding Hardening — Recommended Immediately With Features 1–4):**
    1. Enforce portal login allowlist in `loginWithPassword` ([auth.service.ts](./src/server/services/auth.service.ts)) **and** session validation in `getAuthContextFromToken` ([session.ts](./src/lib/auth/session.ts)): require `roles.includes("ADMIN") || roles.includes("CLUB_MEMBER")`; reject `STUDENT`-only authentication (`403 Forbidden`, `"Portal sign-in is restricted to Admin and Club Member accounts"`) and record an `auth.login_blocked` audit event. Keep `User.studentIdentifier`, `department`, `yearOfStudy` fields intact because `CLUB_MEMBER`s are often students too!
    2. Restrict `invitableRoleSchema` ([schemas.ts](./src/lib/validation/schemas.ts)) and [`AdminInvitePanel.tsx`](./src/components/admin/AdminInvitePanel.tsx) to **`["CLUB_MEMBER", "ADMIN"]`** (defaulting `AdminInvitePanel` to `"CLUB_MEMBER"`, removing `"Student"` radio option).
    3. Empty `DEFAULT_ROLE_PERMISSIONS.STUDENT = []` in [`catalog.ts`](./src/lib/permissions/catalog.ts) and sync via `syncSystemRolesAndPermissions` ([rbac-bootstrap.ts](./src/server/services/rbac-bootstrap.ts)) so stale `STUDENT` `RolePermission` rows are pruned cleanly (same safe pattern used in `20261126234500_admin_only_gallery_media_permissions`).
    4. Deprecate `AnnouncementAudience.STUDENTS` in [`AnnouncementsManager.tsx`](./src/components/admin/AnnouncementsManager.tsx) / `createAnnouncementSchema` (map or guide Admins to `"PUBLIC"` for festival notices and `"CLUB_MEMBERS"`/`"ALL_INTERNAL"` for crew notices).
    5. Address `TREASURE_HUNT_PARTICIPATE`: if student Treasure Hunt gameplay is built in Phase 5, base it on team/passcode participation (`TreasureHuntTeam` join code + anonymous participant handle or registration code) rather than `User` login!
  - **Stage 2 (Optional Later Schema Cleanup):** Only after Features 1–4 + Treasure Hunt no longer reference `STUDENT` users, optionally run a data migration + PostgreSQL enum replacement removing `STUDENT` from `RoleKey` (or retain as archived enum with zero permissions & zero login). Keeping it non-login archived first is zero-downtime and preserves referential history.
- **Required Schema and Migration Changes:**
  - Non-destructive migration for Stage 1:
    - Revoke all active `Session` rows belonging to users who hold neither `"ADMIN"` nor `"CLUB_MEMBER"` roles.
    - Expire/revoke `PENDING` `Invitation` rows targeting `Role.key = 'STUDENT'`.
    - Delete `RolePermission` rows for `Role.key = 'STUDENT'`.
    - *(Stage 2 only, if full enum removal is explicitly desired)*: migrate any remaining `UserRole(STUDENT)` rows -> recreate `RoleKey` & `AnnouncementAudience` enums without `STUDENT`/`STUDENTS`.
- **Tests That Must Be Added or Changed:**
  - **Update existing (high surface area — 20+ test files reference `STUDENT` as test actor):** [`tests/unit/permissions.test.ts`](./tests/unit/permissions.test.ts), [`tests/unit/validation.test.ts`](./tests/unit/validation.test.ts), [`tests/unit/club-portal.test.ts`](./tests/unit/club-portal.test.ts), [`tests/integration/foundation.test.ts`](./tests/integration/foundation.test.ts), [`tests/security/authorization.test.ts`](./tests/security/authorization.test.ts), [`tests/integration/admin-portal.test.ts`](./tests/integration/admin-portal.test.ts), [`tests/integration/club-member-portal.test.ts`](./tests/integration/club-member-portal.test.ts), [`tests/integration/phase3-blocker-remediation.test.ts`](./tests/integration/phase3-blocker-remediation.test.ts), [`tests/integration/resend-email.test.ts`](./tests/integration/resend-email.test.ts), [`tests/security/admin-phase2-security.test.ts`](./tests/security/admin-phase2-security.test.ts), [`tests/security/phase3-qa-matrix.test.ts`](./tests/security/phase3-qa-matrix.test.ts), [`tests/e2e/foundation.spec.ts`](./tests/e2e/foundation.spec.ts), [`tests/e2e/phase3-qa-accessibility.spec.ts`](./tests/e2e/phase3-qa-accessibility.spec.ts), [`tests/e2e/phase3-blocker-remediation.spec.ts`](./tests/e2e/phase3-blocker-remediation.spec.ts).
  - **Add new:** Positive rejection tests proving `POST /api/auth/login` returns `403` for `STUDENT`-only user; `getAuthContextFromToken` rejects existing `STUDENT`-only token; `POST /api/admin/invitations` rejects `roleKey: "STUDENT"` with `400`; `PATCH /api/admin/users/[id]/roles` behavior (reject assigning `STUDENT` once retired); dual-role user holding `CLUB_MEMBER` + legacy `STUDENT` still logs in cleanly as `CLUB_MEMBER`.

---

### 6. Admin Student-Management Functionality

- **Current Authentication & Implementation:**
  - Route: `/admin/students` ([src/app/admin/students/page.tsx](./src/app/admin/students/page.tsx)), Sidebar label `"Students & Invites"` ([AdminShell.tsx](./src/components/admin/AdminShell.tsx#L25)), Dashboard card `"Active Students"` ([AdminDashboardClient.tsx](./src/components/admin/AdminDashboardClient.tsx#L79-L84) + [admin-dashboard.service.ts](./src/server/services/admin-dashboard.service.ts#L38-L43)).
  - APIs: `GET /api/admin/students` ([src/app/api/admin/students/route.ts](./src/app/api/admin/students/route.ts) -> `listStudentsForAdmin` in [user.service.ts](./src/server/services/user.service.ts#L264-L353)) and `PATCH /api/admin/students/[id]` ([src/app/api/admin/students/[id]/route.ts](./src/app/api/admin/students/%5Bid%5D/route.ts) -> `adminUpdateUserProfile`).
  - UI Component [`StudentsManager.tsx`](./src/components/admin/StudentsManager.tsx): combines **3 distinct Admin workflows on one page**:
    1. `<AdminInvitePanel />` (creating `STUDENT` or `CLUB_MEMBER` invitations).
    2. `"Students"` table (users with `Role.key = "STUDENT"` — edit profile, suspend/reactivate, registration/participation counts).
    3. `"Issued Onboarding Invitations"` table (all invitations across `CLUB_MEMBER`, `ADMIN`, `STUDENT` — Resend/Retry Resend email & Revoke).
- **Database Identity Dependencies:**
  - `listStudentsForAdmin` filters `User` strictly by `userRoles: { some: { role: { key: "STUDENT" } } }`. Once `STUDENT` accounts are no longer created, that table remains permanently empty (except legacy accounts), **even while `/admin/students` is still the active home of ALL Admin & Club Member onboarding invitations (`createInvitation`, `resend`, `revoke`)**!
  - Meanwhile, real student event participants live in `EventRegistration` & `ParticipationRecord`, and `AdminParticipationPage` ([src/app/admin/participation/page.tsx](./src/app/admin/participation/page.tsx)) still pulls `listUsers(user)` to record manual attendance.
- **Existing Authorization Checks:**
  - Protected by `getAdminPageUser()` (`ADMIN` role) and API permissions: `USERS_READ`, `USERS_UPDATE`, `USERS_SUSPEND`, `INVITATIONS_CREATE`, `INVITATIONS_READ`, `INVITATIONS_REVOKE`. All profile updates and account suspensions are audit-logged (`user.profile_updated`, `user.suspended`, `user.reactivated`, plus session revocation on suspend).
- **Abuse, Spam and Privacy Risks:**
  - Keeping `"Students & Invites"` wired to `Role.key = "STUDENT"` causes operational mismatch (Admins try inviting general students instead of directing them to public pages/registration).
  - Switching participant views to `EventRegistration` data still requires strict `ADMIN`-only PII gating (`PERMISSIONS.USERS_READ` / `PERMISSIONS.REGISTRATIONS_READ`), audit logging, and CSV formula sanitization (`buildCsvDocument`) because `EventRegistration` will contain emails, student IDs, departments, and phone numbers.
- **Whether It Can Safely Become Public / How It Should Change:**
  - Remains **strictly `ADMIN`-only** (never public). Should be cleanly **repurposed rather than deleted** so `CLUB_MEMBER` / `ADMIN` invitation management isn't lost!
- **Recommended Implementation:**
  1. **Reframe `/admin/students` -> `"Accounts & Invites"`** (keep `/admin/students` working or redirect cleanly if moving to `/admin/invitations` so existing navigation/tests don't silently break, with clear title `"Portal Accounts & Onboarding Invitations"`):
     - `<AdminInvitePanel />`: allow inviting **`CLUB_MEMBER`** and **`ADMIN`** only (`ADMIN` invite still gated by `ADMIN + ROLES_MANAGE`), removing the `"Student"` radio button.
     - Table 1 (**Portal Accounts**): manage `CLUB_MEMBER` & `ADMIN` (plus read-only legacy `STUDENT` accounts if any exist — edit name/studentIdentifier/department/phone, suspend/reactivate), alongside `<Link>` to `/admin/club-members`.
     - Table 2 (**Issued Onboarding Invitations**): preserve full Resend delivery status, retry/resend, and revoke table cleanly.
  2. **Preserve Student Operational Visibility via Registrations & Participation:**
     - Keep `/admin/registrations` (`RegistrationsManager.tsx`) and `/admin/participation` (`ParticipationManager.tsx`) as the primary student/attendee directories, updated to read public registrant details (`registrantName`, `registrantEmail`, `studentIdentifier`, `department`) in addition to linked `User` records.
  3. **Update Admin Dashboard Metrics ([`admin-dashboard.service.ts`](./src/server/services/admin-dashboard.service.ts) & [`AdminDashboardClient.tsx`](./src/components/admin/AdminDashboardClient.tsx)):** Replace `"Active Students"` (`UserRole = STUDENT` count) with `"Portal Accounts"` (or `"Registered Participants"` linking to `/admin/registrations` alongside `"Pending Invitations"` linking to `/admin/students`).
- **Required Schema and Migration Changes:**
  - No schema changes required specifically for `/admin/students` beyond the `EventRegistration` & `ParticipationRecord` guest-field additions described in Feature 2 (and Stage 1 `STUDENT` invite cleanup in Feature 5).
- **Tests That Must Be Added or Changed:**
  - **Update existing:** [`tests/integration/admin-portal.test.ts`](./tests/integration/admin-portal.test.ts#L331-L362), [`tests/e2e/admin-portal.spec.ts`](./tests/e2e/admin-portal.spec.ts), [`tests/e2e/foundation.spec.ts`](./tests/e2e/foundation.spec.ts), [`tests/e2e/phase3-blocker-remediation.spec.ts`](./tests/e2e/phase3-blocker-remediation.spec.ts) (update assertions expecting `"Student"` radio in `AdminInvitePanel` or `students` list count of `STUDENT`-role test fixtures).
  - **Add new:** Verify `AdminInvitePanel` & `/admin/students` invite, resend, revoke, suspend, and profile edit flows work for `CLUB_MEMBER` / `ADMIN` accounts; verify `POST /api/admin/invitations` rejects `STUDENT`; verify dashboard metrics display accurate non-zero portal/participant counts without `STUDENT` signups.

---

## Safeguard Preservation Guarantee (Why Key Controls Must Not Be Weakened)

1. **Preserve `authorId` Columns (Make Nullable via `SetNull`, Never Drop):**
   - Dropping `UnsentLetter.authorId` or `MemoryItem.authorId` would destroy provenance for historical submissions, break Club Member `"My Memory Submissions"` (`authorId = actor.id`), and prevent traceability when an `ADMIN` or `CLUB_MEMBER` submits content internally. Making `authorId` nullable (`String? @db.Uuid`) supports public visitors seamlessly while retaining attribution whenever an authenticated internal user creates content.
2. **Never Bypass `PENDING` Moderation on Public Community Content:**
   - Unauthenticated `POST /api/letters` and `POST /api/memories` must **always** hardcode `moderationStatus: "PENDING"` and `isFeatured: false` server-side. Public queries (`listPublicApprovedLetters`, `listPublicMemories`) must continue requiring `moderationStatus === "APPROVED"` and excluding private columns (`authorId`, `submissionIpHash`, `moderationNotes`, private submitter contact).
3. **Keep `POST /api/media` Strictly `ADMIN`-Only:**
   - Public Memories submission must be **text-only** (`mediaAssetId` disallowed on public API). Arbitrary anonymous image/file uploads introduce malware, NSFW, EXIF-PII, and disk-exhaustion risks that violate our approved Admin-only media rule ([`GALLERY_PERMISSION_REMEDIATION_AUDIT.md`](./GALLERY_PERMISSION_REMEDIATION_AUDIT.md)).
4. **Do Not Rely on Client-Supplied `X-Forwarded-For` Headers When `TRUST_PROXY=false`:**
   - Retain `getClientIp()`'s `TRUST_PROXY` guard and layer public rate limits with signed anonymous client cookies, short-lived signed challenge tokens + honeypot, duplicate `contentHash` checks, and `PENDING` queue caps.
5. **Protect the `80/day` Resend Quota:**
   - Public event registrations must return confirmation details & `checkInCode` (`MAG-XXXX`) directly in the browser receipt rather than emitting automated Resend emails on unauthenticated form submits.

---

## Recommended Implementation Sequence (Awaiting User Approval)

Upon explicit approval of this review, execution should proceed in the following ordered remediation batch prior to (or as the opening gate of) **Phase 5**:

1. **Confirm Open Design Decisions (Quick Sign-Off Required Before Edits):**
   - **Decision A (`SELECTED_PARTICIPANTS` events):** Choose **Option A** (keep `SELECTED_PARTICIPANTS` via login-free scoped event invite token + single-event `HttpOnly` pass cookie) vs. **Option B** (use `PUBLIC` + `requiresApproval: true` for external finalist events, keeping `SELECTED_PARTICIPANTS` for internal `CLUB_MEMBER`/`ADMIN` only).
   - **Decision B (Event Registration Policy):** Confirm whether public event registration should accept any valid email or validate an optional/enforced campus email domain / optional CAPTCHA setting, and confirm in-browser printable pass receipt (`MAG-XXXX`) without auto-sending Resend emails.
   - **Decision C (`MemoryItem` Public Attribution):** Confirm whether approved public memories on `/` should stay anonymous-by-title (`Community Memory · 2026`, current UI) or display an Admin-reviewed optional `submitterName`.
   - **Decision D (Legacy `STUDENT` Role Lifecycle):** Confirm **Stage 1 non-destructive retirement** (block `STUDENT`-only login + `STUDENT` invites, revoke legacy sessions, clear `DEFAULT_ROLE_PERMISSIONS.STUDENT = []`, retain `RoleKey.STUDENT` enum non-destructively for historical FK safety) vs. full PostgreSQL enum removal.
2. **Migration & Backend Core Update:** Apply additive/non-destructive Prisma migration (`UnsentLetter`, `MemoryItem`, `EventRegistration`, `EventRegistrationParticipant`, `ParticipationRecord`, optional `EventAudienceInvite`, plus session/invitation/permission cleanup for `STUDENT`).
3. **Auth, RBAC & Public Endpoints:** Lock `/api/auth/login` & sessions strictly to `ADMIN` / `CLUB_MEMBER`, remove `STUDENT` from invitations UI/schemas, enable rate-limited/moderated public Unsent Letters, text-only Memories, and Event Registration + updated organizer check-in/participation sync, and repurpose `/admin/students` UI -> `"Accounts & Invites"`.
4. **Test Suite Modernization & Verification:** Update all affected unit, integration, security, and Playwright E2E suites cleanly, add comprehensive public-abuse/rate-limit/moderation/check-in coverage, and run `lint`, `typecheck`, `vitest`, `playwright`, and `next build`.

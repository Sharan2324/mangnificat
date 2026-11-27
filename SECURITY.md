# Magnificate — Security Architecture & Controls

**Phase:** Phase 2 — Complete Admin Portal  

---

## 1. Authentication Controls

- **No Public Self-Registration:** There is no public signup endpoint or UI. Every account is created either via explicit development seeding (`SEED_ADMIN_*`) or through an administrator-issued, single-use, expiring `Invitation`.
- **Password Hashing:** Node.js `crypto.scrypt` (`N=16384, r=8, p=1`, 16-byte per-password salt, 64-byte derived key) verified with `crypto.timingSafeEqual`.
- **Opaque Session Cookies:** `Session` tokens are 32-byte `crypto.randomBytes` values; only their HMAC-SHA256 digest (`hashSecretToken(..., "session")`) is stored in PostgreSQL. Cookies are set with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `NODE_ENV=production` and `APP_URL` uses `https://`.
- **Immediate Session Invalidations:** Logging out revokes the session row (`revokedAt`), and suspending a user (`User.status = SUSPENDED`) immediately revokes all active sessions for that account.
- **Invitation Token Safety:** Only HMAC-SHA256 digests (`hashSecretToken(..., "invitation")`) are persisted. Invitations enforce single-use via an atomic conditional update inside `prisma.$transaction`, expiration checks, and revocation. Role assignment is derived exclusively from the stored `Invitation.roleId`; client-supplied role fields are ignored.

---

## 2. Authorization & Privilege Escalation Controls

- **Server-Side Enforcement:** Every protected API handler and Server Component verifies the session cookie on the server (`requireAuthenticatedUser()`) and checks permissions/roles (`requirePermission`, `requireRole`) via PostgreSQL-backed RBAC.
- **Horizontal Escalation (IDOR) Prevention:** User resource routes (`GET /api/users/[id]`) verify `canAccessUserResource(actor, targetId, PERMISSIONS.USERS_READ)`. Event registration management verifies `canManageAssignedEvent(actor, eventId, "registrations")`.
- **Vertical Escalation Prevention:** Students and Club Members cannot modify roles, invite admins, approve letters, or view audit logs (`403 Forbidden`). Administrators cannot remove their own `ADMIN` role or self-suspend.
- **Anonymous Public Letter Boundary:** `GET /api/letters` uses explicit column selection (`id`, `recipientLabel`, `title`, `body`, `moodTag`, `publishedAt`) and never queries or serializes `authorId`, author details, or moderation notes. Admin moderation views (`GET /api/admin/letters` and `/admin/letters`) write `AuditLog` entries whenever author identities are accessed.
- **Secret Santa & Treasure Hunt Secrets:** `SecretSantaCampaign` is strictly scoped by `clubId` FK (`@@unique([clubId, year])`). Non-admin coordinators are restricted to clubs permitted by `canAdministerClubSecretSanta()` (`SECRET_SANTA_MANAGE` permission + active `ClubMembership` in `clubId` as `REPRESENTATIVE`, `ORGANIZING_TEAM`, or delegated Secret Santa responsibility -> `403 Forbidden` across clubs), while `ADMIN` retains platform-wide oversight. Participant enrollment and pre-matching verify active `ClubMembership` in the owning club. Matching runs inside `prisma.$transaction` using `crypto.randomInt`-backed Sattolo derangements (zero self-matches). Admin pairing inspection (`GET /api/admin/secret-santa/[id]/pairs`) logs `secret_santa.pairs_inspected`, and participant assignment helpers (`getMySecretSantaAssignment`, `getSecretSantaAssignmentForParticipant`) enforce `actor.id` equality and reject manipulated `participantId` IDOR queries with `403 Forbidden`. Treasure Hunt clues hash answers with `hashSecretToken(..., "clue")` (`HMAC-SHA256`), and Admin DTOs omit `answerHash`, `joinCodeHash`, and `submittedHash`.
- **CSV Formula Injection Neutralization:** `GET /api/admin/registrations/export` neutralizes leading `=`, `+`, `-`, `@`, tab, and carriage return characters (`sanitizeCsvCell`) and sets `X-Content-Type-Options: nosniff` + `Cache-Control: no-store`.
- **Event Visibility Isolation:** `DRAFT`, `CLUB_ONLY`, and `SELECTED_PARTICIPANTS` events are filtered server-side by `canAccessEvent` and return `404 Not Found` (or `403` on unauthorized registration) to unpermitted callers.

---

## 3. CSRF, Headers & Input Validation

- **Same-Origin CSRF Enforcement:** `assertSameOriginRequest()` validates Fetch Metadata (`Sec-Fetch-Site`), rejects `Origin: null` and untrusted `X-Forwarded-Host` spoofing unless `TRUST_PROXY=true`, and rejects cross-origin `Origin`/`Referer` and simple form/multipart posts without explicit fetch headers.
- **Trusted Proxy IP Boundary:** `getClientIp()` ignores `X-Forwarded-For` and `X-Real-IP` unless `TRUST_PROXY=true`, preventing attackers from bypassing rate limits with spoofed headers.
- **Constant-Time Auth Timing:** Unknown-account logins execute a dummy `scrypt` verification to prevent email-enumeration timing leaks.
- **HTTP Security Headers (`next.config.ts`):** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, and a strict `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`).
- **Validation & SQL Injection Defense:** All inputs are validated via Zod schemas (`src/lib/validation/schemas.ts`) and persisted exclusively via parameterized Prisma queries.

---

## 4. Rate Limiting & Audit Logging

- **PostgreSQL-Backed Rate Limiting (`RateLimitEntry`):** Protects `POST /api/auth/login` (by IP and normalized email), `POST /api/auth/invitations/accept` (by IP), and `POST /api/letters` (by authenticated user ID), returning `429 Too Many Requests` with `Retry-After`.
- **Audit Logging (`AuditLog`):** Records login success/failure/blocks, logouts, invitation creation/acceptance/revocation, role updates, user suspensions, event creation/registration, letter submissions/moderation, and media uploads.
- **Log Redaction:** `redactSensitiveData()` strips `password`, `passwordHash`, `token`, `rawToken`, `tokenHash`, `secret`, `cookie`, and `authorization` from structured logs and `AuditLog.metadata`.

---

## 5. File Upload Restrictions

- **Magic-Byte Inspection:** `LocalMediaStorageProvider` validates binary file headers (PNG, JPEG, GIF, WEBP, PDF) and rejects mismatched MIME types, empty files, oversized files (`MEDIA_MAX_FILE_BYTES`), HTML, SVG, scripts, and executables.
- **Path Safety & Delivery:** Files are stored outside public static directories (`storage/uploads` in dev) under random UUID keys with path traversal assertions (`assertSafeStorageKey` + `path.resolve` containment check). Served via `/api/media/[id]` with `X-Content-Type-Options: nosniff` and access checks for private assets.

---

## 6. Environment Variables & Secrets

- Required secrets (`DATABASE_URL`, `SESSION_SECRET`, `INVITATION_HMAC_SECRET`) are validated by `getEnv()` (`src/lib/env.ts`).
- Production mode rejects placeholder secret values and unconditionally disables test-only routes (`/api/test/invitations` returns `404` whenever `NODE_ENV === "production"` or `ENABLE_TEST_ENDPOINTS !== "true"`).
- `.env`, `storage/uploads/*`, and `.prisma-dev/` are excluded in `.gitignore`.

---

## 7. Current Limitations & Production Requirements

Before production deployment (Phase 6), the following external/operational controls remain required:
1. **TLS Termination / HTTPS Reverse Proxy:** Secure cookies require HTTPS (`APP_URL=https://...`) behind a trusted reverse proxy or platform TLS terminator; also enable HSTS at the edge/proxy.
2. **Real Email Delivery & Complete Password Reset Workflow (Incomplete):** Currently only the `PasswordResetToken` database model, expired-row purge (`src/lib/auth/session.ts`), and `hashSecretToken(..., "reset")` helper exist. Reset request endpoint, single-use token validation, password update handler, reset-triggered session revocation, reset route rate limiting, and transactional email delivery are **not implemented** and remain tracked prerequisites before production launch.
3. **Production Secret Rotation & KMS:** Generate high-entropy 256-bit `SESSION_SECRET` and `INVITATION_HMAC_SECRET` in the hosting secret manager; never reuse dev secrets.
4. **Trusted Proxy IP Handling:** Configure trusted proxy IP headers (`x-forwarded-for`) at the reverse proxy layer so clients cannot spoof rate-limit IP keys.
5. **Cloud Media Storage & Malware Scanning:** Replace or augment `LocalMediaStorageProvider` with an S3/R2 bucket adapter and optional AV scanning before public gallery uploads launch in production.
6. **Scheduled Session/Rate-Limit Cleanup & Backups:** Configure periodic cleanup of expired `Session`/`RateLimitEntry` rows and automated PostgreSQL backups.

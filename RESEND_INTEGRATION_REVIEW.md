# RESEND INTEGRATION REVIEW & PHASE 4 READINESS AUDIT — Magnificate

**Date:** 2026-11-26  
**Scope:** Final verification of the Resend transactional email integration, shared daily quota hardening, full regression testing, and Phase 4 readiness audit.

---

## 1. Final Readiness Table

| Requirement / Audit Area | Status | Notes & Evidence |
| --- | --- | --- |
| Shared daily quota (`80/day` default across invitations, event updates, admin test emails) | **PASS** | `EMAIL_DAILY_QUOTA` in [`src/lib/env.ts`](./src/lib/env.ts); `getDailyEmailQuotaStatus` & `reserveDailyEmailLogSlot` in [`src/server/services/email.service.ts`](./src/server/services/email.service.ts) |
| Multi-instance & concurrency-safe quota (`pg_advisory_xact_lock`, no over-reservation, new `batchKey` cannot bypass) | **PASS** | `pg_advisory_xact_lock(9283741)` + `withQuotaLock` in `email.service.ts`; verified by concurrent & bypass tests in [`tests/integration/resend-email.test.ts`](./tests/integration/resend-email.test.ts) |
| Stale `PENDING` / `RETRIED` reservation TTL (`5` min) & retry quota reservation | **PASS** | `PENDING_RESERVATION_TTL_MS = 5 * 60 * 1000` in `getDailyEmailQuotaStatus`; stale `PENDING` rows do not permanently consume quota |
| UTC reset & pre-send quota visibility / partial exhaustion deferral | **PASS** | UTC `[00:00, next 00:00)` window; `EventEmailUpdatePanel.tsx` displays `remainingToday / dailyLimit` and defers excess recipients for later `batchKey` retry |
| Invitation lifecycle & secret/token hygiene | **PASS** | Create, `FOR UPDATE` token-rotating resend, expiry, single-use accept, revoke; `scrypt` passwords & HMAC-SHA256 tokens; no secrets/raw tokens in logs or prod responses |
| Event update scoping, privacy, idempotency & partial-batch retry | **PASS** | Strictly active members of active organizing club; individual `resend.emails.send` calls (no CC/BCC); `idempotencyKey` (`409`); `batchKey` skips `ACCEPTED_BY_PROVIDER` |
| Delivery status honesty (`ACCEPTED_BY_PROVIDER` != `DELIVERED`) | **PASS** | Displayed as `"Accepted by Resend"` / `"Email accepted by Resend for delivery."` in UI; never labeled `"DELIVERED"` |
| Safe single-recipient admin test email (`POST /api/admin/email-test`) | **PASS** | Implemented & tested with mocked Resend; validates `EMAIL_FROM` domain, sends strictly 1 email, uses synthetic preview token |
| Live-network Resend send to real admin mailbox | **NOT TESTED** | Automated tests mock `resend`; live send requires user `.env` credentials (`RESEND_API_KEY`, `EMAIL_FROM`) |
| Full regression suite (`lint`, `typecheck`, `test`, `test:e2e`, `build`) | **PASS** | Executed after final code edit (`20/20` Vitest files / `72/72` tests, `14/14` Playwright E2E + Axe, `next build` exit `0`) |
| Public media access blocks private assets | **PASS** | `readMediaAssetContent` in [`src/server/services/media.service.ts`](./src/server/services/media.service.ts), `community.service.ts`, `event.service.ts` |
| Auth, authorization, IDOR, event-visibility & text-based member submissions | **PASS** | Verified in `tests/security/*` and `tests/integration/*` |
| **Admin-only gallery/media upload enforcement (`CLUB_MEMBER` cannot upload public gallery photos)** | **FAIL** | `DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER` in [`src/lib/permissions/catalog.ts`](./src/lib/permissions/catalog.ts) still grants `MEDIA_UPLOAD` & `GALLERY_SUBMIT`; [`MemberSubmissionsClient.tsx`](./src/components/member/MemberSubmissionsClient.tsx) & `POST /api/club/submissions/gallery` still permit `CLUB_MEMBER` public photo uploads |
| Bulk CSV/XLSX invitation import | **PARTIAL / OUTSTANDING** | Not implemented (deferred feature scope; single-invite flow is active) |
| Signed Resend webhooks & confirmed `DELIVERED`/bounce tracking | **PARTIAL / OUTSTANDING** | Not implemented (explicitly out of scope for this phase; `ACCEPTED_BY_PROVIDER` is API acceptance only) |

---

## 2. Daily Quota & Email Workflow Verification

- **Shared UTC Counter:** `getDailyEmailQuotaStatus` counts `EmailDeliveryLog` rows in `[00:00 UTC, next 00:00 UTC)` where `status = "ACCEPTED_BY_PROVIDER"` **or** (`status IN ("PENDING", "RETRIED")` and `attemptedAt >= now - 5 minutes`).
- **Multi-Instance Safety:** `reserveDailyEmailLogSlot` acquires PostgreSQL `pg_advisory_xact_lock(9283741)` inside `prisma.$transaction` (paired with in-process `withQuotaLock` and `BATCH_SEND_CONCURRENCY = 1` for `@prisma/dev` PGlite compatibility), guaranteeing concurrent requests across instances cannot exceed `EMAIL_DAILY_QUOTA`.
- **Retries & Failures:** Failed provider calls flip `PENDING`/`RETRIED` to `FAILED`, releasing the slot; retries reserve a new slot via `reserveDailyEmailLogSlot`; already `ACCEPTED_BY_PROVIDER` recipients are skipped during `batchKey` partial-batch retries; a new `batchKey` is rejected with HTTP `429` when remaining quota is `0`.

---

## 3. Files Changed & Database Migrations

- **Files Changed in This Verification & Remediation Pass:**
  - [`src/lib/env.ts`](./src/lib/env.ts), [`.env.example`](./.env.example): `EMAIL_DAILY_QUOTA` (default `80`)
  - [`src/lib/validation/admin-schemas.ts`](./src/lib/validation/admin-schemas.ts): `adminTestEmailSchema`
  - [`src/server/services/email.service.ts`](./src/server/services/email.service.ts): `getDailyEmailQuotaStatus`, `reserveDailyEmailLogSlot` (`pg_advisory_xact_lock` + 5-min stale `PENDING`/`RETRIED` TTL), `validateSenderAddress`, `sendAdminTestEmail`, quota-exhaustion handling in `sendInvitationEmail` and `sendEventUpdateBatchForAdmin`
  - [`src/app/api/admin/email-test/route.ts`](./src/app/api/admin/email-test/route.ts): `POST` single-recipient admin test email endpoint
  - [`src/components/admin/EventEmailUpdatePanel.tsx`](./src/components/admin/EventEmailUpdatePanel.tsx): pre-send quota display & warnings, quota-exhaustion outcome messaging, single-recipient test email form
  - [`tests/setup/test-db.ts`](./tests/setup/test-db.ts): `DB_POOL_MAX = "1"` for `@prisma/dev` PGlite concurrency stability
  - [`tests/integration/resend-email.test.ts`](./tests/integration/resend-email.test.ts): tests for shared quota, stale `PENDING` TTL, concurrent reservation cap, `batchKey` bypass block, and `/api/admin/email-test`
- **Database Migrations:**
  - All `7` migrations in `prisma/migrations/` are present, ending with [`20261126211500_resend_email_integration/migration.sql`](./prisma/migrations/20261126211500_resend_email_integration/migration.sql). No additional migration was needed for this review pass.
  - **Local Database Status:** `npx prisma migrate status` against `.env` (`127.0.0.1:5432/magnificate`) returned `P1001` (local PostgreSQL server not running). All `7` migrations were applied and verified cleanly in isolated `@prisma/dev` PostgreSQL during Vitest and Playwright E2E runs.

---

## 4. Tests Actually Executed (Post-Final-Edit)

| Check | Command | Exit Code | Observed Result |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | `0` | **PASS** (`0` errors, `0` warnings) |
| TypeScript | `npm run typecheck` | `0` | **PASS** (`0` errors) |
| Vitest Suite | `npm run test` | `0` | **PASS** (`20 / 20` files, `72 / 72` tests passed in `268.90s`; Resend SDK mocked) |
| Playwright E2E + Axe | `npm run test:e2e` | `0` | **PASS** (`14 / 14` tests passed across `chromium-desktop` and `chromium-mobile` in `6.8m`) |
| Production Build | `npm run build` | `0` | **PASS** (compiled in `6.6s`, TypeScript in `4.6s`, static pages `6/6` in `442ms`) |

---

## 5. Known Defects & Remaining Work Before Phase 4

1. **Confirmed Defect — Admin-Only Gallery/Media Upload Enforcement (`FAIL`):**
   - `DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER` ([`src/lib/permissions/catalog.ts`](./src/lib/permissions/catalog.ts)) still includes `PERMISSIONS.MEDIA_UPLOAD` and `PERMISSIONS.GALLERY_SUBMIT`.
   - `POST /api/media`, `POST /api/club/submissions/gallery`, and [`MemberSubmissionsClient.tsx`](./src/components/member/MemberSubmissionsClient.tsx) still allow `CLUB_MEMBER` accounts to upload public gallery photos (`defaultPublic={true}`).
   - **Required before Phase 4 if admin-only gallery uploads are mandatory:** Remove `MEDIA_UPLOAD` and `GALLERY_SUBMIT` from `CLUB_MEMBER` (and `STUDENT` if intended), restrict `POST /api/media` / `POST /api/club/submissions/gallery` and UI accordingly, while keeping text-based `MEMORIES_SUBMIT` functional.
2. **Outstanding Feature Scope (Not Implemented):**
   - Bulk CSV/XLSX invitation import (preview, validation, duplicate detection, role selection, per-recipient delivery results).
   - Signed Resend webhooks and confirmed `DELIVERED`/bounce/complaint tracking.
3. **Local Database:** Start local PostgreSQL on `127.0.0.1:5432` (or `npm run db:dev`) and run `npm run db:setup` before testing live `.env` workflows locally.

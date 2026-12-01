# Magnificat — Christmas 2026 College Event Platform

Magnificat is a Next.js App Router, TypeScript, and PostgreSQL (Prisma) platform for managing the Magnificat Christmas 2026 festival, including the Admin Portal (`/admin/*`), Club Member Portal (`/member/*`), and controlled invitation-based onboarding.

## Local Setup & Database

- Environment template: [`.env.example`](./.env.example)
- Platform setup guide: [`SETUP.md`](./SETUP.md)
- PostgreSQL local setup guide: [`LOCAL_DATABASE_SETUP_GUIDE.md`](./LOCAL_DATABASE_SETUP_GUIDE.md)
- Architecture & status: [`PROJECT_STATUS.md`](./PROJECT_STATUS.md)

Never commit `.env` or expose secret keys (`RESEND_API_KEY`, `SESSION_SECRET`, `INVITATION_HMAC_SECRET`, `DATABASE_URL`) in client code, logs, or API responses.

---

## Transactional Email Integration (Resend)

Magnificat uses **Resend** exclusively for two admin-triggered transactional email workflows (no newsletters, broadcasts, or automated daily schedules):

1. **Member Invitations & Account Setup**
2. **Manual Event Information & Updates**

### 1. Configuration & Sender Domain Verification

Set the following variables in `.env` (never committed):

```env
RESEND_API_KEY="re_..."
EMAIL_FROM="Magnificat 2026 <noreply@your-verified-domain.edu>"
```

- **Sender Domain Verification:** In the Resend dashboard, add and verify your sending domain (SPF/DKIM DNS records) before setting `EMAIL_FROM`. Unverified domains or mismatched `EMAIL_FROM` addresses will be rejected by Resend.
- **Unconfigured Local Environments:** When `RESEND_API_KEY` or `EMAIL_FROM` is omitted locally, invitation creation still succeeds in the database, records `emailStatus = "FAILED"` with a clear configuration error, and returns a development-only `devAcceptPath` in `NODE_ENV === "development"` so local onboarding remains testable.

### 2. Invitation Emails & Account Setup

- **Creation & Delivery (`POST /api/admin/invitations`):** Creating a `CLUB_MEMBER` or `STUDENT` invitation hashes the single-use setup token with HMAC-SHA256, persists the invitation, and sends an HTML + plain-text email containing the `/invite?token=...` setup link.
- **Non-Destructive Failure Handling:** If Resend fails or is unconfigured, the invitation record is preserved (`emailStatus = "FAILED"`, `emailLastError` recorded) rather than rolled back.
- **Safe Retry / Resend (`POST /api/admin/invitations/[id]/resend`):** From `/admin/students`, admins can click **Resend** or **Retry email** on `PENDING` or `EXPIRED` invitations. Resend locks the row (`FOR UPDATE`), rotates the invitation token (invalidating the prior link), extends expiry if needed, sends the updated email, and records an `invitation.resent` audit log entry.
- **Safety Guards:** Resending is blocked for `ACCEPTED` and `REVOKED` invitations, as well as duplicate unconfirmed `ACCEPTED_BY_PROVIDER` sends within the cooldown window.

### 3. Manual Event Updates

- **Admin Workflow (`/admin/events` -> `Send Email Update`):** Admins can open the `EventEmailUpdatePanel` for any event, author a subject, message, and optional CTA label/URL, inspect the live sandboxed HTML preview (`GET /api/admin/events/[id]/email-update`), verify the exact recipient count, and confirm sending via `ConfirmDialog`.
- **Strict Recipient Scoping:** Recipients are resolved server-side strictly to **active members of the active organizing club** (`Club.isOrganizingClub = true`, `Club.isActive = true`, `ClubMembership.isActive = true`, `User.status = "ACTIVE"`).
- **Individual Delivery & Safety Controls:** `POST /api/admin/events/[id]/email-update` sends individual Resend emails (no CC/BCC lists, bounded concurrency), enforces rate limiting, requires a client `idempotencyKey` to block accidental double-submits (`409 Conflict`), and logs audit events.

### 4. Delivery Statuses, History & Partial-Failure Retry

- **Status Semantics:** `ACCEPTED_BY_PROVIDER` indicates Resend accepted the API request (distinct from final inbox delivery), `FAILED` indicates a failed provider call, `RETRIED` indicates a superseded failed attempt, and `PENDING` indicates in-flight dispatch.
- **Per-Recipient Logs (`GET /api/admin/email-history`):** Every invitation and event update attempt is recorded in `EmailDeliveryLog` (with `providerMessageId`, `attemptCount`, `lastError`, `batchKey`, and `sentAt`) and surfaced in the Admin Portal (`Students & Invites` and `Event Email History`).
- **Partial Batch Retry:** If an event update batch partially fails, admins can trigger **Retry failed recipients** (`retryBatchKey`), which skips recipients already marked `ACCEPTED_BY_PROVIDER` in that batch and retries only failed recipients.

---

## Verification & Safe Testing

All email tests mock the Resend SDK (`tests/integration/resend-email.test.ts`) so no live emails are sent during automated runs:

```bash
npm run lint
npm run typecheck
npm run test
npm run test:e2e
npm run build
```

---

## Production Docker Image

The production image uses Next.js standalone output and listens on port `3000`.
Build it from the repository root:

```bash
docker build -t magnificat:local .
```

Run it with production settings supplied at runtime (never bake secrets into the image):

```bash
docker run --rm -p 3000:3000 --env-file .env.production magnificat:local
```

Production startup requires `DATABASE_URL`, `APP_URL` (HTTPS), `SESSION_SECRET`,
and `INVITATION_HMAC_SECRET`. Set `RESEND_API_KEY` and `EMAIL_FROM` when email
delivery is enabled. Database migrations are not run by the container entrypoint;
review and apply them as a separate deployment step after backing up the target database.

# PHASE 1 TEST PLAN — Shared Application Foundation

**Project:** Magnificate — Christmas 2026 College Event Platform (December 1–12, 2026)  
**Audit Date:** 2026-11-26  
**Scope:** Phase 1 — Shared Application Foundation  
**Auditor Role:** Independent Principal QA Engineer, AppSec Tester, DB Reliability & Accessibility Auditor

---

## 1. Objectives & Philosophy

This test plan independently verifies Phase 1 deliverables against the Master Prompt, Phase 1 specification, and production engineering standards. Verification covers both **positive baseline operation** and **adversarial failure modes**: privilege escalation, IDOR, open redirects, CSRF/XSS/SQLi payloads, concurrent request races, missing DB constraints, cookie/session lifecycle, media upload bypasses, rate limiting, and UI responsiveness/accessibility.

Application source code (`src/`) and Prisma schemas/migrations (`prisma/`) remained completely unmodified during QA.

---

## 2. Features & Components In Scope

1. **Application Shell & Environment Configuration:** `next.config.ts` headers, `src/lib/env.ts`, `src/app/layout.tsx`, `/`, `/login`, `/invite`, `/account`, `/member` (placeholder), `/student` (placeholder).
2. **PostgreSQL & Initial Migration:** `prisma/schema.prisma`, `prisma/migrations/20261125190834_init`, seed script (`prisma/seed.ts`).
3. **Authentication & Sessions:** `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, opaque DB sessions, `scrypt` hashing, HMAC-SHA256 digests, `HttpOnly`/`SameSite` cookies, session revocation on logout & suspension.
4. **Controlled Invitations:** `/api/admin/invitations`, `/api/admin/invitations/[id]/revoke`, `/api/auth/invitations/validate`, `/api/auth/invitations/accept`, SSR `src/app/invite/page.tsx`, non-prod `/api/test/invitations`.
5. **RBAC & User Lifecycle:** Role & permission bundles, per-user permission overrides, `/api/users/[id]`, `/api/admin/users`, `/api/admin/users/[id]/roles`, `/api/admin/users/[id]/status`.
6. **Events & Registrations Foundation:** `/api/events`, `/api/events/[id]`, `/api/events/[id]/register`, `/api/events/[id]/registrations`.
7. **Unsent Letters & Media Abstraction:** `/api/letters`, `/api/admin/letters`, `/api/admin/letters/[id]/moderate`, `/api/media`, `/api/media/[id]`, `LocalMediaStorageProvider`.
8. **HTTP Wrapper, Rate Limiting, Logging & Health:** `withApiHandler`, `assertSameOriginRequest`, `RateLimitEntry`, `redactSensitiveData`, `/api/health`.

### Explicitly Out of Scope (Pre-Phase 3/4 Boundaries)
- Full Club Member Portal UI workflows (Phase 3).
- Public Storybook / Daily IST Event Reveal / Call from Christmas UI (Phase 4).
- Live SMTP email provider & cloud S3/R2 storage (Phase 6 — verified for presence of abstraction/gap tracking only).

---

## 3. Test Environments & Tools

| Layer | Runtime / Tooling | Isolation |
|---|---|---|
| Host OS & Shell | Windows 11, Node.js, PowerShell (airgapped terminal sandbox) | Network egress blocked |
| PostgreSQL Engine | `@prisma/dev 0.25.2` (PGlite TCP PostgreSQL) | Dedicated per-run isolated ephemeral DBs |
| Backend QA Harness | Vitest `5.1.2` (`QA/suites/vitest.qa.config.ts` -> `QA/suites/backend-audit.qa.ts`) | Isolated test DB + mocked cookies |
| Browser & A11y QA | Playwright `1.65.1` + `@axe-core/playwright 4.14.1` (`QA/suites/browser-audit.qa.spec.ts`) | Desktop Chrome `1280×800` & Pixel 7 Mobile |
| Baseline Suites | `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`, `npm run build` | Verified post-QA |
| Package Advisory Scan | `npm audit --json` | **BLOCKED** (offline sandbox `ENOTFOUND`) |

---

## 4. Test Categories & Strategy

1. **Functional & Workflow Validation:** Positive + negative flows across login, invitations, account setup, events, registrations, letters, and media uploads.
2. **Security & Authorization Testing:** Open redirects (`?next=`), privilege escalation via delegated permissions (`users.suspend`), vertical/horizontal IDOR, CSRF origin/header spoofing, `X-Forwarded-For` IP spoofing, oversized JSON (`>64KB`), malformed JSON, wrong HTTP methods (`405`), stored XSS, SQL injection strings, private media leaks.
3. **Database & Concurrency Testing:** Concurrent invitation acceptances (`5` parallel), concurrent capacity-capped event registration (`SELECT ... FOR UPDATE`), schema constraint queries (`pg_constraint`), password reset lifecycle completeness audit.
4. **Rate-Limiting & SSR Testing:** Brute-force protection, SSR `/invite` rate-limit key isolation check.
5. **Accessibility & Cross-Viewport Testing:** WCAG AA (`@axe-core/playwright`), keyboard focus/tab order, horizontal overflow checks across desktop and mobile, runtime/hydration error capture.

---

## 5. Entry & Exit Criteria

- **Entry Criteria:** Phase 1 build (`next build --webpack`), schema migrations, and baseline test suites runnable against isolated PostgreSQL.
- **Exit Criteria:**
  - Zero `CRITICAL` or `HIGH` unresolved functional/security defects.
  - All Phase 1 essential controls verified without bypass.
  - Clean documentation of any deferred/blocked non-Phase-1 external dependencies.

# PHASE 1 COVERAGE REPORT — Shared Application Foundation

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  

---

## 1. Functional & Module Coverage Matrix

| Phase 1 Module / Requirement | Automated Existing Tests | Independent QA Probes Executed | Coverage Status | Key Notes |
|---|---|---|---|---|
| App Structure, Headers & Routing | `tests/e2e/foundation.spec.ts`, `next build` | `browser-audit.qa.spec.ts` (`19` routes, headers, `405`, `400`) | **HIGH** | All endpoints compile & respond cleanly; deep link drops subpath (`MAG-P1-DEF-007`) |
| PostgreSQL Schema & Migrations | `scripts/verify-seed.ts` (3 migrations + double seed) | `backend-audit.qa.ts` (`pg_constraint`, raw insert) | **HIGH** | Indexes/FKs present; `0` DB `CHECK` constraints (`MAG-P1-DEF-006`) |
| Password Login & Session Lifecycle | `foundation.test.ts`, `crypto-and-errors.test.ts` | `browser-audit.qa.spec.ts` (login, open redirect, logout + Back button) | **HIGH** | Open redirect `MAG-P1-DEF-001` uncovered in Chromium |
| Password Reset Flow | Schema & cleanup helper only | `PRE_PHASE_3_REVIEW.md` audit + route inspection | **NOT IMPLEMENTED** | Only `PasswordResetToken` + purge + HMAC helper exist (`MAG-P1-DEF-003`) |
| Controlled Invitations | `foundation.test.ts`, `authorization.test.ts` | `backend-audit.qa.ts` (5 concurrent accepts + spoofed roleKey; SSR rate-limit 31 calls) | **HIGH** | Concurrency safe; SSR global IP bucket defect `MAG-P1-DEF-004` uncovered |
| RBAC, Overrides & User Status | `permissions.test.ts`, `authorization.test.ts` | `backend-audit.qa.ts` (self-demote + delegated `users.suspend` on sole admin) | **HIGH** | Last-admin suspend gap `MAG-P1-DEF-002` uncovered |
| Events & Registration Foundation | `foundation.test.ts` (capacity `FOR UPDATE`), `validation.test.ts` | `backend-audit.qa.ts` (`teamSizeMin = 3` solo reg, DTO field check) | **MEDIUM-HIGH** | Capacity lock strong; `teamSizeMin` & DTO omissions found (`MAG-P1-DEF-005`) |
| Unsent Letters Anonymous Privacy | `foundation.test.ts`, `authorization.test.ts` | `backend-audit.qa.ts` (SQLi/XSS payload + unmoderated privacy check) | **HIGH** | Author anonymity strictly enforced |
| Media Upload Abstraction & Delivery | `storage.test.ts` (magic bytes, traversal) | `backend-audit.qa.ts` (private upload + guest `403`, path filename check) | **HIGH** | Binary validation safe; attachment permission check gap documented under Phase 2 |
| CSRF, Error Wrapper & Rate Limiting | `csrf.test.ts` (`8` tests), `authorization.test.ts` | `browser-audit.qa.spec.ts` (evil `Origin` pre/post-auth `403`, malformed JSON `400`, `>64KB` `400`, log redaction check) | **HIGH** | Robust overall HTTP boundary handling |
| Accessibility & Mobile Responsiveness | `foundation.spec.ts` (`axe-core`) | `browser-audit.qa.spec.ts` (Desktop `1280×800` & Pixel 7) | **HIGH** | Clean `/` and `/account`; stale `"Phase 1"` header (`MAG-P1-DEF-008`) |
| Third-Party CVE Scan (`npm audit`) | Not run cleanly offline | Attempted `npm audit --json` | **BLOCKED** | Offline sandbox blocks `registry.npmjs.org` (`ENOTFOUND`) |

---

## 2. Coverage Metrics Observation Note

- **Executed Automated Tests:** `50` Vitest tests (`11` files across unit/integration/security — covering Phase 1 & Phase 2 shared code) + `6` Playwright tests + `14` QA backend assertions + `2` full-sweep QA Chromium audits (`desktop` + `mobile`).
- **Code-Line Coverage (`vitest --coverage`):** Coverage provider (`@vitest/coverage-v8` / `istanbul`) is not configured in `package.json`, so percentage statement/branch metrics were not fabricated; coverage is tracked honestly by endpoint, service, route, and security control above.

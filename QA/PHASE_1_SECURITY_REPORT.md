# PHASE 1 SECURITY REPORT — Shared Application Foundation

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  
**Scope:** Authentication, Session Management, RBAC, Invitation Onboarding, HTTP Headers, CSRF, Input/Media Security, and Audit Logging

---

## 1. Verified Security Controls (Working As Designed)

1. **Password Hashing & Enumeration Mitigation (`src/lib/auth/crypto.ts`, `src/server/services/auth.service.ts`):** Uses `crypto.scrypt` (`N=16384, r=8, p=1`), `crypto.timingSafeEqual`, and dummy `scrypt` execution when email does not exist.
2. **Opaque Session Storage & Revocation (`src/lib/auth/session.ts`, `src/lib/auth/cookies.ts`):** Random 32-byte tokens stored strictly as HMAC-SHA256 digests (`Session.tokenHash`). `HttpOnly`, `SameSite=Lax`, conditional `Secure` flag (`NODE_ENV=production && APP_URL=https://`), immediate revocation on `POST /api/auth/logout` and user suspension (`401` confirmed post-logout + post-Back navigation).
3. **CSRF Origin Enforcement (`src/lib/auth/csrf.ts`):** Verified live over HTTP (`POST /api/admin/events` with `Origin: https://evil.example` rejected `403` both unauthenticated and authenticated as `ADMIN`).
4. **Concurrent Invitation Protection & Anti-Role-Spoof (`src/server/services/invitation.service.ts`):** 5 parallel acceptance requests yielded `[201, 409, 409, 409, 409]` and ignored client-supplied `roleKey: "ADMIN"` (`STUDENT` enforced).
5. **Security Headers & Method Normalization (`next.config.ts`, `src/lib/http/api-response.ts`):** Confirmed live `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, CSP (`frame-ancestors 'none'`, `object-src 'none'`), absent `X-Powered-By`, `405` on unsupported methods, and `400` on malformed or `>64KB` JSON.
6. **Upload Binary Inspection & Containment:** `LocalMediaStorageProvider` enforces magic-byte verification (PNG/JPEG/GIF/WEBP/PDF), size limits, random UUID keys, and path traversal bounds.

---

## 2. Confirmed Security Vulnerabilities & Gaps

| Severity | Finding | Defect ID | Reproduction Summary |
|---|---|---|---|
| **HIGH** | **Open Redirect via Backslash Path Normalization in `/login?next=`** | `MAG-P1-DEF-001` | `?next=%2F%5Cevil.com` bypassed `sanitizeNextPath` (`src/app/login/page.tsx:12-18`), causing `LoginForm` (`router.push("/\\evil.com")`) to direct Chromium to `http://evil.com/`. |
| **HIGH** | **Sole Active `ADMIN` Suspendable via Delegated `users.suspend` Permission** | `MAG-P1-DEF-002` | `CLUB_MEMBER` with granted `users.suspend` override suspended sole active `ADMIN` (`PATCH /api/admin/users/[id]/status` -> `200 OK`), causing complete admin lockout. |
| **HIGH (Incomplete Req)** | **Password Reset Workflow Incomplete** | `MAG-P1-DEF-003` | Only `PasswordResetToken` table, purge job, and HMAC helper exist; no endpoints, validation, session invalidation wiring, or UI/email exist. |
| **MEDIUM** | **SSR `/invite` Validation Shares Global `unknown` IP Rate-Limit Key** | `MAG-P1-DEF-004` | Server-rendered `/invite` calls `inspectInvitationToken(token)` without IP, allowing 30 hits to deny legitimate college onboarding (`429`) via `"invite-validate:ip:unknown"`. |
| **MEDIUM** | **Missing HSTS Header & Hardcoded Unauth Deep-Link Redirect** | `MAG-P1-DEF-007` | `Strict-Transport-Security` header absent (`null` in HTTP response; edge proxy dependency); `/admin/events` redirects unauthenticated users to `/login?next=/admin`. |
| **BLOCKED** | **Third-Party Dependency Vulnerability Scan (`npm audit --json`)** | — | Airgapped sandbox blocks outbound DNS to `registry.npmjs.org` (`ENOTFOUND`). |

---

## 3. Remediation Priority Before Gate Sign-Off

1. Fix `MAG-P1-DEF-001` (`sanitizeNextPath` & `LoginForm` URL parsing/origin verification rejecting `\`, control characters, scheme-relative URLs, and validating `new URL(raw, "https://local.invalid").origin === "https://local.invalid"`).
2. Fix `MAG-P1-DEF-002` (forbid non-`ADMIN` or non-`roles.manage` callers from suspending `ADMIN` users, and block suspending the last active `ADMIN` atomically inside the DB transaction).
3. Address `MAG-P1-DEF-004` (pass client IP or bypass shared SSR `"ip:unknown"` throttle safely) and run `npm audit` on a networked CI/developer workstation prior to deployment.
4. Keep `MAG-P1-DEF-003` explicitly gated prior to live student launch / Phase 6 email integration.

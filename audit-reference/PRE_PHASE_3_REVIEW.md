# PRE-PHASE 3 ARCHITECTURE REVIEW — Magnificate

**Review Date:** 2026-11-26  
**Scope:** Pre-Phase 3 corrections, security verification, password reset gap audit, and Phase 4 requirements capture (strictly prior to starting Phase 3).  
**Status:** **COMPLETE — Ready for Phase 3 Approval (Phase 3 Not Started)**

---

## 1. Issues Discovered

1. **Secret Santa Campaign Ownership & Uniqueness:**
   - [prisma/schema.prisma](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/schema.prisma) previously modeled `SecretSantaCampaign` with a globally unique `year` (`year Int @unique`) and omitted a `clubId` foreign key to `Club`.
   - This blocked multiple clubs from running independent Secret Santa exchanges in the same festival year (`2026`).
2. **Secret Santa Club-Scoped Authorization & Eligibility Gaps:**
   - [secret-santa.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/secret-santa.service.ts) checked only global `PERMISSIONS.SECRET_SANTA_MANAGE` without verifying whether a non-admin club coordinator belonged to the campaign's `clubId`.
   - Participant enrollment allowed any active user regardless of active `ClubMembership` in the campaign's club.
   - Dedicated privacy-isolated participant assignment lookup methods (strictly keyed by `actor.id` with IDOR checks on supplied `participantId`) had not yet been added to the shared service layer.
3. **Password Reset Feature Incomplete:**
   - Inspection of `src/` confirmed only the `PasswordResetToken` schema table, expired-token cleanup in [src/lib/auth/session.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/auth/session.ts), and `hashSecretToken(..., "reset")` in [src/lib/auth/crypto.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/auth/crypto.ts) exist. End-to-end password reset APIs, UI, email delivery, rate limiting wiring, and session revocation are not implemented yet.
4. **Phase 4 Behavioral Requirements Missing from Spec Docs:**
   - Explicit rules for `Daily Event Publication` (`Asia/Kolkata` midnight gating + archive behavior) and `A Call from Christmas` (3 admin-configured voice notes + persistent random assignment per user) were not documented in [ARCHITECTURE.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/ARCHITECTURE.md) or [DATABASE_DESIGN.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/DATABASE_DESIGN.md).

---

## 2. Changes Made

1. **Schema & Club Ownership Constraint ([prisma/schema.prisma](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/schema.prisma)):**
   - Added `clubId String @db.Uuid` with foreign key `club Club @relation(fields: [clubId], references: [id], onDelete: Restrict)` and reverse relation `Club.secretSantaCampaigns`.
   - Removed `@unique` from `year` and added `@@unique([clubId, year])`, `@@index([clubId])`, and `@@index([year, status])`.
2. **Safe Backfill Migration ([migration.sql](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/migrations/20261126020500_secret_santa_club_ownership/migration.sql)):**
   - Drops `"SecretSantaCampaign_year_key"`, adds nullable `"clubId"`, safely assigns any pre-existing campaign rows to an existing active `Club` (or creates a fallback `"legacy-migrated-club"` only if campaigns exist with zero clubs), enforces `NOT NULL`, and attaches `(clubId, year)` uniqueness + FK constraint without dropping campaigns, participants, or pairs.
3. **Authorization Policy ([src/lib/permissions/policy.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/permissions/policy.ts)):**
   - Added `getAdministeredSecretSantaClubIds(actor)` and `canAdministerClubSecretSanta(actor, clubId)`:
     - `ADMIN` with `secret_santa.manage` retains global oversight (`"ALL"`).
     - Non-admin users with `secret_santa.manage` are scoped strictly to clubs where they hold an active `ClubMembership` as `REPRESENTATIVE`, `ORGANIZING_TEAM`, or delegated `secret_santa` / `secret_santa.manage` responsibility.
4. **Secret Santa Domain Service ([src/server/services/secret-santa.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/secret-santa.service.ts)) & Validation ([admin-schemas.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/validation/admin-schemas.ts)):**
   - `createSecretSantaCampaignSchema` requires `clubId` (UUID); `createSecretSantaCampaign` validates active `Club` and catches `(clubId, year)` duplicates (`409 Conflict`).
   - All campaign management operations (`list`, `details`, `create`, `update`, `addParticipant`, `removeParticipant`, `runMatching`, `listPairsAdmin`, `updatePairAdmin`) enforce `canAdministerClubSecretSanta`.
   - `addSecretSantaParticipant` and `runSecretSantaMatching` verify active `ClubMembership` in `campaign.clubId`.
   - Preserved `generateSecretSantaDerangement()` (`crypto.randomInt` Sattolo cyclic bijection inside `prisma.$transaction`).
   - Added `getMySecretSantaAssignment` (strictly keyed by `actor.id`, returning only the outgoing gift target) and `getSecretSantaAssignmentForParticipant` (rejects any cross-participant IDOR lookup with `403 Forbidden`).
5. **Admin Portal Secret Santa UI ([SecretSantaManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/SecretSantaManager.tsx), [page.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/admin/secret-santa/page.tsx)):**
   - Added required `"Owning club"` selector on campaign creation, `Club` column in campaigns table, club badge in detail header, and club-eligible member dropdown for enrollment.
6. **Phase 4 Requirements Documentation:**
   - Recorded `Daily Event Publication` (`Asia/Kolkata` midnight schedule + archive persistence) and `A Call from Christmas` (3 admin-configured voice notes + persistent random assignment per user) in [ARCHITECTURE.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/ARCHITECTURE.md) and [DATABASE_DESIGN.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/DATABASE_DESIGN.md).

---

## 3. Password Reset Workflow Inspection Status

| Component | Current Status | Evidence / Notes |
| --- | --- | --- |
| Reset request endpoint | **NOT IMPLEMENTED** | No route exists under `src/app/api/auth/` |
| Single-use token generation & validation | **PARTIAL (Schema/Crypto Only)** | `PasswordResetToken` (`tokenHash`, `usedAt`) & `hashSecretToken(..., "reset")` exist; no issuing/validating endpoint |
| Token expiration | **PARTIAL (Schema/Cleanup Only)** | `expiresAt` column exists + purged by `session.ts`; no active reset flow consumes it |
| Password update | **NOT IMPLEMENTED** | No self-service or reset password update endpoint/UI exists |
| Session invalidation on reset | **NOT IMPLEMENTED** | Implemented for logout & `SUSPENDED`; not yet wired to password reset |
| Rate limiting for reset requests | **NOT IMPLEMENTED** | Shared `enforceRateLimit()` utility exists; no reset endpoint uses it |
| Email delivery | **NOT IMPLEMENTED** | Dev/test-only invitation mailbox exists (`dev-mailbox.ts`); live SMTP/email adapter deferred to Phase 6 |

**Action Status:** Tracked explicitly in [SECURITY.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/SECURITY.md) and [PROJECT_STATUS.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/PROJECT_STATUS.md) as an incomplete production requirement; unimplemented scope was not falsely claimed complete or expanded prematurely.

---

## 4. Security Implications Verified

- **Cross-Club Tenant Isolation:** Delegated coordinators belonging to Club Beta cannot list, inspect, create, update, enroll, match, or view Secret Santa pairs belonging to Club Alpha (`403 Forbidden`).
- **Club Eligibility Enforcement:** Attempting to enroll or match a user lacking an active `ClubMembership` in `campaign.clubId` fails with `403` / `400`.
- **Pairing Privacy & Anti-IDOR:** Enrolled `STUDENT` and non-coordinator `CLUB_MEMBER` accounts receive `403 Forbidden` on `/api/admin/secret-santa*`, and `getSecretSantaAssignmentForParticipant` rejects mismatched `targetParticipantId` with `403 Forbidden`.
- **Admin Oversight:** Platform `ADMIN` retains full cross-club listing/management oversight, with all pair views generating `secret_santa.pairs_inspected` entries in `AuditLog`.

---

## 5. Verification Results (Observed After Final Code Edits)

| Check | Result | Observed Details |
| --- | --- | --- |
| `npm run lint` | **PASS** | ESLint exited `0` (0 errors, 0 warnings) |
| `npm run typecheck` | **PASS** | `tsc --noEmit` exited `0` (0 errors) |
| `npx tsx scripts/verify-seed.ts` | **PASS** | Fresh DB applied all 3 migrations (`init`, `phase2_admin_models`, `secret_santa_club_ownership`) + double idempotent seed `{"roles":3,"permissions":40,"rolePermissions":52,"users":1,"settings":2}` |
| `npm run test` (Vitest) | **PASS** | **11 test files, 50 passed** (`112.95s`), including [secret-santa-clubs.test.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/tests/integration/secret-santa-clubs.test.ts) verifying: (a) multiple clubs running independent 2026 campaigns & `(clubId, year)` uniqueness (`409` duplicate, `403` non-member), (b) cross-club `403` isolation + participant pairing privacy & IDOR rejection, and (c) live PG schema migration from Phase 2 with pre-existing campaign/participant/pair rows preserved with zero data loss |
| `npm run test:e2e` (Playwright) | **PASS** | **6 tests passed** (`1.3m`) across `chromium-desktop` and `chromium-mobile` (`Pixel 7`) verifying Club creation + both desktop & mobile independently creating 2026 club-scoped Secret Santa campaigns, `0` axe violations, `0` horizontal overflow |
| `npm run build` (`next build --webpack`) | **PASS** | Compiled cleanly (`6.2s` webpack, `5.2s` TS check, all App & API routes) |

---

## 6. Outstanding Issues & Phase 3 Readiness Assessment

- **Phase 3 Boundary Preserved:** No Club Member Portal UI pages or `/api/club/*` operational endpoints were created during this task.
- **Tracked Pre-Production Dependencies:** Live transactional email + complete password reset workflow (Phase 6 / pre-launch) and `Christmas 2026 — Santa's Christmas Journey` creative spec (prior to Phase 4).
- **Phase 3 Readiness:** **READY FOR APPROVAL.** Shared club, event assignment, responsibility, and club-scoped Secret Santa foundations are verified in PostgreSQL and automated test suites. Awaiting explicit project-owner approval to start Phase 3.

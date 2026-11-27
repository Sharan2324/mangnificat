# PHASE 2 SECURITY REPORT — Complete Admin Portal

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  
**Scope:** Admin Portal Authorization, Secret Santa Club Ownership & Privacy, Treasure Hunt Secret Protection, Media Attachment Safety, XSS, CSV Injection, and Audit Integrity

---

## 1. Verified Security Controls (Working As Designed)

1. **Strict Route & API Perimeter (`src/app/admin/layout.tsx`, `/api/admin/*`):** All 17 Admin UI routes and `/api/admin/*` endpoints deny guests (`307`/`401`) and non-admin roles (`403` confirmed in `admin-phase2-security.test.ts` and browser audit).
2. **Pre-Phase 3 Secret Santa Club Ownership & Anti-IDOR (`src/server/services/secret-santa.service.ts`):**
   - Campaigns are strictly owned by `clubId` with `(clubId, year)` composite uniqueness.
   - Cross-club coordinator isolation (`403 Forbidden`) and active club membership eligibility enforced.
   - Participant self-lookup (`getMySecretSantaAssignment`) and IDOR guard (`getSecretSantaAssignmentForParticipant`) verified passing in `secret-santa-clubs.test.ts`.
3. **Treasure Hunt Answer Hashing:** Clue `answerHash`, `joinCodeHash`, and `submittedHash` omitted cleanly from Admin/API projections (`treasure-hunt.service.ts`).
4. **Stored XSS Neutralization:** Tested live in Chromium via `/admin/announcements` injecting `<img src=x onerror="window.__qaXss=1">` and `<script>window.__qaXss=2</script>`; React rendered inert escaped text (`storedXssExecuted: false`).
5. **CSV Formula Injection & Headers:** Confirmed `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `sanitizeCsvCell()` prefixing on `=`, `+`, `-`, `@`, tab, CR (`csv.ts`).

---

## 2. Confirmed Security, Integrity & Privacy Risks

| Severity | Finding | Defect ID | Impact Summary |
|---|---|---|---|
| **HIGH** | **Private Media Asset Exposed via Approved Gallery / Public Events** | `MAG-P2-DEF-004` | Admin creating `APPROVED` public Gallery items or `PUBLIC` Event banners can link a private (`isPublic: false`) `MediaAsset`; guests fail to load (`403`), or future auto-fix risks leaking private files if visibility is carelessly flipped. |
| **HIGH** | **Secret Santa Rematching Overwrites `MATCHED` Pairings Without Lock** | `MAG-P2-DEF-001` | Calling `POST /api/admin/secret-santa/[id]/match` after campaign is `MATCHED` returns `200 OK`, deleting and regenerating pairs silently without `FOR UPDATE` locking or explicit reset state. |
| **HIGH** | **Check-Then-Act Race Conditions (Treasure Hunt Points & Participation Sync)** | `MAG-P2-DEF-003` | Static inspection confirms missing `FOR UPDATE` / atomic conditional updates in `marshalVerifyClue` (`treasure-hunt.service.ts:481-532`) and `syncCheckedInRegistrationsToParticipation` (`participation.service.ts:257-302`), risking duplicate point awards under multi-worker concurrent load. |
| **HIGH** *(UI Stability)* | **React Hydration Errors on Locale Timestamps** | `MAG-P2-DEF-002` | Unparameterized `.toLocaleString()` crashes React hydration on `/admin` & `/admin/audit-logs` whenever SSR and client locales diverge. |
| **MEDIUM** | **Invalid Query Limit Fallback & Unpaginated Truncation** | `MAG-P2-DEF-007` | Queries truncate above `250` silently; non-numeric `?limit=abc` falls back silently instead of `400`. |

---

## 3. Audit Log Immutability Note

Application code appends `AuditLog` records via `recordAuditLog()` without update/delete routes; however, DB privileges use the same Prisma schema role rather than an append-only DB trigger/role policy (`REVOKE UPDATE, DELETE ON "AuditLog"`), which is recommended for Phase 6 hardening.

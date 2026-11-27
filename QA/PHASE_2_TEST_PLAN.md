# PHASE 2 TEST PLAN — Complete Admin Portal

**Project:** Magnificate — Christmas 2026 College Event Platform (December 1–12, 2026)  
**Audit Date:** 2026-11-26  
**Scope:** Phase 2 — All 17 Admin Portal UI Modules, `/api/admin/*` APIs, Pre-Phase 3 Club-Owned Secret Santa Review & Shared Services

---

## 1. Objectives & Philosophy

This test plan independently validates the Phase 2 Admin Portal across functionality, tenant/club isolation (`SecretSantaCampaign.clubId`), concurrency safety, privacy boundaries (Secret Santa pairings, Treasure Hunt hashes, Unsent Letter author identities), pagination & volume resilience, client-side React hydration integrity, responsive design (Desktop `1280×800` + Pixel 7 Mobile), and WCAG accessibility (`@axe-core/playwright`).

No application source code (`src/` or `prisma/`) was edited during QA execution.

---

## 2. Features & Admin Modules In Scope (`17/17`)

1. **Admin Dashboard (`/admin`, `/api/admin/dashboard`)** — Aggregated metrics, quick invite, recent audit log feed.
2. **Events (`/admin/events`, `/api/admin/events*`)** — Event CRUD, banners, publication/visibility rules, coordinator assignments.
3. **Daily Schedule (`/admin/schedule`, `/api/admin/schedule*`)** — Festival day slot CRUD, venue/time validation, event links.
4. **Registrations (`/admin/registrations`, `/api/admin/registrations*`)** — Filtering, confirmation/check-in toggles, CSV export (`sanitizeCsvCell`).
5. **Participation (`/admin/participation`, `/api/admin/participation*`)** — Points ledger, leaderboard aggregation, bulk sync from checked-in event attendees.
6. **Students & Invites (`/admin/students`, `/api/admin/students*`)** — Profile editing, search, suspension, onboarding invitations.
7. **Clubs & Members (`/admin/club-members`, `/api/admin/clubs*`)** — Club CRUD, tier memberships (`REPRESENTATIVE`, `ORGANIZING_TEAM`, `VOLUNTEER`), responsibility tags.
8. **Roles & Permissions (`/admin/roles`, `/api/admin/roles`, `/api/admin/users/[id]/*`)** — Matrix inspection, role updates, explicit per-user overrides.
9. **Secret Santa (`/admin/secret-santa`, `/api/admin/secret-santa*`)** — Club-owned campaign CRUD, active club membership eligibility, Sattolo matching, pair privacy & audit logging.
10. **Treasure Hunt (`/admin/treasure-hunt`, `/api/admin/treasure-hunt*`)** — Config, clue hashing (`HMAC-SHA256`), manual marshal verification.
11. **Unsent Letters Moderation (`/admin/letters`, `/api/admin/letters*`)** — Filtering, audited identity view, moderation transitions.
12. **Gallery (`/admin/gallery`, `/api/admin/gallery*`)** — Media upload attachment, approval, showcase flagging.
13. **Memories (`/admin/memories`, `/api/admin/memories*`)** — Story curation and photo links.
14. **Announcements (`/admin/announcements`, `/api/admin/announcements*`)** — Priority/audience publishing & pinning.
15. **Public Content CMS (`/admin/content`, `/api/admin/content*`)** — Structured section blocks & JSON metadata payloads.
16. **Platform Settings (`/admin/settings`, `/api/admin/settings`)** — Categorized JSON config upserts.
17. **Activity & Audit Logs (`/admin/audit-logs`, `/api/admin/audit-logs`)** — Filterable audit viewer with secret redaction.

### Explicitly Out of Scope
- Phase 3 Club Member Portal UI & `/api/club/*` workflows.
- Phase 4 Public Website, Daily IST Reveal & Student Play/Call Experience.

---

## 3. Verification Harness & Coverage Dimensions

- **Backend Integration, Race, DB Constraint & Perf Suite:** `QA/suites/backend-audit.qa.ts` via `QA/suites/vitest.qa.config.ts` (against isolated `@prisma/dev` PostgreSQL).
- **Browser 19-Route Full Sweep (Desktop + Mobile):** `QA/suites/browser-audit.qa.spec.ts` via `scripts/run-e2e.ts --config QA/suites/playwright.qa.config.ts`.
- **Existing Baseline Verification:** `npm run lint`, `npm run typecheck`, `npx tsx scripts/verify-seed.ts`, `npm run test` (`50` tests), `npm run test:e2e` (`6` tests), `npm run build`.
- **Volume/Load Simulation:** Seeded `271` student users and `300+` `AuditLog` entries in QA suite to test truncation limits and measure query latency (`admin/dashboard`, `admin/users`).

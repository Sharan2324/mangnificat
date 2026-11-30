# PHASE 0 AUDIT — Repository Audit, Architecture & Implementation Plan

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  
**Phase:** Phase 0 — Existing Repository Audit  
**Workspace:** `c:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE`  
**Phase Gate Status:** COMPLETE — Awaiting Project-Owner Approval to Begin Phase 1

---

## 1. Phase Objectives

Phase 0 objectives per the Master Prompt:
1. Inspect the actual repository, files, existing architecture, database, authentication, and toolchain without making framework/database/auth assumptions.
2. Identify missing inputs, architectural constraints, and permission/policy decisions requiring project-owner approval.
3. Produce a coherent end-to-end architecture and phased implementation plan covering the Shared Foundation (Phase 1), Admin Portal (Phase 2), Club Member Portal (Phase 3), Public Website & Student Experience (Phase 4), Integration & QA (Phase 5), and Production Readiness (Phase 6).
4. Make no significant code changes during Phase 0.
5. Produce `PHASE_0_AUDIT.md` and `PROJECT_STATUS.md`, then stop and wait for project-owner approval.

### Phase 0 Requirement Checklist

| Requirement | Status | Evidence / Notes |
| --- | --- | --- |
| Inspect actual repository and directory contents | **PASS** | Inspected via PowerShell and `cmd /c dir /a`; workspace contains 0 files and 0 subdirectories. |
| Inspect version control and local runtime environment | **PASS** | Verified Git (`2.55.0`), Node.js (`v24.18.0`), npm/npx (`11.16.0`), corepack (`0.35.0`), Python (`3.13.14`); confirmed `pnpm`, `docker`, `sqlite3`, `psql` are absent from PATH. |
| Verify supplied creative document (`Christmas 2026 — Santa's Christmas Journey`) | **FAIL** | Document is not present in the workspace and was not attached to the prompt. Flagged as a missing dependency awaiting owner input. |
| Prepare shared foundation & full-platform architecture plan | **PASS** | Documented in Sections 14–16 of this audit and in `PROJECT_STATUS.md`. |
| Identify missing role/permission & operational decisions | **PASS** | Documented explicit decision items awaiting owner approval before Phase 1 coding begins. |
| Avoid significant code changes during Phase 0 | **PASS** | Zero application/code files created or modified; only `PHASE_0_AUDIT.md` and `PROJECT_STATUS.md` created. |
| Generate `PHASE_0_AUDIT.md` and `PROJECT_STATUS.md` | **PASS** | Both files generated at repository root. |

---

## 2. Implemented Features

- **None (Phase 0 Audit Only).**
- Completed full repository discovery, local environment capability audit, domain modeling blueprint, RBAC permission matrix draft, 6-phase implementation roadmap, and decision register for project-owner sign-off.

---

## 3. Files Created, Modified, and Deleted

| Action | File | Purpose |
| --- | --- | --- |
| Created | `PHASE_0_AUDIT.md` | Phase 0 repository audit, architecture blueprint, risk/decision register, and readiness report. |
| Created | `PROJECT_STATUS.md` | Canonical living ledger of architecture, schema plan, routes/APIs plan, RBAC plan, and open decisions. |
| Modified | None | — |
| Deleted | None | — |

---

## 4. Database Changes and Migrations

- **Status:** `NOT TESTED` (No existing database, ORM, schema, or migration directory exists in the workspace).
- **Planned Shared Domain Schema (for Phase 1 approval):**
  - Identity & RBAC: `User`, `Session`, `Role`, `Permission`, `RolePermission`, `UserPermissionOverride`
  - Club Operations: `ClubAssignment`, `ClubTask`
  - Events & Participation: `Event`, `ScheduleItem`, `EventRegistration`, `ParticipationRecord`
  - Interactive Activities: `SecretSantaCampaign`, `SecretSantaParticipant`, `SecretSantaPair`, `TreasureHuntCampaign`, `TreasureHuntClue`, `TreasureHuntProgress`, `UnsentLetter`
  - Media, CMS & Config: `MediaAsset`, `GalleryItem`, `MemoryItem`, `Announcement`, `PublicContentBlock`, `PlatformSetting`
  - Auditing: `AuditLog`

---

## 5. API Endpoints Added or Changed

- **Status:** `NOT TESTED` (No existing API endpoints exist in the repository).
- Planned unified API surface (to be built in Phases 1–4 under one shared backend):
  - `/api/health` — Readiness/liveness & DB connectivity check (Phase 1)
  - `/api/auth/*` — Sign in, sign out, current session, student registration, password update/reset (Phase 1)
  - `/api/admin/*` — Administrative CRUD, moderation, Secret Santa matching, audit logs, settings, reports (Phase 2)
  - `/api/club/*` — Scoped club member dashboard, tasks, assigned events, check-in, participation updates, submissions (Phase 3)
  - `/api/public/*` & `/api/student/*` — Public published events, schedule, gallery, memories, announcements, CMS content, student registrations, Secret Santa participant view, Treasure Hunt clue submission, Unsent Letters (Phase 4)

---

## 6. Authorization and Permission Changes

- **Status:** `NOT TESTED` (No existing authorization layer exists).
- **Proposed RBAC Model (Awaiting Approval):**
  - Four baseline roles: `ADMIN`, `CLUB_MEMBER`, `STUDENT`, `GUEST` (unauthenticated).
  - Granular permission strings (`resource:action`) stored in DB and resolved server-side via a unified policy engine (`requireAuth`, `requirePermission`, `requireAssignmentScope`).
  - Backend-enforced ownership and scope boundaries:
    - `GUEST`: Read-only access to published public data (`PUBLISHED` events, approved gallery/memories/letters, public announcements, public CMS/settings).
    - `STUDENT`: Public access + own profile, own event registrations, own participation history, own Secret Santa giver-to-receiver match (strictly isolated), own Treasure Hunt progress, content/letter submissions.
    - `CLUB_MEMBER`: Explicit assigned permissions + `ClubAssignment` scope (e.g., check-in and participation updates ONLY for assigned events; cannot access Secret Santa pairings or system settings unless explicitly authorized).
    - `ADMIN`: Permission-backed administrative operations across platform modules with full audit logging.

---

## 7. Automated Tests Executed

- **Status:** `NOT TESTED`
- Reason: Repository is empty (greenfield); no test runner, package manifest, or source code exists yet. Test infrastructure (unit, integration, DB, authorization, validation, and E2E/accessibility tests) will be initialized in Phase 1.

---

## 8. Test Results

- **Status:** `NOT TESTED` (No tests exist or were run in Phase 0).

---

## 9. Lint and Type-Check Results

- **Status:** `NOT TESTED` (No language/build configuration exists in the repository yet).

---

## 10. Production Build Results

- **Status:** `NOT TESTED` (No application codebase exists in the repository yet).

---

## 11. Browser Verification Results

- **Status:** `NOT TESTED` (No frontend application or server exists in the repository yet).

---

## 12. Desktop, Tablet, and Mobile Observations

- **Status:** `NOT TESTED` (Planned for verification via Playwright across desktop `1440x900`, tablet `768x1024`, and mobile `390x844` viewports starting in Phase 2).

---

## 13. Security and Accessibility Observations

- **Baseline Observations & Required Controls (Phase 1+):**
  - **Privacy Isolation:** Secret Santa pairings (`SecretSantaPair`), Treasure Hunt clue answer keys (`TreasureHuntClue.answerHash`), student contact details, and moderation flags must never leak into public/unscoped API responses or SSR serialized props.
  - **Server-Side Enforcement:** Every mutation and protected read must check authenticated session + permission + assignment scope on the backend; frontend visibility checks are purely UX.
  - **Session Security:** Prefer DB-backed HTTP-only, `SameSite=Lax`, `Secure` (in production) session cookies so role revocation and account suspension apply immediately.
  - **Input & Upload Safety:** Validate all payloads with shared Zod schemas; inspect uploaded file magic bytes, enforce size/type caps, sanitize SVG/HTML outputs, and never render untrusted HTML with `dangerouslySetInnerHTML`.
  - **Rate Limiting & Audit Trail:** Rate-limit login, signup, Treasure Hunt guesses, and public submissions; log sensitive operations to append-only `AuditLog`.
  - **Accessibility & 2D-Only Rule:** All public storybook illustrations and animations (Phase 4) must remain strictly 2D (SVG, CSS, sprites, React, selective GSAP), honor `prefers-reduced-motion`, preserve keyboard navigation and screen-reader semantics, and never block forms/navigation.

---

## 14. Known Bugs and Unresolved Issues

1. **Empty / Uninitialized Repository (Finding, Expected for Greenfield):**
   - `C:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE` has 0 files and no `.git` repository. No framework, database, or auth provider exists to inspect.
2. **Missing Creative Source Document (Blocking Phase 4; Impacts Phase 1–2 CMS Modeling):**
   - The prompt states: *"Use the supplied creative document: Christmas 2026 — Santa's Christmas Journey as the primary source of truth for the public experience."*
   - This file/document was **not found** in the workspace and was **not included** in the prompt.
3. **Local Database Tooling Absent:**
   - Verified `docker`, `psql`, and `sqlite3` CLI are not installed on PATH. Database provisioning strategy (local SQLite vs local/cloud PostgreSQL) must be approved before Phase 1 setup.
4. **Package Manager Choice:**
   - `npm` (`11.16.0`) and `corepack` (`0.35.0`) are installed; `pnpm` is not installed/enabled on PATH.

---

## 15. Dependencies and Assumptions

### Verified Environment Inventory
| Tool / Runtime | Verified Status | Version / Details |
| --- | --- | --- |
| Workspace Path | Exists (Empty) | `C:\Users\Sharan Biju\Documents\doc\MCA\mmm\MAGNIFICATE` (0 files, ~19.56 GB free) |
| Git | Installed | `git version 2.55.0.windows.5` (no `.git` initialized yet) |
| Node.js | Installed | `v24.18.0` |
| npm / npx | Installed | `11.16.0` |
| corepack | Installed | `0.35.0` |
| pnpm | Not Installed | Command not recognized |
| Python | Installed | `Python 3.13.14` |
| Docker | Not Installed | Command not recognized |
| SQLite CLI (`sqlite3`) | Not Installed | Command not recognized (Node packages like `better-sqlite3` / Prisma SQLite driver still usable without CLI) |
| PostgreSQL CLI (`psql`) | Not Installed | Command not recognized |

### Recommended Architecture Proposal (Pending Project-Owner Approval)
Because the project is greenfield, we must not lock in a stack without approval. The recommended single-platform architecture is:

1. **Unified Full-Stack Framework:** **Next.js (App Router) + TypeScript**
   - Single repository and single running server serving:
     - Public Website & Student Portal (`/`, `/events`, `/schedule`, `/gallery`, `/memories`, `/letters`, `/announcements`, `/student/*`)
     - Admin Portal (`/admin/*`)
     - Club Member Portal (`/club/*`)
     - Unified Backend API (`/api/*`) + shared server domain services (`src/server/services/*`)
   - Guarantees zero duplicated business logic across the 3 portals.
2. **Database & ORM:** **Prisma ORM** (or Drizzle) with:
   - *Option A (Recommended Production Parity):* **PostgreSQL** (requires a connection URL via local Postgres install or cloud Postgres such as Neon/Supabase, or Docker).
   - *Option B (Zero-Install Local Dev):* **SQLite** via Prisma/LibSQL for Phase 1–5 local development and testing, keeping schema portable (avoiding dialect-specific JSON/array tricks where incompatible) for PostgreSQL production deployment. *(Note: Prisma schema provider switch requires care or maintaining dual/compatible migrations; Drizzle or Postgres-first avoids migration drift.)*
3. **Authentication & Authorization:**
   - DB-backed HTTP-only cookie sessions + Node `crypto.scrypt` / `argon2` password hashing + custom `requirePermission` & scope middleware (`src/server/auth/*`).
   - Built-in CSRF protection, session revocation, account status enforcement, and audit logging.
4. **Validation & Type Safety:** **Zod** schemas shared across client forms and API handlers + strict TypeScript (`strict: true`).
5. **UI, Styling & 2D Storybook:** **Tailwind CSS** + accessible semantic components + **GSAP** (selective, 2D SVG/DOM only; zero Three.js/WebGL).
6. **File & Media Storage:** Pluggable `StorageProvider` (`LocalDiskStorageProvider` for local dev + S3/R2-ready adapter for production), with strict MIME/magic-byte validation.
7. **Testing Stack:** **Vitest** (unit, validation, RBAC, DB & API integration tests) + **Playwright** (E2E flows across all 3 portals, responsive viewports, and `@axe-core/playwright` accessibility checks).

---

## 16. Next-Phase Readiness

**Phase 0 Readiness for Phase 1:** **PARTIAL (Blocked on Project-Owner Decisions & Creative Doc Availability Notice)**

Phase 0 audit is complete, and the architectural plan is ready. **Phase 1 cannot begin until the project owner approves:**
1. **Tech Stack & Package Manager:** Confirm Next.js (App Router, TypeScript) + Tailwind + Zod + Vitest + Playwright, and `npm` vs enabling `pnpm`.
2. **Database Strategy:** Confirm PostgreSQL (provide local/cloud DB path or install Postgres) vs SQLite-first local dev.
3. **Authentication & Student Onboarding Rules:** Confirm credential flow (email/password + optional college-email restriction / roster pre-seeding / OAuth) and whether Unsent Letters allow anonymous Guest posts or require Student login.
4. **Permission & Operational Policies:** Confirm Club Member permission boundaries, Secret Santa strict admin-only pairing visibility, and Treasure Hunt mode (individual vs team).
5. **Git Initialization & Storage/Email Dev Defaults:** Confirm `git init` in workspace and local-disk media storage + DB/console email outbox for dev.
6. **Creative Document:** Confirm when `Christmas 2026 — Santa's Christmas Journey` will be provided (recommended before Phase 2 CMS/content modeling; mandatory before Phase 4).

Once approved, **Phase 1 (Shared Application Foundation)** will initialize the codebase, database schema, migrations, authentication, RBAC engine, shared validation, media/file service, logging/audit service, error handling, and test infrastructure.

---

## 17. Project Brief Addendum (2026-11-28 — Magnificat 2026 Public Countdown Requirement)

- **Scope & Restriction:** Added as an **inspection-only brief & architecture addendum** without modifying application code, database schemas, authentication, or deployment configuration (pending explicit approval before implementation).
- **Summary of Architecture Integration:** A public, unauthenticated Magnificat 2026 countdown belongs prominently on the homepage ([`src/app/page.tsx`](./src/app/page.tsx)), reusing the existing `PlatformSetting` configuration model (`event.festival_dates`, extended to support a configurable `Asia/Kolkata` opening timestamp `openingAtIso` and explicit `openingConfirmed` state rather than inventing an opening time), shared calculation separation in [`src/lib/festival/days.ts`](./src/lib/festival/days.ts), CMS branding & reduced-motion infrastructure, and a purple/gold visual upgrade replacing the countdown timer cleanly with a celebratory Event-Live state once the confirmed opening timestamp is reached.
- **Detailed Architecture & Gap Analysis:** See [`COUNTDOWN_REQUIREMENT_ARCHITECTURE_BRIEF.md`](./COUNTDOWN_REQUIREMENT_ARCHITECTURE_BRIEF.md) and [`PROJECT_STATUS.md`](./PROJECT_STATUS.md).

# PHASE 2 DEFECTS — Complete Admin Portal

**Project:** Magnificate — Christmas 2026 College Event Platform  
**Audit Date:** 2026-11-26  
**Confirmed Phase 2 Defects:** `9` total (`4 HIGH`, `4 MEDIUM`, `1 LOW`)

---

## MAG-P2-DEF-001 — Secret Santa Rematch Overwrites `MATCHED` Campaign & Lacks Row Lock
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 2 — Secret Santa Administration ([src/server/services/secret-santa.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/secret-santa.service.ts#L439-L536))
- **Description:** `runSecretSantaMatching()` only checks `campaign.status === "COMPLETED"` (`line 462`), allowing subsequent calls while `status === "MATCHED"` to silently delete all existing pairings and generate completely different pairings. Furthermore, `tx.secretSantaCampaign.findUnique` acquires no `SELECT ... FOR UPDATE` lock.
- **Preconditions:** Active club Secret Santa campaign with >= 2 eligible club participants.
- **Exact reproduction steps:**
  1. Execute `POST /api/admin/secret-santa/{id}/match` concurrently (or sequentially twice while `status === "MATCHED"`).
- **Expected behavior:** Second match request is blocked with `409 Conflict` / `400 Bad Request` once status is `MATCHED` (unless explicitly reset before reveal), and concurrent execution uses `SELECT ... FOR UPDATE`.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L102-L114): concurrent requests returned `[200, 200]`, and rematching an already-`MATCHED` campaign returned `200 OK`, silently overwriting pairings.
- **Impact:** Participants who already viewed/received gift targets can silently get reassigned someone else mid-event.
- **Root cause:** Missing `SELECT ... FOR UPDATE` row lock and missing `if (campaign.status !== "OPEN")` / `"MATCHED"` transition guard.
- **Recommended correction:** Lock the `SecretSantaCampaign` row via `SELECT id, status, "clubId" FROM "SecretSantaCampaign" WHERE id = $1 FOR UPDATE`, reject rematching when `status !== "OPEN"` (`409`), and add an audited explicit rematch confirmation flow only if `revealAllowed === false` everywhere.
- **Regression test required:** Concurrency test asserting 2 parallel matches yield `[200, 409]` and subsequent match on `MATCHED` rejects `409`.

---

## MAG-P2-DEF-002 — React Hydration Failures Across Unlocalized Timestamp Tables
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 2 — Admin UI Components ([AdminDashboardClient.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/AdminDashboardClient.tsx#L183), [AuditLogsViewer.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/AuditLogsViewer.tsx#L132), [EventsManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/EventsManager.tsx#L651), [LettersModerationManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/LettersModerationManager.tsx#L128), [ParticipationManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/ParticipationManager.tsx#L382), [RegistrationsManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/RegistrationsManager.tsx#L224), [StudentsManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/StudentsManager.tsx#L391))
- **Description:** Seven Admin client components call unparameterized `new Date(...).toLocaleString()`, causing React SSR HTML (`en-IN` `26/11/2026`) to disagree with client Chromium (`en-US` `11/26/2026 AM`) and throw uncaught React hydration mismatch errors whenever rows exist.
- **Preconditions:** At least one row with timestamp (`AuditLog`, `Event`, `UnsentLetter`, `ParticipationRecord`, `EventRegistration`, or `Invitation`) rendered on SSR load.
- **Exact reproduction steps:**
  1. Log into Admin Portal on Chromium (`qa-desktop` or `qa-mobile`).
  2. Navigate to `/admin` or `/admin/audit-logs`.
- **Expected behavior:** Identical deterministic SSR and browser timestamp output (`0` hydration errors).
- **Actual behavior:** Confirmed in [browser-audit-evidence-qa-desktop.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/browser-audit-evidence-qa-desktop.json#L62-L75) & [qa-mobile.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/browser-audit-evidence-qa-mobile.json#L62-L75): `Uncaught Error: Hydration failed because the server rendered text didn't match the client` on `/admin` and `/admin/audit-logs` (`SSR: 26/11/2026` vs `Client: 11/26/2026 AM`), forcing React full-tree regeneration.
- **Impact:** Console/runtime crashes, degraded hydration performance, inconsistent IST vs UTC displays on production cloud nodes, and triggers Next dev error overlays / axe side effects.
- **Root cause:** Reliance on host/browser implicit default locale & timezone in `.toLocaleString()`.
- **Recommended correction:** Create one shared `formatIstDateTime(iso: string)` helper using fixed `"en-IN"` + `timeZone: "Asia/Kolkata"` in `Intl.DateTimeFormat` and replace all 7 `.toLocaleString()` calls.
- **Regression test required:** Playwright E2E test asserting `pageErrors.length === 0` with seeded rows across all 7 pages under explicit `locale: "en-US"`.

---

## MAG-P2-DEF-003 — Non-Atomic Check-Then-Act Transactions in Treasure Hunt & Participation Sync (TOCTOU Risk)
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 2 — Treasure Hunt & Participation ([src/server/services/treasure-hunt.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/treasure-hunt.service.ts#L481-L532), [src/server/services/participation.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/participation.service.ts#L257-L302))
- **Description:**
  - `marshalVerifyClue()` reads `existingProgress` (`findUnique`), checks `existingProgress?.status !== "SOLVED"`, and increments `participant.score` without row locking (`SELECT ... FOR UPDATE`) or conditional atomic `UPDATE ... WHERE status <> 'SOLVED'`.
  - `syncCheckedInRegistrationsToParticipation()` queries `existingRecords` without locking the parent `Event` row or having a unique DB constraint on `(userId, eventId, activityType)`, then calls `createMany()`.
- **Preconditions:** Two marshals/admins click Verify / Sync concurrently across workers or overlapping DB connections.
- **Exact reproduction steps:** Execute two overlapping concurrent transactions invoking `marshalVerifyClue()` (`isCorrect: true`) on an `UNLOCKED` clue or `syncCheckedInRegistrationsToParticipation()` on a checked-in event.
- **Expected behavior:** Row lock (`FOR UPDATE`) or atomic unique/conditional SQL guarantees score/record is awarded strictly once under any thread schedule.
- **Actual behavior:** **Honest Distinction:** In our single-process 2-way local `Promise.all` probe ([backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L75-L99)), transactions staggered and completed with `actualDbScore = 50` and `createdRowsForSingleCheckin = 1`; however, static code inspection proves both functions run under `READ COMMITTED` with zero `FOR UPDATE` locks, zero atomic `WHERE` claim updates, and zero unique index protection, leaving a confirmed TOCTOU race window under true concurrent load.
- **Impact:** Duplicate Treasure Hunt points (corrupting leaderboard) or duplicated participation credits/leaderboard totals.
- **Root cause:** Plain `READ COMMITTED` read-then-write checks without PostgreSQL locking or conditional uniqueness.
- **Recommended correction:** Use `SELECT ... FOR UPDATE` on `TreasureHuntProgress`/`Event`, make point awards conditional on `updateMany({ where: { clueId, participantId, status: { not: "SOLVED" } } }).count === 1`, and add a unique constraint / `createMany({ skipDuplicates: true })` for event check-in participation sync.
- **Regression test required:** Concurrent barrier test using two DB transactions holding lock/overlap proving zero double point credits or duplicate rows.

---

## MAG-P2-DEF-004 — Private `MediaAsset` Allowed on Approved Public Gallery & Public Events
- **Severity:** `HIGH`
- **Affected phase & module:** Phase 2 — Gallery & Event Media Validation ([src/server/services/community.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/community.service.ts#L76-L82), [src/server/services/event.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/event.service.ts#L83-L91))
- **Description:** Linking a private `MediaAsset` (`isPublic: false`) to an `APPROVED` Gallery item or a `PUBLIC` Event banner succeeds, causing all unauthenticated public visitors and students to receive `403 Forbidden` when fetching the image.
- **Preconditions:** Admin uploads private media (`isPublic: false`).
- **Exact reproduction steps:**
  1. Upload PNG with `isPublic: false` via `POST /api/media`.
  2. Call `POST /api/admin/gallery` referencing that `mediaAssetId` with `moderationStatus: "APPROVED"`.
  3. Request `GET /api/media/{assetId}` unauthenticated.
- **Expected behavior:** Server rejects attaching non-public assets to `APPROVED` Gallery items or `PUBLIC` Events (`400 Bad Request`) or explicitly promotes/separates visibility safely.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L63-L72): Gallery creation succeeded (`201 Created`) while guest image fetch returned `403 Forbidden`.
- **Impact:** Broken public festival images/banners across Phase 4 public pages and security policy mismatch.
- **Root cause:** Services check `{ id, deletedAt: null }` without verifying `isPublic: true` for public targets.
- **Recommended correction:** Require `asset.isPublic === true` when attaching to `PUBLIC` events or `APPROVED` gallery/memory items.
- **Regression test required:** Integration test verifying `POST /api/admin/gallery` (`APPROVED`) rejects `isPublic: false` assets with `400`.

---

## MAG-P2-DEF-005 — Registration Update Permits `CANCELLED` + `checkedIn: true` & Bypasses Capacity
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 2 — Registration Management ([src/server/services/event.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/event.service.ts#L1042-L1105))
- **Description:** `adminUpdateRegistration()` allows setting contradictory `status: "CANCELLED"` alongside `checkedIn: true` (`checkedInAt != null`) and confirms waitlisted attendees without validating `event.capacity`.
- **Preconditions:** Existing registration on an event.
- **Exact reproduction steps:** Send `PATCH /api/admin/registrations` with `{ registrationId, status: "CANCELLED", checkedIn: true }`.
- **Expected behavior:** Rejects check-in on `CANCELLED`/`REJECTED` registrations (`400`) and enforces capacity (unless explicit admin capacity override flag is audited).
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L42-L50): returned `200 OK`.
- **Impact:** Corrupted check-in attendance counts and inadvertent overselling above room capacity.
- **Root cause:** `adminUpdateRegistration()` updates both fields independently without state invariants or capacity lock.
- **Recommended correction:** Reject `checkedIn: true` unless resulting status is `CONFIRMED`/`PENDING`, clear `checkedInAt` on `CANCELLED`/`REJECTED`, and check capacity inside `SELECT ... FOR UPDATE` when promoting to `CONFIRMED`.
- **Regression test required:** Integration test asserting `400` on `CANCELLED` + `checkedIn: true` and checking capacity enforcement.

---

## MAG-P2-DEF-006 — Daily Schedule Accepts Out-of-Festival Dates, Venue Overlaps & Uses UTC Slice
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 2 — Daily Schedule ([src/server/services/schedule.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/schedule.service.ts#L80-L105), [src/components/admin/ScheduleManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/ScheduleManager.tsx#L73))
- **Description:** `createScheduleItem()` / `updateScheduleItem()` accept dates outside Dec 1–12, 2026 (e.g., `2027-02-15`) and overlapping same-venue time ranges. Additionally `ScheduleManager.tsx:73` extracts edit dates via `row.dayDate.slice(0, 10)` on UTC ISO strings instead of `Asia/Kolkata`.
- **Preconditions:** Authenticated `ADMIN`.
- **Exact reproduction steps:** Post schedule slot with `dayDate: "2027-02-15"`, then post two slots at `venue: "Main Stage"` (`10:00-11:30` and `10:30-12:00`).
- **Expected behavior:** Enforce Dec 1–12, 2026 window (or configurable festival dates), detect venue time conflicts, and format dates in `Asia/Kolkata`.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L52-L60): `outOfWindowStatus: 201`, `overlapStatus: 201`.
- **Impact:** Double-booked venues, off-festival garbage schedule slots, and off-by-one day edits around UTC/IST midnight boundaries.
- **Root cause:** Missing festival range & venue overlap queries in `schedule.service.ts` and raw `.slice(0, 10)` in UI.
- **Recommended correction:** Validate `dayDate` against Dec 1–12, 2026 (`Asia/Kolkata`), add conflict check on matching `(dayDate, venue, overlapping interval)`, and use IST date helper in `ScheduleManager.tsx`.
- **Regression test required:** Unit/integration tests for Dec 1–12 bounds, venue conflict rejection, and IST boundary date edits.

---

## MAG-P2-DEF-007 — Unpaginated Hardcoded `take` Caps Truncate Datasets > 250 Records
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 2 — List Endpoints ([user.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/user.service.ts), [audit-query.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/audit-query.service.ts#L23-L50), [participation.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/participation.service.ts#L32), [event.service.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/server/services/event.service.ts))
- **Description:** Admin listing endpoints cap results silently (`take: 100/200/250/300`) with zero `page`/`cursor`/`totalCount` pagination controls. Also `GET /api/admin/audit-logs?limit=abc` ignores `NaN` silently (`Number.isFinite(limit)` -> defaults `100`) instead of `400`.
- **Preconditions:** > 250 students or > 250 audit log records in DB.
- **Exact reproduction steps:**
  1. Seed 271 student users and 300+ audit log rows.
  2. Call `GET /api/admin/students` and `GET /api/admin/audit-logs?limit=500`.
- **Expected behavior:** Paginated responses (`page`, `pageSize`, `total`, or `nextCursor`) allowing access to all records; invalid query numeric params return `400`.
- **Actual behavior:** Confirmed in [backend-audit-evidence.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/QA/evidence/backend-audit-evidence.json#L154-L164): `totalStudentsInDb: 271`, `studentsReturned: 250`, `auditLogsReturnedCapped: 250`.
- **Impact:** Admins cannot browse or view records beyond row 250 in college-wide rollouts (>250 students/logs).
- **Root cause:** Fixed `take` queries implemented without pagination query DTOs or UI pager components.
- **Recommended correction:** Add shared cursor/page pagination helper across list endpoints (`users`, `students`, `events`, `registrations`, `participation`, `letters`, `audit-logs`, `media`) with `total` indicator in `ResponsiveTable`.
- **Regression test required:** Integration test inserting 270+ students verifying page 1 + page 2 retrieve every record cleanly.

---

## MAG-P2-DEF-008 — Incomplete Admin CRUD UI Actions (`EventAssignments`, `Participation`, `Letters`, `TreasureHunt`)
- **Severity:** `MEDIUM`
- **Affected phase & module:** Phase 2 — Admin UI Modules ([EventsManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/EventsManager.tsx#L755-L838), [ParticipationManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/ParticipationManager.tsx#L370-L413), [LettersModerationManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/LettersModerationManager.tsx#L160-L178), [TreasureHuntManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/TreasureHuntManager.tsx#L51-L100))
- **Description:** Four Admin UI views omit full edit/delete workflows despite underlying entity lifecycles:
  1. `EventsManager` can assign coordinators (`POST`) but cannot list/remove assigned coordinators from UI (`DELETE /api/admin/events/[id]/assignments` absent).
  2. `ParticipationManager` lacks an inline Edit button despite `PATCH /api/admin/participation/[id]` existing in backend.
  3. `LettersModerationManager` only approves/rejects; no delete/purge control exists.
  4. `TreasureHuntManager` lacks edit controls for existing hunts and clues.
- **Preconditions:** Authenticated `ADMIN` managing entities via UI.
- **Exact reproduction steps:** Open `/admin/events`, `/admin/participation`, `/admin/letters`, `/admin/treasure-hunt` and inspect action controls on existing records.
- **Expected behavior:** Complete CRUD controls for managing/correcting mistakes in Admin UI.
- **Actual behavior:** Confirmed in source inspection: referenced controls/routes are absent.
- **Impact:** Admins must delete/recreate participation or clues or cannot unassign misassigned event coordinators without DB edits.
- **Root cause:** Partial UI surfacing during Phase 2 delivery.
- **Recommended correction:** Add assignment list + unassign `DELETE`, Participation edit modal/row wiring `PATCH`, Clue/Hunt edit UI, and soft/audited letter delete if policy requires.
- **Regression test required:** Playwright tests covering unassign coordinator, edit participation points, and edit treasure hunt clue.

---

## MAG-P2-DEF-009 — Responsibility Delete Lacks ConfirmDialog, Inline Invite Doesn't Refresh Table, & `.skip-link` Landmark Rule
- **Severity:** `LOW`
- **Affected phase & module:** Phase 2 — Admin UI Polish & Accessibility ([ClubMembersManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/ClubMembersManager.tsx#L515-L526), [StudentsManager.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/components/admin/StudentsManager.tsx#L168), [src/app/layout.tsx](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/app/layout.tsx#L35))
- **Description:**
  1. `ClubMembersManager.tsx:520` removes `MemberResponsibility` on single click with zero `ConfirmDialog`.
  2. `StudentsManager.tsx:168` mounts `<AdminInvitePanel />` with no refresh callback so new invites require page reload to appear in the Invitations table below.
  3. `@axe-core/playwright` reported moderate `region` violation on `<a class="skip-link visually-hidden">` (outside landmarks in `layout.tsx:35`) on `/admin` and `/admin/audit-logs` alongside the React hydration error.
- **Preconditions:** Open `/admin/club-members` / `/admin/students` / `/admin`.
- **Exact reproduction steps:** Inspect `ClubMembersManager.tsx:520` & `StudentsManager.tsx:168`; run `browser-audit.qa.spec.ts` on `/admin` & `/admin/audit-logs`.
- **Expected behavior:** Confirm destructive tag clicks; auto-refresh table via callback; contain `.skip-link` inside semantic landmark or `<nav>` / `<div role="region">`.
- **Actual behavior:** Single click immediately triggers `DELETE`; table stays stale after inline invite; `axe` flagged `region` (`1` violation) on `/admin` & `/admin/audit-logs`.
- **Impact:** Accidental tag deletion, minor UX confusion, and moderate axe warning on landmark nesting.
- **Root cause:** Missing `ConfirmDialog` state, missing `onIssued` callback prop, and `<a class="skip-link">` placed directly inside `<body>` above `<header>`.
- **Recommended correction:** Add `ConfirmDialog` for responsibility removal, wire `onSuccess` refresh callback on `AdminInvitePanel`, and ensure clean landmark structure alongside fixing `MAG-P2-DEF-002`.
- **Regression test required:** E2E test confirming inline invite updates table immediately and zero `axe` violations across all 19 routes after `Tab` focus.

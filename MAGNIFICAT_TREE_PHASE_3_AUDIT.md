# Magnificat Christmas Tree Feature — Phase 3 Audit Report

**Phase:** 3 — TreeWish Database Schema, Migration, and Backend APIs  
**Status:** COMPLETE — Awaiting Gate 3 approval  
**Completed:** 2026-11-28 (IST)  
**Repository:** `c:/Users/Sharan Biju/Documents/doc/MCA/mmm/MAGNIFICATE`  
**Git HEAD at start:** `fa2fe2f` (unchanged — no commits made)

---

## 1. Repository State at Phase 3 Start

### Git status diagnosis
A prior session reported `git status --short` exit code 1 because PowerShell's `&&` operator is not a valid statement separator in the installed PowerShell version. Using PowerShell's `;` separator and `git rev-parse --show-toplevel` confirmed the working tree is valid at `C:/Users/Sharan Biju/Documents/doc/MCA/mmm/MAGNIFICATE`.

### Pre-existing files preserved
All pre-existing modified files (`M`, 76 files) and untracked files (`??`) from Phases 0–2 and earlier milestones were preserved intact without reverting or overwriting unrelated work.

---

## 2. Schema Changes (`prisma/schema.prisma`)

### 2.1 New enums
- `OrnamentType` (14 values): `CLASSIC_BAUBLE`, `HEART`, `GIFT`, `STAR`, `BOW`, `SNOWFLAKE`, `BELL`, `CANDY_CANE`, `PINECONE`, `MUG`, `ROCKING_HORSE`, `CMS_LOGO`, `CHOIR_WINDOW`, `MAGNIFICAT` — exact match to `ORNAMENT_TYPES` in `src/lib/validation/tree-wish-schemas.ts`.
- `TreeWishModerationStatus` (2 values): `PUBLISHED`, `HIDDEN_BY_MODERATOR`.

### 2.2 New models
- **`TreeConfiguration`**: singleton capacity-lock row (`id: String @id @default("singleton")`, `wishCount: Int @default(0)`, `lockedAt: DateTime?`, `updatedAt: DateTime @updatedAt`).
- **`TreeWish`**:
  - `id: String @id @default(uuid()) @db.Uuid`
  - `authorId: String @unique @db.Uuid` (one permanent wish per eligible user)
  - `slotIndex: Int @unique` (permanent slot `1–150`, never reassigned)
  - `ornamentType: OrnamentType`
  - `message: String`
  - `displayName: String?` (`null` projects to `"Anonymous CMS Member"` in public DTOs)
  - `moderationStatus: TreeWishModerationStatus @default(PUBLISHED)`
  - `moderatedById: String? @db.Uuid`, `moderatedAt: DateTime?`, `moderationReason: String?`
  - `createdAt: DateTime @default(now())`, `updatedAt: DateTime @updatedAt`
  - Relations: `author -> User` (`onDelete: Restrict`), `moderatedBy -> User?` (`onDelete: SetNull`)
  - Indexes: `@@index([moderationStatus])`, `@@index([slotIndex])`

### 2.3 `User` model additions
Added `treeWish TreeWish? @relation("TreeWishAuthor")` and `moderatedTreeWishes TreeWish[] @relation("TreeWishModeratedBy")`.

---

## 3. Migration & SQL Review

- **Migration file:** `prisma/migrations/20261129000000_tree_wish/migration.sql`
- **Database availability:** Host PostgreSQL at `127.0.0.1:5432` was unreachable (`P1001`), and `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` also attempted a shadow DB connection at `127.0.0.1:51215` (`P1001`). Therefore the migration was authored manually from the Prisma schema diff and **has NOT been applied to the host or production database**.
- **Isolated test DB application:** The migration **did apply cleanly** via `prisma migrate deploy` inside the isolated `@prisma/dev` PostgreSQL (PGlite) server during `tests/integration/tree-wish.test.ts`.
- **SQL-to-Schema verification (line-by-line):**
  1. Enums `OrnamentType` (14 values) and `TreeWishModerationStatus` (2 values) match `prisma/schema.prisma`.
  2. `TreeConfiguration`: `id TEXT NOT NULL DEFAULT 'singleton'`, `wishCount INTEGER NOT NULL DEFAULT 0`, `lockedAt TIMESTAMP(3)`, `updatedAt TIMESTAMP(3) NOT NULL`, `PRIMARY KEY ("id")`, plus idempotent singleton seed (`INSERT ... ON CONFLICT ("id") DO NOTHING`).
  3. `TreeWish`: `"id" UUID NOT NULL` (corrected from an earlier `TEXT` draft to match `@db.Uuid`), `"authorId" UUID NOT NULL`, `"slotIndex" INTEGER NOT NULL`, `"ornamentType" "OrnamentType" NOT NULL`, `"message" TEXT NOT NULL`, `"displayName" TEXT`, `"moderationStatus" "TreeWishModerationStatus" NOT NULL DEFAULT 'PUBLISHED'`, `"moderatedById" UUID`, `"moderatedAt" TIMESTAMP(3)`, `"moderationReason" TEXT`, `"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`, `"updatedAt" TIMESTAMP(3) NOT NULL`.
  4. Constraints & indexes: `PRIMARY KEY ("id")`, `CHECK ("slotIndex" >= 1 AND "slotIndex" <= 150)`, `UNIQUE INDEX "TreeWish_authorId_key"`, `UNIQUE INDEX "TreeWish_slotIndex_key"`, `INDEX "TreeWish_moderationStatus_idx"`, `INDEX "TreeWish_slotIndex_idx"`.
  5. Foreign keys: `TreeWish_authorId_fkey` (`ON DELETE RESTRICT ON UPDATE CASCADE`), `TreeWish_moderatedById_fkey` (`ON DELETE SET NULL ON UPDATE CASCADE`).
  6. **Safety:** Additive only. Zero `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or history rewrites.
  7. **Unverified note:** Because `prisma migrate diff` failed with `P1001` in this environment, exact automated CLI diff equivalence against a live host shadow DB remains unverified until `npx prisma migrate deploy` is run against staging/host PostgreSQL.

---

## 4. Concurrency & Capacity Strategy

Implemented in `src/server/services/tree-wish.service.ts` (`submitTreeWish`):

1. **Row lock:** Inside `prisma.$transaction(..., { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 })`, ensures the `"TreeConfiguration"` `'singleton'` row exists and executes `SELECT "wishCount" FROM "TreeConfiguration" WHERE "id" = 'singleton' FOR UPDATE`.
   - *Review fix:* Changed isolation level from `Serializable` to `ReadCommitted`. With `FOR UPDATE` on `'singleton'`, concurrent transactions serialize cleanly on the row lock and re-read committed state after lock acquisition without spurious PostgreSQL `40001` serialization failures.
2. **Capacity check:** Rejects with `ConflictError` (409) if `wishCount >= 150`.
3. **One-wish-per-user guard:** Checks `tx.treeWish.findUnique({ where: { authorId } })` inside the lock and throws `ConflictError` (409) if present.
4. **Slot allocation:** Queries `SELECT "slotIndex" FROM "TreeWish" ORDER BY "slotIndex"` inside the lock and assigns the smallest unused slot in `1..150`.
5. **Storage safety net:** `UNIQUE INDEX "TreeWish_authorId_key"` and `UNIQUE INDEX "TreeWish_slotIndex_key"` catch any unexpected race via Prisma `P2002` -> `ConflictError`.
6. **Atomic counter & audit:** Increments `TreeConfiguration.wishCount` and writes `AuditLog` (`tree_wish.submitted`) inside the same transaction. Failed transactions roll back completely.
7. **Permanent slot ownership:** `moderateTreeWish` only updates `moderationStatus`, `moderatedById`, `moderatedAt`, and `moderationReason`. It never deletes rows, changes `slotIndex`/`authorId`, or decrements `wishCount`.

---

## 5. Authorization, Privacy & API Contracts

### 5.1 Authorization services reused
- `requireClubCommunityAndGalleryAccess(actor)` / `canAccessClubCommunityAndGallery(actor)` from `src/lib/permissions/policy.ts` — allows `ADMIN` or active `CLUB_MEMBER` with active organizing-club membership (`isOrganizingClub === true && clubIsActive !== false`). Rejects guests (`401` via `requireAuthenticatedUser()`), `STUDENT`, non-organizing `CLUB_MEMBER`, and inactive members (`403 ForbiddenError`).
- `requireRole(actor, "ADMIN")` for moderation (`moderateTreeWish`, `listAllTreeWishesAdmin`).
- `enforceRateLimit` (`tree_wish:submit:${userId}`, 5 attempts / 600s) from `src/lib/auth/rate-limit.ts`.
- `recordAuditLog` from `src/server/services/audit.service.ts` for submissions (`tree_wish.submitted`) and moderation (`tree_wish.hidden`, `tree_wish.published`).
- Phase 1 Zod schemas (`createTreeWishSchema`, `moderateTreeWishSchema`) reused from `src/lib/validation/tree-wish-schemas.ts`.

### 5.2 API Routes
| Route | Method | Auth | Response Contract |
|---|---|---|---|
| `/api/tree-wishes` | `GET` | Public | `PublicTreeWishDto[]` (`PUBLISHED` only; `id`, `ornamentType`, `message`, `displayName`, `slotIndex`, `createdAt`) |
| `/api/tree-wishes` | `POST` | Authenticated + organizing-club / `ADMIN` | `201` `PublicTreeWishDto` |
| `/api/tree-wishes/my` | `GET` | Authenticated | `MyTreeWishStatusDto` (`hasWish`, `eligibilityStatus`, `wish`) |
| `/api/admin/tree-wishes` | `GET` | Authenticated + `ADMIN` | `AdminTreeWishDto[]` (all wishes, includes author & moderation metadata) |
| `/api/admin/tree-wishes/[id]` | `PATCH` | Authenticated + `ADMIN` | `AdminTreeWishDto` |

Public DTOs (`PublicTreeWishDto`) explicitly project only safe fields and never expose `authorId`, `author`, `email`, `moderationReason`, or `moderatedById`.

---

## 6. Verification Results (Verified Against Actual Execution)

1. **`npx prisma validate`**: **PASS** (exit code `0`)
2. **`npx tsc --noEmit`**: **PASS** (exit code `0`, `0` errors)
3. **`npx eslint src/server/services/tree-wish.service.ts src/app/api/tree-wishes/route.ts src/app/api/tree-wishes/my/route.ts src/app/api/admin/tree-wishes/route.ts "src/app/api/admin/tree-wishes/[id]/route.ts" tests/integration/tree-wish.test.ts`**: **PASS** (exit code `0`, `0` errors, `0` warnings)
4. **`npx vitest run tests/integration/tree-wish.test.ts`**: **PASS** (exit code `0`, **`31 / 31` tests passed** in `39.56s` against isolated `@prisma/dev` PostgreSQL with `20261129000000_tree_wish` applied after the final code edit):
   - Authorization (7 tests)
   - Validation (7 tests)
   - Slot allocation & idempotency (4 tests)
   - Capacity enforcement including 150-cap & 151st wish rejection and hidden-slot permanence (3 tests)
   - Privacy / public DTO (3 tests)
   - Moderation & audit logging (2 tests)
   - `getMyWishStatus` (1 test)
   - Real concurrency against PostgreSQL: `N=10` parallel distinct users (`10` unique slots), `5` parallel same-user requests (`1` created, `4` `ConflictError`), `148` existing + `5` parallel requests (`2` created at slots `149–150`, `3` `ConflictError`, total `150`) (3 tests)
   - HTTP API route handlers with real session cookies across all 4 endpoints (1 test)
5. **`npx vitest run tests/unit/tree-wish.test.ts tests/unit/tree-renderer.test.ts tests/unit/countdown-homepage.test.ts`**: **PASS** (**`3 / 3` files, `68 / 68` tests passed** after final edit)
6. **Skipped / Not Run:**
   - `npx prisma migrate dev --name tree_wish --create-only` (`P1001` — host PostgreSQL at `127.0.0.1:5432` unreachable)
   - `npx prisma migrate diff` (`P1001` — shadow DB at `127.0.0.1:51215` unreachable)
   - Host/production migration deployment (explicitly prohibited)
   - `npm run build` and `npm run test:e2e` (not run in Phase 3; no UI/route/page changes)

---

## 7. Files Created or Modified (Phase 3)

### Created
- `prisma/migrations/20261129000000_tree_wish/migration.sql`
- `src/server/services/tree-wish.service.ts`
- `src/app/api/tree-wishes/route.ts`
- `src/app/api/tree-wishes/my/route.ts`
- `src/app/api/admin/tree-wishes/route.ts`
- `src/app/api/admin/tree-wishes/[id]/route.ts`
- `tests/integration/tree-wish.test.ts`
- `MAGNIFICAT_TREE_PHASE_3_AUDIT.md`

### Modified
- `prisma/schema.prisma`
- `tests/setup/test-db.ts`
- `PROJECT_STATUS.md`
- `src/generated/prisma/*` (regenerated by `npx prisma generate`)

### Scope Confirmation
Homepage (`/`), `/countdown`, `TreeCanvas`, 3D renderer, `/tree-preview`, wish submission UI, moderation UI, 2D fallback UI, and production CSP were **not modified**. **Phase 4 was not started.**

---

## 8. Remaining Risks

1. **Host DB migration not yet applied:** `20261129000000_tree_wish` must be reviewed and applied to host/staging PostgreSQL via `npx prisma migrate deploy` when the database is online.
2. **Full E2E / `next build`:** Not re-run in Phase 3 (reserved for UI integration in Phases 4–6).

# Magnificate — Platform Architecture

**Phase:** Phase 2 — Complete Admin Portal  
**Festival Window:** December 1–12, 2026  

---

## 1. Overall Architecture

Magnificate is built as a **single unified full-stack Next.js (App Router, TypeScript) application** connected to a single **PostgreSQL** database via **Prisma ORM**. All three application areas—the **Admin Portal** (Phase 2), **Club Member Portal** (Phase 3), and **Public Website & Student Experience** (Phase 4)—run inside one cohesive application boundary and execute against shared server-side domain services.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Next.js App Router (Single Codebase)                 │
│                                                                         │
│   Admin Portal (/admin)   Club Member Portal (/member)   Public/Student │
│            │                          │                        │        │
│            └──────────────────────────┼────────────────────────┘        │
│                                       ▼                                 │
│            Server Components / Route Handlers (/api/*)                  │
│   (HTTP parsing, CSRF origin check, request ID, response envelopes)     │
│                                       │                                 │
│                                       ▼                                 │
│           Shared Domain Services (src/server/services/*)                │
│  auth · invitation · user · event · letter · media · audit · dashboard  │
│  schedule · club · participation · secret-santa · treasure-hunt         │
│  community (gallery/memories/announcements/content) · settings          │
│                                       │                                 │
│         ┌─────────────────────────────┼─────────────────────────┐       │
│         ▼                             ▼                         ▼       │
│  Authorization & Policy      Zod Validation           Media Storage     │
│  (src/lib/permissions/*)     (src/lib/validation/*)   (src/lib/storage) │
│                                       │                                 │
│                                       ▼                                 │
│                       Prisma ORM + @prisma/adapter-pg                   │
│                                       │                                 │
│                                       ▼                                 │
│                              PostgreSQL Database                        │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Application Layers

| Layer | Directory | Responsibility |
| --- | --- | --- |
| **UI & Pages** | `src/app/`, `src/components/` | Accessible React Server/Client Components; delegates all mutations/data checks to services/APIs. |
| **API Transport** | `src/app/api/`, `src/lib/http/` | `withApiHandler` wrapper enforcing request IDs, same-origin CSRF checks, normalized error responses, and `no-store` caching. |
| **Validation** | `src/lib/validation/` | Shared Zod schemas (`loginSchema`, `createInvitationSchema`, `createEventSchema`, etc.) used across backend handlers and frontend forms. |
| **Auth & Session** | `src/lib/auth/` | `scrypt` password hashing, HMAC-SHA256 token hashing, DB-backed opaque cookie sessions, CSRF verification, DB-backed rate limiting. |
| **RBAC Policy** | `src/lib/permissions/` | Canonical permission catalog, effective permission resolver, role/permission guards, and resource/assignment scope checks (`canAccessEvent`, `canManageAssignedEvent`). |
| **Domain Services** | `src/server/services/` | Transactional business logic, ownership checks, duplicate guards, and mandatory audit logging. |
| **Data Access** | `src/lib/db/`, `prisma/` | Singleton PostgreSQL `PrismaClient` via `pg` + `@prisma/adapter-pg`, schema, migrations, and idempotent RBAC seeding. |
| **Media Storage** | `src/lib/storage/` | `MediaStorageProvider` abstraction (`LocalMediaStorageProvider` in Phase 1), magic-byte validation, and path-traversal protection. |
| **Observability** | `src/lib/logging/`, `src/lib/errors/` | Structured JSON logger with automatic secret redaction and typed `AppError` hierarchy. |

---

## 3. Database Access

- **ORM & Driver:** Prisma `7.10.1` (`prisma-client` generated into `src/generated/prisma`) paired with `@prisma/adapter-pg` and `pg.Pool`.
- **Connection Management:** `src/lib/db/prisma.ts` maintains a hot-reload-safe singleton `PrismaClient` and connection pool keyed by `DATABASE_URL`, with `checkDatabaseHealth()` powering `/api/health`.
- **Migrations & Seeding:** Schema migrations live in `prisma/migrations/`. `prisma/seed.ts` idempotently syncs system roles, permissions, baseline settings, and an optional explicitly configured development admin account.

---

## 4. Authentication Flow

Magnificate uses **custom DB-backed opaque HTTP-only cookie sessions** implemented in `src/lib/auth/` and `src/server/services/auth.service.ts` rather than stateless JWTs or public self-signup flows:

1. **Why selected:**
   - Public self-registration is strictly forbidden; an explicit invitation-driven auth system guarantees no unauthenticated signup route can ever exist.
   - User suspension (`User.status = SUSPENDED`), password resets, or role/permission revocations must take effect **immediately** on the next request; DB-backed sessions allow instant server-side revocation (`Session.revokedAt`).
   - Full integration with Next.js App Router (`cookies()`) and Prisma transactions without beta auth adapter drift.
2. **Sign-in flow:**
   - `POST /api/auth/login` validates input via `loginSchema`, enforces IP and email rate limits, verifies the password using constant-time `crypto.scrypt`, confirms `User.status === "ACTIVE"`, issues a 32-byte random opaque token, stores only its HMAC-SHA256 hash in `Session`, sets an `HttpOnly; SameSite=Lax` cookie (`magnificate_session`), and writes an `AuditLog` entry.
3. **Request resolution:**
   - `getCurrentAuthContext()` hashes the session cookie, verifies the session is active and unexpired and the user is `ACTIVE`, and loads roles, effective permissions, club memberships, and event assignments.
4. **Logout:**
   - `POST /api/auth/logout` marks the DB session `revokedAt = now()` and clears the cookie.

---

## 5. Authorization Flow

Authorization is **deny-by-default** and always enforced on the server:
1. Authentication check (`requireAuthenticatedUser()` -> `401 Unauthorized` if absent/expired/revoked).
2. Role/permission check (`requireRole` / `requirePermission` -> `403 Forbidden`).
3. Resource & scope check:
   - Event visibility/publication (`canAccessEvent`): separates `publicationStatus` from `visibility` (`PUBLIC`, `CLUB_ONLY`, `SELECTED_PARTICIPANTS`).
   - Club assignment scoping (`canManageAssignedEvent`): verifies an active `EventAssignment` matching the target `eventId` and requested capability (`canManageEvent`, `canManageRegistrations`, `canTrackParticipation`).
   - User resource isolation (`canAccessUserResource`): prevents IDOR by restricting profile access to self or callers with `users.read`.

---

## 6. API Conventions

All Route Handlers wrap logic in `withApiHandler(routeLabel, handler)` (`src/lib/http/api-response.ts`):
- Assigns or propagates `x-request-id`.
- Verifies same-origin CSRF rules via `assertSameOriginRequest(request)` on mutating methods (`POST`, `PUT`, `PATCH`, `DELETE`).
- Returns consistent JSON envelopes:
  - Success: `{ ok: true, data: ..., requestId: "..." }`
  - Error: `{ ok: false, error: { code, message, details? }, requestId: "..." }`
- Normalizes `ZodError` (`400`), Prisma unique/not-found/FK errors (`409`/`404`/`400`), `AppError` subclasses, and unexpected `500` errors without leaking internal messages or stack traces.

---

## 7. Storage Abstraction

`MediaStorageProvider` (`src/lib/storage/types.ts`) defines `save`, `read`, and `delete` independent of domain services.
- **Phase 1 Implementation:** `LocalMediaStorageProvider` writes to `LOCAL_UPLOAD_DIR` (`storage/uploads` in dev, gitignored) using random UUID keys (`YYYY/MM/<uuid>.<ext>`).
- **Future Cloud Extension:** Adding S3 or Cloudflare R2 in Phase 6 only requires implementing `MediaStorageProvider` and selecting it in `getMediaStorageProvider()` without changing `media.service.ts` or API routes.

---

## 8. How Future Portals Connect

- **Phase 2 (Admin Portal — Complete, Pre-Phase 3 Corrected):** Implemented `/admin` layout guard + 17 interactive `/admin/*` UI modules and `/api/admin/*` endpoints built atop shared domain services in `src/server/services/*`. Pre-Phase 3 review aligned `SecretSantaCampaign` to club ownership (`clubId` FK + `(clubId, year)` composite uniqueness), added club-scoped coordinator authorization (`canAdministerClubSecretSanta`), enforced active `ClubMembership` participant eligibility, and added privacy-isolated assignment lookup (`getMySecretSantaAssignment`).
- **Phase 3 (Club Member Portal):** Builds `/member/*` pages and `/api/club/*` routes calling the exact same event, registration, participation, club Secret Santa, and media services, filtered by `ClubMembership`, `MemberResponsibility`, and `EventAssignment` guards.
- **Phase 4 (Public Website & Student Portal):** Renders the 2D `Christmas 2026 — Santa's Christmas Journey` experience and student dashboard backed by `GET /api/events`, `POST /api/events/[id]/register`, `GET/POST /api/letters`, and Phase 4 features meeting these explicit acceptance criteria:
  - **Daily Event Publication:** Content for each festival day (December 1–12, 2026) unlocks at midnight (`00:00:00`) in **`Asia/Kolkata`**; previously released days and the archive remain accessible during December 1–12 while future days remain unavailable until their `Asia/Kolkata` release date.
  - **A Call from Christmas:** Supports 3 admin-configured prerecorded voice notes, randomly assigned once per authenticated user and persisted in PostgreSQL so page reloads never regenerate or reassign a different voice note.

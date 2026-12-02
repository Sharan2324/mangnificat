# Magnificat — Local Database Setup Guide (Windows)

This guide summarizes the exact database architecture found in the Magnificat repository and provides step-by-step Windows setup instructions **without requiring system-wide PostgreSQL installation** (Option A, built-in), as well as instructions if you prefer a standard Windows PostgreSQL installation (Option B).

---

## 1. Repository Database Audit Summary

| Item | Observed Repository Configuration |
| --- | --- |
| **Database Provider** | `postgresql` ([prisma/schema.prisma](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/schema.prisma)) |
| **Prisma Client Generator** | `prisma-client` outputting to `src/generated/prisma` ([prisma/schema.prisma](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/schema.prisma)) |
| **Driver & Prisma Adapter** | `pg` (`Pool`) + `@prisma/adapter-pg` (`PrismaPg`) in [src/lib/db/prisma.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/src/lib/db/prisma.ts) |
| **Prisma CLI Config** | [prisma.config.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma.config.ts) loads `"dotenv/config"`, reads `DATABASE_URL` (default fallback `127.0.0.1:51214`), `SHADOW_DATABASE_URL`, `prisma/migrations`, and `tsx prisma/seed.ts` |
| **Target Host Mode** | Configured for **localhost PostgreSQL** (`127.0.0.1:51214` via `@prisma/dev` or `127.0.0.1:5432` via local PostgreSQL) |
| **`.env.example` / `.env` Status** | [`.env.example`](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/.env.example) is present; `.env` is present in the workspace root (gitignored; secret values omitted) |
| **Documentation** | No `README.md` exists; setup instructions are in [SETUP.md](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/SETUP.md) |
| **Migration History (`14`)** | `20261125190834_init`, `20261125195440_phase2_admin_models`, `20261126020500_secret_santa_club_ownership`, `20261126080500_phase3_club_member_portal`, `20261126093000_phase3_single_organizing_club_and_integrity`, `20261126103000_phase3_blocker_check_constraints`, `20261126211500_resend_email_integration`, `20261126234500_admin_only_gallery_media_permissions`, `20261128070000_club_community_posts`, `20261129000000_tree_wish`, `20261201100000_remove_announcement_community`, `20261202100000_remove_treasure_hunt`, `20261202110000_remove_secret_santa`, `20261202120000_club_member_applications` |
| **Current Port Status** | Neither port `51214` (`@prisma/dev`) nor port `5432` (PostgreSQL) is currently listening |

---

## 2. Expected `DATABASE_URL` Format & Recommended Local Settings

General PostgreSQL connection string format expected by `pg`, `@prisma/adapter-pg`, and `prisma.config.ts`:

```env
DATABASE_URL="postgresql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DATABASE>?schema=public"
```

### Recommended Values by Setup Option

- **Option A — Built-in Zero-Install `@prisma/dev` (`npm run db:dev`):**
  - **Host / Port:** `127.0.0.1:51214` (shadow DB: `127.0.0.1:51215`)
  - **User / Password / DB:** `postgres` / `postgres` / `postgres` (or `template1` logged by `@prisma/dev` on startup)
  - **`DATABASE_URL`:** `postgresql://postgres:postgres@127.0.0.1:51214/postgres?sslmode=disable`
  - **`SHADOW_DATABASE_URL`:** `postgresql://postgres:postgres@127.0.0.1:51215/postgres?sslmode=disable`

- **Option B — Standard Windows PostgreSQL 15/16+ Installation:**
  - **Host / Port:** `127.0.0.1:5432`
  - **Database Name:** `magnificate`
  - **Username:** `postgres` (or a dedicated least-privilege local role such as `magnificate_dev`)
  - **Password:** strong local password chosen during PostgreSQL setup
  - **`DATABASE_URL`:** `postgresql://postgres:<YOUR_PASSWORD>@127.0.0.1:5432/magnificate?schema=public`

---

## 3. `@prisma/dev` in Tests vs. Database Required by `npm run dev`

| Aspect | Vitest Test Database ([tests/setup/test-db.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/tests/setup/test-db.ts)) | Local App Database (`npm run dev`) |
| --- | --- | --- |
| **Lifecycle** | Started & stopped automatically per Vitest worker | Must be **already running** before `npm run dev` handles API/auth requests |
| **Persistence Mode** | `persistenceMode: "stateless"` (ephemeral random port, truncated between tests) | Persistent (`npm run db:dev` uses `persistenceMode: "stateful"` in `.prisma-dev/`, or external PostgreSQL service) |
| **Env Behavior** | Overrides `process.env.DATABASE_URL` in-process during test execution | Reads `DATABASE_URL` from `.env` (or process environment) |

Because `npm run dev` does not spawn `@prisma/dev` automatically, running `npm run dev` without a running PostgreSQL instance causes `GET /api/health` to return `503` (`database.connected: false`) and database-backed routes (such as `POST /api/auth/login`) to return `500`.

---

## 4. Option A (Recommended on Windows): Zero-Install Local PostgreSQL via `@prisma/dev`

You **do not need to install PostgreSQL** on your laptop to run Magnificat locally—`@prisma/dev` is already installed in `devDependencies` ([package.json](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/package.json)) and managed by [scripts/dev-db.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/scripts/dev-db.ts).

1. **Verify `.env` configuration (keep secrets private):**
   Ensure `.env` exists (copied from `.env.example`) with:
   - `DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:51214/postgres?sslmode=disable"`
   - `SHADOW_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:51215/postgres?sslmode=disable"`
   - `APP_URL="http://localhost:3000"`
   - Strong random `>= 32`-character strings for `SESSION_SECRET` and `INVITATION_HMAC_SECRET` (generate in PowerShell with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

2. **Terminal 1 — Start the persistent local PostgreSQL server:**
   ```powershell
   npm run db:dev
   ```
   Leave Terminal 1 open. It listens on `127.0.0.1:51214` (main DB) and `127.0.0.1:51215` (shadow DB), stores data in gitignored `.prisma-dev/`, and automatically runs `prisma migrate deploy` across all 6 migrations.

3. **Terminal 2 — Seed RBAC roles, baseline settings, organizing club, and first admin:**
   ```powershell
   npm run db:seed
   ```

4. **Terminal 2 (or Terminal 3) — Start the Next.js development server:**
   ```powershell
   npm run dev
   ```
   Verify `http://localhost:3000/api/health` returns `200` with `"status":"ok"` and `"connected":true`.

---

## 5. Option B (Alternative): Native Windows PostgreSQL 15/16+ Installation

If you prefer a standalone system PostgreSQL service instead of `npm run db:dev`:

1. Install PostgreSQL 16 (or 15+) for Windows (`winget install PostgreSQL.PostgreSQL.16` or official EDB installer) on port `5432`.
2. Create the application database in `psql` or pgAdmin:
   ```sql
   CREATE DATABASE magnificate;
   ```
3. Update `.env` `DATABASE_URL` to point to `127.0.0.1:5432/magnificate?schema=public` (and set `SHADOW_DATABASE_URL` only if running `prisma migrate dev`).
4. Apply all 6 migrations and seed:
   ```powershell
   npm run db:setup
   ```
   *(Equivalent to `npx prisma migrate deploy && tsx prisma/seed.ts`.)*
5. Start the app:
   ```powershell
   npm run dev
   ```

---

## 6. Creating the First Administrator Securely

The repository includes an idempotent seed script at [prisma/seed.ts](file:///c:/Users/Sharan%20Biju/Documents/doc/MCA/mmm/MAGNIFICATE/prisma/seed.ts):

1. In `.env` (never commit `.env` to Git), temporarily set:
   ```env
   SEED_ADMIN_EMAIL="<your-admin-email>"
   SEED_ADMIN_NAME="<your-admin-name>"
   SEED_ADMIN_PASSWORD="<strong-password-at-least-10-chars>"
   ```
2. Run:
   ```powershell
   npm run db:seed
   ```
   - In non-production environments, `prisma/seed.ts` hashes `SEED_ADMIN_PASSWORD` with `scrypt` (`hashPassword`), upserts the `User` with `status: "ACTIVE"`, and assigns the `ADMIN` role.
   - In `NODE_ENV=production`, `prisma/seed.ts` intentionally skips `SEED_ADMIN_*` creation for security.
3. After confirming admin login at `http://localhost:3000/login`, clear `SEED_ADMIN_PASSWORD` from `.env` (or leave all `SEED_ADMIN_*` values empty). Club members may apply at `/signup`; an administrator reviews applications under **Admin Portal → Member Applications**. Other account roles continue to use the Admin Portal invitation flow.

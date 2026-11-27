# Magnificate — Developer Setup Guide

## 1. Prerequisites

- **Node.js:** `>= 24.0` (verified with `v24.18.0`)
- **npm:** `>= 11.x` (verified with `11.16.0`)
- **Git:** `2.x+`
- **PostgreSQL:** Either:
  - **Option A (Zero-install local PostgreSQL via `@prisma/dev`):** Built into dev dependencies — no Docker or system PostgreSQL install needed on Windows/macOS/Linux.
  - **Option B (External PostgreSQL 15/16+):** Any local or managed PostgreSQL instance.

---

## 2. Dependency Installation

```bash
npm install
npx playwright install chromium
```

Generate the Prisma Client (also runs before build/migrations if needed):

```bash
npm run db:generate
```

---

## 3. Environment Configuration

Copy `.env.example` to `.env` and set strong random secrets:

```bash
cp .env.example .env
```

Generate secrets with Node:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `SESSION_SECRET` and `INVITATION_HMAC_SECRET` to distinct 64-character hex strings in `.env`.

If you want `npm run db:seed` to create a local development administrator account, set explicit values in `.env`:

```env
SEED_ADMIN_EMAIL="admin@college.edu"
SEED_ADMIN_NAME="Festival Admin"
SEED_ADMIN_PASSWORD="ReplaceWithStrongPassword2026!"
```

Never hardcode or reuse development admin passwords in production.

---

## 4. Database Setup, Migrations & Seeding

### Option A: Zero-install Local PostgreSQL (`@prisma/dev`)

1. Start the persistent local PostgreSQL server in Terminal 1 (it automatically runs `prisma migrate deploy`):

```bash
npm run db:dev
```

It listens by default on `127.0.0.1:51214` (main DB) and `127.0.0.1:51215` (shadow DB), storing local dev state inside gitignored `.prisma-dev/`.

2. In Terminal 2, seed the RBAC roles, permissions, baseline settings, and (if configured in `.env`) the development admin account:

```bash
npm run db:seed
```

### Option B: External PostgreSQL

1. Ensure `DATABASE_URL` in `.env` points to your PostgreSQL database.
2. Apply migrations and seed:

```bash
npm run db:migrate:deploy
npm run db:seed
```

---

## 5. Development Server & Verification

Start the Next.js development server:

```bash
npm run dev
```

*(Note: `package.json` uses `--webpack` for `dev` and `build` to prevent Turbopack from creating NTFS junction points on Windows restricted filesystems.)*

Visit:
- `http://localhost:3000/` — Foundation overview
- `http://localhost:3000/login` — Sign in page
- `http://localhost:3000/api/health` — Database & service health endpoint

---

## 6. Local Media Storage & Backups

- During development, uploaded files are stored under `storage/uploads/` (`LOCAL_UPLOAD_DIR` in `.env`).
- `storage/uploads/*` is gitignored so uploaded files are never committed.
- For backups in local/single-host deployments, back up both the PostgreSQL database (`pg_dump` or `.prisma-dev/` volume) and `LOCAL_UPLOAD_DIR` consistently so `MediaAsset.storageKey` rows stay synchronized with files on disk.

---

## 7. Running Tests & Quality Checks

Unit, integration, and security tests automatically spin up an isolated stateless PostgreSQL instance via `@prisma/dev`, apply migrations, and tear down cleanly—no manual database startup required:

```bash
npm run typecheck
npm run lint
npm run test            # All Vitest unit + integration + security tests
npm run test:unit
npm run test:integration
npm run test:security
npm run test:e2e        # Playwright end-to-end & axe-core accessibility suite
npm run build           # Production Next.js build verification
```

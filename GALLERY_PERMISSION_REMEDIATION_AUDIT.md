# GALLERY PERMISSION REMEDIATION AUDIT — Magnificate

**Date:** 2026-11-26  
**Scope:** Enforce admin-only public gallery and media upload permissions across RBAC catalog, DB synchronization, server APIs, Member Portal UI, and automated tests.

---

## 1. Root Cause & Policy Enforcement

1. **RBAC Catalog ([`src/lib/permissions/catalog.ts`](./src/lib/permissions/catalog.ts)):**
   - Removed `PERMISSIONS.MEDIA_UPLOAD` (`media.upload`) and `PERMISSIONS.GALLERY_SUBMIT` (`gallery.submit`) from `DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER`.
   - Removed `PERMISSIONS.GALLERY_SUBMIT` from `DEFAULT_ROLE_PERMISSIONS.STUDENT` so no non-admin role retains gallery submission or media upload permissions.
   - `ADMIN` retains all permissions.
2. **Repeatable RBAC Synchronization ([`src/server/services/rbac-bootstrap.ts`](./src/server/services/rbac-bootstrap.ts)):**
   - Updated `syncSystemRolesAndPermissions(prisma)` to delete any `RolePermission` rows for system roles (`ADMIN`, `CLUB_MEMBER`, `STUDENT`) that are no longer present in `DEFAULT_ROLE_PERMISSIONS[roleKey]`, ensuring repeated seed/bootstrap runs prune stale role permissions automatically.
3. **Database Migration ([`20261126234500_admin_only_gallery_media_permissions/migration.sql`](./prisma/migrations/20261126234500_admin_only_gallery_media_permissions/migration.sql)):**
   - Non-destructive migration that deletes `RolePermission` rows granting `media.upload` or `gallery.submit` to non-`ADMIN` roles and deletes non-`ADMIN` `UserPermission` overrides for those keys in existing databases.
4. **Defense-in-Depth Server Authorization:**
   - [`uploadMediaAsset`](./src/server/services/media.service.ts) (`POST /api/media`) now enforces `actor.roles.includes("ADMIN")` in addition to `PERMISSIONS.MEDIA_UPLOAD`.
   - [`submitGalleryByClubMember`](./src/server/services/club-portal.service.ts) (`POST /api/club/submissions/gallery`) now enforces `actor.roles.includes("ADMIN")` in addition to `PERMISSIONS.GALLERY_SUBMIT` before any payload or asset lookup, returning `403 FORBIDDEN` and creating zero `MediaAsset` or `GalleryItem` rows.
5. **Member Portal UI ([`src/components/member/MemberSubmissionsClient.tsx`](./src/components/member/MemberSubmissionsClient.tsx)):**
   - Removed the `"Submit Gallery Photo"` form and removed `MediaUploadPicker` from `"Submit Memory Story"`.
   - Preserved text-based memory submissions (`POST /api/club/submissions/memories`) and read-only `"My Gallery Submissions"` / `"My Memory Submissions"` history tables without deleting historical records.

---

## 2. Files Changed

- [`src/lib/permissions/catalog.ts`](./src/lib/permissions/catalog.ts)
- [`src/server/services/rbac-bootstrap.ts`](./src/server/services/rbac-bootstrap.ts)
- [`prisma/migrations/20261126234500_admin_only_gallery_media_permissions/migration.sql`](./prisma/migrations/20261126234500_admin_only_gallery_media_permissions/migration.sql)
- [`src/server/services/media.service.ts`](./src/server/services/media.service.ts)
- [`src/server/services/club-portal.service.ts`](./src/server/services/club-portal.service.ts)
- [`src/components/member/MemberSubmissionsClient.tsx`](./src/components/member/MemberSubmissionsClient.tsx)
- [`tests/integration/club-member-portal.test.ts`](./tests/integration/club-member-portal.test.ts)
- [`tests/security/club-portal-security.test.ts`](./tests/security/club-portal-security.test.ts)
- [`tests/security/phase3-qa-matrix.test.ts`](./tests/security/phase3-qa-matrix.test.ts)
- [`tests/e2e/club-member-portal.spec.ts`](./tests/e2e/club-member-portal.spec.ts)
- [`playwright.config.ts`](./playwright.config.ts)

---

## 3. Verification Results

All checks below ran after the final code/test edits, exiting `0`:

| Check | Command | Exit Code | Actual Observed Result |
| --- | --- | --- | --- |
| ESLint | `npm run lint` | `0` | **PASS** (`0` errors, `0` warnings) |
| TypeScript | `npm run typecheck` | `0` | **PASS** (`0` errors) |
| Vitest Suite | `npm run test` | `0` | **PASS** (`20 / 20` files, `72 / 72` tests passed in `547.22s`; includes stale DB permission bypass & `syncSystemRolesAndPermissions` pruning tests, `CLUB_MEMBER` `403` gallery/media rejection with `0` DB rows created, Admin gallery/media workflows, text-based memory submissions, and private-media protections) |
| Playwright E2E + Axe | `npm run test:e2e` | `0` | **PASS** (`14 / 14` tests passed across `chromium-desktop` and `chromium-mobile` in `6.9m`, including `Submit Gallery Photo` absence check and text-based memory submission in `/member/submissions`) |
| Production Build | `npm run build` | `0` | **PASS** (compiled in `6.9s`, TypeScript finished in `5.3s`, static pages `6/6` in `426ms`) |

---

## 4. Remaining Risks & Gate Status

- **Remaining Risks:** None for admin-only gallery/media upload enforcement. Local PostgreSQL (`127.0.0.1:5432/magnificate`) must be running and updated with `npm run db:setup` (`prisma migrate deploy` + `tsx prisma/seed.ts`) before running against a persistent local DB; deferred features (bulk CSV/XLSX invitation import, signed Resend webhooks) remain tracked in [`RESEND_INTEGRATION_REVIEW.md`](./RESEND_INTEGRATION_REVIEW.md).
- **Phase Gate:** Stopping prior to Phase 4. Awaiting explicit approval to begin Phase 4.

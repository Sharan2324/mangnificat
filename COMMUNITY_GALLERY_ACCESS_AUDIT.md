# COMMUNITY & GALLERY ACCESS CONTROL AUDIT — Magnificat 2026

**Date:** 2026-11-28  
**Scope:** Club-Members-Only Access Control for `/community` and `/gallery`, Direct Media Protection, Community Likes & Reporting, Admin Moderation, and Countdown Preservation

---

## 1. Access Control Policy & Enforcement

- **Canonical Server Policy (`canAccessClubCommunityAndGallery` & `requireClubCommunityAndGalleryAccess` in [`src/lib/permissions/policy.ts`](./src/lib/permissions/policy.ts)):**
  - Grants access exclusively to **active (`ACTIVE`) organizing-club members** (`CLUB_MEMBER` / `ADMIN` with active `ClubMembership` in the active `isOrganizingClub === true` club) and **active `ADMIN` accounts**.
  - Explicitly rejects (`307 -> /login` or `"Access denied"` in SSR; `401 Unauthorized` / `403 Forbidden` in API routes) unauthenticated visitors, `STUDENT` accounts, unclubbed `CLUB_MEMBER`s, non-organizing secondary club members, inactive memberships, and suspended accounts.
- **Countdown Page Preservation ([`src/app/page.tsx`](./src/app/page.tsx), [`src/components/public/FestivalCountdown.tsx`](./src/components/public/FestivalCountdown.tsx)):**
  - All existing Countdown hero copy, countdown component (`<FestivalCountdown />`), `Asia/Kolkata` timing logic, styling, music control, keepsakes, 12-day chapter showcase, public events, daily schedule, and published public content blocks are preserved unchanged.
  - Homepage gallery/community memory previews (`featuredGallery`, `featuredMemories`), hero `"Club Gallery"` CTA, and `/events/[slug]` `"Event Gallery Moments"` are suppressed on the server (`getPublicHomepageSnapshot`, `getPublicEventBySlug` in [`src/server/services/public-site.service.ts`](./src/server/services/public-site.service.ts)) for unauthenticated guests and unauthorized accounts so zero gallery photos or community content leak on public pages or `/api/public/overview`.
  - Root header navigation ([`src/app/layout.tsx`](./src/app/layout.tsx)) conditionally shows `Community` (`/community`) and `Gallery` (`/gallery`) links only to authorized users alongside server-side enforcement.

---

## 2. Gallery & Direct Image Protection

- **SSR Route ([`src/app/gallery/page.tsx`](./src/app/gallery/page.tsx)):** Redirects unauthenticated visitors to `/login?next=/gallery` and renders `"Access denied"` for authenticated unauthorized accounts before any gallery/memory query executes.
- **Gallery APIs ([`src/app/api/gallery/route.ts`](./src/app/api/gallery/route.ts), [`src/app/api/public/gallery/route.ts`](./src/app/api/public/gallery/route.ts)):** Both endpoints enforce `requireAuthenticatedUser()` (`401`) and `requireClubCommunityAndGalleryAccess(user)` (`403`) backed by `listClubGalleryItems`.
- **Direct Image Delivery Hardening ([`src/server/services/media.service.ts`](./src/server/services/media.service.ts), [`src/app/api/media/[id]/route.ts`](./src/app/api/media/%5Bid%5D/route.ts)):**
  - `readMediaAssetContent` inspects linked `galleryItems`, `memoryItems`, and `events` before streaming bytes.
  - Any `MediaAsset` attached to a `GalleryItem` or `MemoryItem` (even if `isPublic: true`) is **never** served anonymously to public visitors (`403 Forbidden`) or non-member accounts, and always responds with `Cache-Control: private, no-store`.
  - Only unlinked-from-gallery/memory `MediaAsset`s (`isPublic: true`) serving as the `bannerMediaId` of a `PUBLISHED` + `PUBLIC` `Event` remain publicly cacheable (`public, max-age=3600`).
  - Pending/rejected gallery items remain inaccessible (`403`) to non-admin club members unless uploaded by that user.

---

## 3. Community Posts, Likes, Reporting & Admin Moderation

- **Database Schema & Migration (`prisma/migrations/20261128070000_club_community_posts/migration.sql`):**
  - Added `CommunityReportStatus` enum (`PENDING`, `DISMISSED`), `CommunityPost`, `CommunityPostLike` (`@@unique([postId, userId])`), and `CommunityPostReport` (`@@unique([postId, reporterId])` + non-empty DB `CHECK` constraints).
  - Added RBAC permission `community.moderate` (`PERMISSIONS.COMMUNITY_MODERATE` in [`src/lib/permissions/catalog.ts`](./src/lib/permissions/catalog.ts)) granted exclusively to `ADMIN`.
- **Club Member Community Experience ([`src/app/community/page.tsx`](./src/app/community/page.tsx), [`src/components/community/CommunityBoardClient.tsx`](./src/components/community/CommunityBoardClient.tsx)):**
  - Server-gated (`/community` -> `/login?next=/community` or `"Access denied"`).
  - Supports publishing posts (optional headline/tag, validated message body), accessible toggle **Like** button (`aria-pressed` state, visually disambiguated accessible name complying with WCAG 2.5.3 `label-content-name-mismatch`), and **Report** workflow via native modal `<dialog>` (`showModal()`, `closedby="any"` + backdrop pointer fallback, required reason `5–1000` chars).
  - Member API responses omit author emails, reporter identities, and raw moderation notes.
- **Admin Moderation ([`src/app/admin/community/page.tsx`](./src/app/admin/community/page.tsx), [`src/components/admin/CommunityModerationManager.tsx`](./src/components/admin/CommunityModerationManager.tsx)):**
  - Restricted to `ADMIN` + `PERMISSIONS.COMMUNITY_MODERATE`.
  - Filterable views (`Reported Posts` prioritized by pending report count, and `All Posts`) displaying post content, author email/name, report reasons, reporter identity, and status.
  - Supports dismissing individual reports (`PATCH /api/admin/community/reports/[id]`) and permanently deleting posts with native confirmation modal (`DELETE /api/admin/community/posts/[id]`), recording audited logs (`community.post_created`, `community.post_liked`, `community.post_unliked`, `community.post_reported`, `community.report_dismissed`, `community.post_deleted`).

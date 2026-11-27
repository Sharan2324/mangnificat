# Magnificate — Database Design

**Database Engine:** PostgreSQL  
**ORM:** Prisma `7.10.1` (`prisma/schema.prisma`)  
**Primary Key Strategy:** UUID v4 (`@id @default(uuid()) @db.Uuid`) for all domain records (string key for `PlatformSetting.key` and `RateLimitEntry.key`).

---

## 1. Entity Groups & Relationships

### Identity, Sessions & Onboarding
- **`User`**: Core account record (`id`, `email` unique, `name`, `passwordHash?`, `studentIdentifier?` unique, `department?`, `yearOfStudy?`, `phone?`, `status` [`ACTIVE`, `SUSPENDED`, `PENDING_SETUP`], `emailVerifiedAt?`, `lastLoginAt?`, timestamps).
- **`Session`**: Revocable server-side sessions (`tokenHash` unique HMAC-SHA256, `userId` FK cascade, `expiresAt`, `revokedAt?`, `ipAddress?`, `userAgent?`). Indexed on `(userId, revokedAt)` and `(expiresAt)`.
- **`Invitation`**: Admin-controlled onboarding tokens (`email`, `tokenHash` unique HMAC-SHA256, `roleId` FK restrict, optional `clubId`, `clubMemberType`, `intendedResponsibilities`, `status` [`PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`], `expiresAt`, `acceptedAt?`, `acceptedUserId?` unique, `revokedAt?`, `revokedById?`, `createdById`). Indexed on `(email, status)` and `(status, expiresAt)`.
- **`PasswordResetToken`**: Hashed single-use password recovery tokens (`tokenHash` unique, `userId` FK cascade, `expiresAt`, `usedAt?`).
- **`RateLimitEntry`**: Durable sliding/fixed-window attempt counter (`key` PK, `count`, `resetAt`).

### RBAC Permission Model
- **`Role`**: System roles keyed by `RoleKey` enum (`ADMIN`, `CLUB_MEMBER`, `STUDENT`). Unauthenticated `GUEST` visitors have no DB record.
- **`Permission`**: Granular capability catalog (`key` unique e.g. `events.create`, `letters.moderate`, `module`, `description`).
- **`RolePermission`**: Composite PK `(roleId, permissionId)` linking default permissions to roles.
- **`UserRole`**: Unique `(userId, roleId)` mapping accounts to one or more roles, recording `assignedById`.
- **`UserPermission`**: Unique `(userId, permissionId)` supporting explicit per-user permission grants (`granted: true`) or revocations (`granted: false`) on top of role permissions.

### Clubs & Scoped Assignments
- **`Club`**: Organizing clubs/committees (`slug` unique, `name`, `isActive`).
- **`ClubMembership`**: Unique `(clubId, userId)` capturing `memberType` (`REPRESENTATIVE`, `ORGANIZING_TEAM`, `VOLUNTEER`), optional `title`, and `isActive`.
- **`MemberResponsibility`**: Unique `(clubMembershipId, code)` storing fine-grained assigned responsibilities (e.g. `REGISTRATION_DESK`, `TREASURE_HUNT_MARSHAL`).
- **`EventAssignment`**: Unique `(eventId, userId)` granting event-specific operational capabilities (`canManageEvent`, `canManageRegistrations`, `canTrackParticipation`, `isActive`) to specific club members.

### Events, Schedule, Visibility, Registration & Participation
- **`Event`**: Central event entity (`slug` unique, `title`, `subtitle?`, `description`, `category?`, `venue?`, `startsAt`, `endsAt`, `registrationOpensAt?`, `registrationClosesAt?`, `capacity?`, `teamSizeMin`, `teamSizeMax`, `publicationStatus` [`DRAFT`, `PUBLISHED`, `CANCELLED`, `ARCHIVED`], `visibility` [`PUBLIC`, `CLUB_ONLY`, `SELECTED_PARTICIPANTS`], `requiresApproval`, `metadata?`, `bannerMediaId?`, `clubId?`, `ownerId`).
- **`ScheduleItem`**: Daily festival itinerary slot (`eventId?`, `dayDate`, `startTime`, `endTime`, `title`, `description?`, `venue?`, `track?`, `sortOrder`, `isPublished`, `createdById`).
- **`EventAudienceParticipant`**: Unique `(eventId, userId)` whitelist for events configured with `visibility = SELECTED_PARTICIPANTS`.
- **`EventRegistration`**: Unique `(eventId, userId)` preventing duplicate registrations at the database constraint level. Includes `status` (`PENDING`, `CONFIRMED`, `WAITLISTED`, `CANCELLED`, `REJECTED`), `teamName?`, `answers?`, `checkInCode` unique, `checkedInAt?`, `checkedInById?`.
- **`EventRegistrationParticipant`**: Unique `(registrationId, userId)` for multi-member team registrations.
- **`ParticipationRecord`**: Participation & points ledger (`userId`, `eventId?`, `activityType`, `status` [`REGISTERED`, `ATTENDED`, `COMPLETED`, `AWARDED`], `points`, `remarks?`, `recordedById`, `recordedAt`).

### Secret Santa
- **`SecretSantaCampaign`**: Club-owned exchange configuration (`clubId` FK -> `Club` `onDelete: Restrict`, `year`, unique composite `(clubId, year)`, `title`, `description?`, `budgetRule?`, `signupOpensAt?`, `signupClosesAt?`, `exchangeAt?`, `status` [`DRAFT`, `SIGNUP_OPEN`, `MATCHED`, `COMPLETED`], `matchedAt?`, `createdById`, indexes on `(clubId)` and `(year, status)`). Migrated cleanly via `20261126020500_secret_santa_club_ownership` with zero-data-loss legacy backfill.
- **`SecretSantaParticipant`**: Enrolled club-eligible participants (`campaignId`, `userId`, unique `(campaignId, userId)`, `wishlist?`, `preferences?`, `allergiesOrNotes?`, `giftStatus` [`PENDING`, `PURCHASED`, `DROPPED_OFF`, `RECEIVED`]). Enrollment and matching require an active `ClubMembership` in `campaign.clubId`.
- **`SecretSantaPair`**: Bijective matching pairs (`campaignId`, unique `giverParticipantId`, unique `receiverParticipantId`, `assignedAt`, `revealAllowed`). Kept strictly private; only audited admin/club coordinators or an individual participant viewing strictly their own outgoing target can query it.

### Unsent Letters & Community CMS
- **`UnsentLetter`**: Authenticated student submission with private author link (`authorId` FK -> `User`) and moderation fields (`moderationStatus` [`PENDING`, `APPROVED`, `REJECTED`], `moderatedById?`, `moderatedAt?`, `moderationNotes?`, `publishedAt?`, `submissionIpHash?`).
- **`GalleryItem`**: Curated photo/media entries (`title`, `caption?`, `category?`, `mediaAssetId`, `eventId?`, `submittedById`, `moderationStatus`, `isFeatured`, `sortOrder`).
- **`MemoryItem`**: Campus Christmas memory stories (`title`, `story`, `yearOrTag?`, `mediaAssetId?`, `authorId`, `moderationStatus`, `isFeatured`).
- **`Announcement`**: Targeted notices (`title`, `body`, `priority` [`NORMAL`, `IMPORTANT`, `URGENT`], `audience` [`PUBLIC`, `STUDENTS`, `CLUB_MEMBERS`, `ALL_INTERNAL`], `status` [`DRAFT`, `PUBLISHED`, `ARCHIVED`], `pinned`, `publishAt?`, `expiresAt?`, `createdById`).
- **`PublicContentBlock`**: Structured CMS blocks (`key` unique, `section`, `title`, `subtitle?`, `body?`, `dataJson?`, `sortOrder`, `isPublished`, `updatedById?`).

### Treasure Hunt (Foundational Individual + Team Architecture)
- **`TreasureHuntConfig`**: Supports `participationMode` (`INDIVIDUAL`, `TEAM`, `BOTH`), schedule window, and `maxTeamSize`.
- **`TreasureHuntTeam`**: Unique `(huntId, name)`, `joinCodeHash`, `captainUserId`.
- **`TreasureHuntParticipant`**: Unique `(huntId, userId)` with optional `teamId` FK and `score`.
- **`TreasureHuntClue`**: Unique `(huntId, orderIndex)`, `clueType` (`TEXT_CODE`, `QR_TOKEN`, `MANUAL_MARSHAL`), hashed expected solution (`answerHash`), and `points`.
- **`TreasureHuntSubmission`**: Immutable log of clue attempts (`participantId`, `teamId?`, `submittedHash?`, `isCorrect`, `verifiedById?`).
- **`TreasureHuntProgress`**: Supports unique per-clue progress for individuals (`@@unique([clueId, participantId])`) and teams (`@@unique([clueId, teamId])`).

### Media, Settings & Audit Logging
- **`MediaAsset`**: Tracks uploaded file metadata (`storageProvider`, `storageKey` unique, `originalFilename`, `mimeType`, `sizeBytes`, `sha256`, `uploadedById`, `isPublic`, `deletedAt?`).
- **`PlatformSetting`**: Key-value JSON configuration (`key` PK, `category`, `isPublic`, `updatedById?`).
- **`AuditLog`**: Append-only security/administrative trail (`actorUserId?`, `actorRole?`, `action`, `targetType`, `targetId?`, `requestId?`, `ipAddress?`, `userAgent?`, `metadata?`, `createdAt`).

---

## 2. Event Visibility Matrix

`publicationStatus` and `visibility` are intentionally separate:
1. Any non-`PUBLISHED` event (`DRAFT`, `CANCELLED`, `ARCHIVED`) is visible **only** to `ADMIN`, `events.read_all`, the `ownerId`, or users with an active `EventAssignment` for that event.
2. `PUBLISHED` + `PUBLIC`: Visible to `GUEST`, `STUDENT`, `CLUB_MEMBER`, and `ADMIN`.
3. `PUBLISHED` + `CLUB_ONLY`: Visible only to active members of `event.clubId` (or any active club member if `clubId` is null), assigned event operators, and `ADMIN`.
4. `PUBLISHED` + `SELECTED_PARTICIPANTS`: Visible only to users listed in `EventAudienceParticipant`, assigned event operators, and `ADMIN`.

---

## 3. Invitation Lifecycle

```
Admin creates Invitation (status=PENDING, tokenHash=HMAC(rawToken), expiresAt)
   ├── Admin revokes ──────────────────────────► status=REVOKED (rejected on use)
   ├── Current time > expiresAt ───────────────► status=EXPIRED (rejected on use)
   └── Recipient accepts inside DB transaction ► Atomic conditional update (PENDING -> ACCEPTED)
                                                 Creates User (ACTIVE) + UserRole + optional ClubMembership
                                                 Links acceptedUserId; token cannot be reused
```

---

## 4. Privacy-Sensitive Fields

The following fields **must never** be returned in public or unscoped API responses:
- `User.passwordHash`, `User.phone`, `User.studentIdentifier` (exposed only to self or authorized admins/operators).
- `Session.tokenHash`, `Invitation.tokenHash`, `PasswordResetToken.tokenHash`.
- `UnsentLetter.authorId`, `UnsentLetter.submissionIpHash`, `UnsentLetter.moderatedById`, `UnsentLetter.moderationNotes` (public API returns strictly `id`, `recipientLabel`, `title`, `body`, `moodTag`, `publishedAt`).
- `TreasureHuntClue.answerHash`, `TreasureHuntTeam.joinCodeHash`, `TreasureHuntSubmission.submittedHash`.
- `SecretSantaPair` pairings and other participants' gift assignments (never exposed to non-coordinator participants or cross-club actors).
- `AuditLog.ipAddress` and `AuditLog.metadata` (admin `audit.read` only; secrets automatically redacted before persistence).

---

## 5. Planned Phase 4 Data & Behavior Requirements (Documentation Only)

### Daily Event Publication
- Festival daily content (December 1–12, 2026) becomes visible at `00:00:00` local time on each day's date using **`Asia/Kolkata`** (`IST`, `UTC+05:30`) for all date/time comparisons.
- Previously released festival days remain accessible in the archive throughout December 1–12, 2026.
- Future festival days remain blocked/unavailable on public and student routes until `Asia/Kolkata` reaches midnight on their respective release dates.

### A Call from Christmas
- Requires administrator configuration of **three prerecorded voice notes** (`MediaAsset` audio files + labels configured before launch).
- Each authenticated user receives one **random assignment** from the three configured voice notes on first access.
- Assignment must be **persisted per user** in PostgreSQL (e.g., unique user-assignment record) so refreshing the page or logging in again returns the exact same assigned voice note rather than re-rolling.

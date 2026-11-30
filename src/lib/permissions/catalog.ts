export const PERMISSIONS = {
  USERS_READ: "users.read",
  USERS_CREATE: "users.create",
  USERS_UPDATE: "users.update",
  USERS_SUSPEND: "users.suspend",
  INVITATIONS_CREATE: "invitations.create",
  INVITATIONS_READ: "invitations.read",
  INVITATIONS_REVOKE: "invitations.revoke",
  ROLES_MANAGE: "roles.manage",
  PERMISSIONS_ASSIGN: "permissions.assign",
  CLUBS_READ: "clubs.read",
  CLUBS_MANAGE: "clubs.manage",
  CLUBS_ASSIGN_MEMBERS: "clubs.assign_members",
  EVENTS_CREATE: "events.create",
  EVENTS_READ_ALL: "events.read_all",
  EVENTS_UPDATE: "events.update",
  EVENTS_PUBLISH: "events.publish",
  EVENTS_MANAGE_ASSIGNED: "events.manage_assigned",
  REGISTRATIONS_READ: "registrations.read",
  REGISTRATIONS_MANAGE: "registrations.manage",
  REGISTRATIONS_CREATE_OWN: "registrations.create_own",
  PARTICIPATION_READ: "participation.read",
  PARTICIPATION_UPDATE: "participation.update",
  SCHEDULE_MANAGE: "schedule.manage",
  SECRET_SANTA_MANAGE: "secret_santa.manage",
  LETTERS_SUBMIT: "letters.submit",
  LETTERS_MODERATE: "letters.moderate",
  GALLERY_SUBMIT: "gallery.submit",
  GALLERY_MODERATE: "gallery.moderate",
  MEMORIES_SUBMIT: "memories.submit",
  MEMORIES_MODERATE: "memories.moderate",
  COMMUNITY_MODERATE: "community.moderate",
  ANNOUNCEMENTS_MANAGE: "announcements.manage",
  CONTENT_MANAGE: "content.manage",
  TREASURE_HUNT_PARTICIPATE: "treasure_hunt.participate",
  TREASURE_HUNT_MANAGE: "treasure_hunt.manage",
  MEDIA_UPLOAD: "media.upload",
  MEDIA_READ_ALL: "media.read_all",
  MEDIA_DELETE: "media.delete",
  AUDIT_READ: "audit.read",
  SETTINGS_READ: "settings.read",
  SETTINGS_MANAGE: "settings.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export type RoleKey = "ADMIN" | "CLUB_MEMBER" | "STUDENT";

export interface PermissionDefinition {
  key: PermissionKey;
  module: string;
  description: string;
}

export const PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  { key: PERMISSIONS.USERS_READ, module: "users", description: "View user directory and profiles" },
  { key: PERMISSIONS.USERS_CREATE, module: "users", description: "Create users directly" },
  { key: PERMISSIONS.USERS_UPDATE, module: "users", description: "Update user details and profiles" },
  { key: PERMISSIONS.USERS_SUSPEND, module: "users", description: "Suspend or reactivate accounts" },
  { key: PERMISSIONS.INVITATIONS_CREATE, module: "invitations", description: "Create user onboarding invitations" },
  { key: PERMISSIONS.INVITATIONS_READ, module: "invitations", description: "View issued invitations" },
  { key: PERMISSIONS.INVITATIONS_REVOKE, module: "invitations", description: "Revoke pending invitations" },
  { key: PERMISSIONS.ROLES_MANAGE, module: "rbac", description: "Assign or remove user roles" },
  { key: PERMISSIONS.PERMISSIONS_ASSIGN, module: "rbac", description: "Grant or revoke user-level permissions" },
  { key: PERMISSIONS.CLUBS_READ, module: "clubs", description: "View clubs and club rosters" },
  { key: PERMISSIONS.CLUBS_MANAGE, module: "clubs", description: "Create and edit clubs" },
  { key: PERMISSIONS.CLUBS_ASSIGN_MEMBERS, module: "clubs", description: "Assign club members and responsibilities" },
  { key: PERMISSIONS.EVENTS_CREATE, module: "events", description: "Create new events" },
  { key: PERMISSIONS.EVENTS_READ_ALL, module: "events", description: "View all events regardless of status/visibility" },
  { key: PERMISSIONS.EVENTS_UPDATE, module: "events", description: "Edit any event" },
  { key: PERMISSIONS.EVENTS_PUBLISH, module: "events", description: "Publish, cancel, or archive events" },
  { key: PERMISSIONS.EVENTS_MANAGE_ASSIGNED, module: "events", description: "Manage events specifically assigned to the member" },
  { key: PERMISSIONS.REGISTRATIONS_READ, module: "registrations", description: "Read event registrations" },
  { key: PERMISSIONS.REGISTRATIONS_MANAGE, module: "registrations", description: "Approve, reject, waitlist, or check in registrations" },
  { key: PERMISSIONS.REGISTRATIONS_CREATE_OWN, module: "registrations", description: "Register self for eligible events" },
  { key: PERMISSIONS.PARTICIPATION_READ, module: "participation", description: "View participation records and point totals" },
  { key: PERMISSIONS.PARTICIPATION_UPDATE, module: "participation", description: "Update participation and check-in records" },
  { key: PERMISSIONS.SCHEDULE_MANAGE, module: "schedule", description: "Create, edit, and organize festival daily schedule" },
  { key: PERMISSIONS.SECRET_SANTA_MANAGE, module: "secret_santa", description: "Manage Secret Santa rounds, participants, and pairings" },
  { key: PERMISSIONS.LETTERS_SUBMIT, module: "letters", description: "Submit an anonymous Unsent Letter as an authenticated student" },
  { key: PERMISSIONS.LETTERS_MODERATE, module: "letters", description: "Approve or reject Unsent Letters" },
  { key: PERMISSIONS.GALLERY_SUBMIT, module: "gallery", description: "Submit gallery media for review" },
  { key: PERMISSIONS.GALLERY_MODERATE, module: "gallery", description: "Curate, feature, and moderate gallery items" },
  { key: PERMISSIONS.MEMORIES_SUBMIT, module: "memories", description: "Submit campus memories for review" },
  { key: PERMISSIONS.MEMORIES_MODERATE, module: "memories", description: "Curate, feature, and moderate memory items" },
  { key: PERMISSIONS.COMMUNITY_MODERATE, module: "community", description: "Review reported club community posts and remove inappropriate posts" },
  { key: PERMISSIONS.ANNOUNCEMENTS_MANAGE, module: "announcements", description: "Publish and manage platform announcements" },
  { key: PERMISSIONS.CONTENT_MANAGE, module: "content", description: "Manage public website content blocks" },
  { key: PERMISSIONS.TREASURE_HUNT_PARTICIPATE, module: "treasure_hunt", description: "Join and submit clues in Treasure Hunt" },
  { key: PERMISSIONS.TREASURE_HUNT_MANAGE, module: "treasure_hunt", description: "Configure clues, teams, and verify submissions" },
  { key: PERMISSIONS.MEDIA_UPLOAD, module: "media", description: "Upload media files" },
  { key: PERMISSIONS.MEDIA_READ_ALL, module: "media", description: "Access private and public media assets" },
  { key: PERMISSIONS.MEDIA_DELETE, module: "media", description: "Delete uploaded media assets" },
  { key: PERMISSIONS.AUDIT_READ, module: "audit", description: "Read security and administrative audit logs" },
  { key: PERMISSIONS.SETTINGS_READ, module: "settings", description: "Read platform configuration settings" },
  { key: PERMISSIONS.SETTINGS_MANAGE, module: "settings", description: "Modify platform configuration settings" },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleKey, readonly PermissionKey[]> = {
  ADMIN: PERMISSION_DEFINITIONS.map((p) => p.key),
  CLUB_MEMBER: [
    PERMISSIONS.EVENTS_MANAGE_ASSIGNED,
    PERMISSIONS.TREASURE_HUNT_PARTICIPATE,
    PERMISSIONS.REGISTRATIONS_CREATE_OWN,
    PERMISSIONS.LETTERS_SUBMIT,
    PERMISSIONS.MEMORIES_SUBMIT,
  ],
  STUDENT: [
    PERMISSIONS.REGISTRATIONS_CREATE_OWN,
    PERMISSIONS.LETTERS_SUBMIT,
    PERMISSIONS.MEMORIES_SUBMIT,
    PERMISSIONS.TREASURE_HUNT_PARTICIPATE,
  ],
};

export const ROLE_DEFINITIONS: ReadonlyArray<{
  key: RoleKey;
  name: string;
  description: string;
}> = [
  {
    key: "ADMIN",
    name: "Administrator",
    description: "Full administrative access governed by RBAC permissions and audited logging.",
  },
  {
    key: "CLUB_MEMBER",
    name: "Club Member",
    description: "Scoped internal collaborator operating strictly within assigned responsibilities and events.",
  },
  {
    key: "STUDENT",
    name: "Student",
    description: "Authenticated college student eligible for event registration and student activities.",
  },
];

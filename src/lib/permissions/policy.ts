import { ForbiddenError } from "@/lib/errors/app-error";
import { PERMISSIONS, type PermissionKey, type RoleKey } from "./catalog";

export interface EventAssignmentScope {
  eventId: string;
  responsibility: string;
  canManageEvent: boolean;
  canManageRegistrations: boolean;
  canTrackParticipation: boolean;
  isActive: boolean;
}

export interface ClubMembershipScope {
  clubId: string;
  clubSlug?: string;
  clubName?: string;
  clubIsActive?: boolean;
  isOrganizingClub?: boolean;
  memberType: "REPRESENTATIVE" | "ORGANIZING_TEAM" | "VOLUNTEER";
  title?: string | null;
  isActive: boolean;
  responsibilities: string[];
}

export interface AuthUserContext {
  id: string;
  email: string;
  name: string;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_SETUP";
  roles: RoleKey[];
  permissions: Set<string>;
  clubMemberships: ClubMembershipScope[];
  eventAssignments: EventAssignmentScope[];
}

export type EventStatusValue = "DRAFT" | "PUBLISHED" | "CANCELLED" | "ARCHIVED";
export type EventVisibilityValue =
  | "PUBLIC"
  | "CLUB_ONLY"
  | "SELECTED_PARTICIPANTS";

export interface EventAccessSubject {
  id: string;
  publicationStatus: EventStatusValue;
  visibility: EventVisibilityValue;
  ownerId: string;
  clubId: string | null;
  audienceUserIds?: string[];
  assignedUserIds?: string[];
}

export function resolveEffectivePermissions(input: {
  rolePermissions: string[];
  userOverrides: Array<{ permissionKey: string; granted: boolean }>;
}): Set<string> {
  const effective = new Set<string>(input.rolePermissions);
  for (const override of input.userOverrides) {
    if (override.granted) {
      effective.add(override.permissionKey);
    } else {
      effective.delete(override.permissionKey);
    }
  }
  return effective;
}

export function hasRole(
  user: Pick<AuthUserContext, "roles" | "status"> | null | undefined,
  role: RoleKey | RoleKey[]
): boolean {
  if (!user || user.status !== "ACTIVE") return false;
  const required = Array.isArray(role) ? role : [role];
  return required.some((r) => user.roles.includes(r));
}

export function hasPermission(
  user: Pick<AuthUserContext, "permissions" | "status"> | null | undefined,
  permission: PermissionKey | string | Array<PermissionKey | string>
): boolean {
  if (!user || user.status !== "ACTIVE") return false;
  const required = Array.isArray(permission) ? permission : [permission];
  return required.some((perm) => user.permissions.has(perm));
}

export function requireRole(
  user: AuthUserContext | null | undefined,
  role: RoleKey | RoleKey[],
  message = "Insufficient role privileges"
): AuthUserContext {
  if (!user || !hasRole(user, role)) {
    throw new ForbiddenError(message);
  }
  return user;
}

export function requirePermission(
  user: AuthUserContext | null | undefined,
  permission: PermissionKey | string | Array<PermissionKey | string>,
  message = "You lack the required permission for this operation"
): AuthUserContext {
  if (!user || !hasPermission(user, permission)) {
    throw new ForbiddenError(message);
  }
  return user;
}

export function getActiveEventAssignment(
  user: AuthUserContext | null | undefined,
  eventId: string
): EventAssignmentScope | undefined {
  if (!user || user.status !== "ACTIVE") return undefined;
  return user.eventAssignments.find(
    (a) => a.eventId === eventId && a.isActive
  );
}

export function canAccessEvent(
  user: AuthUserContext | null | undefined,
  event: EventAccessSubject
): boolean {
  const isActiveUser = Boolean(user && user.status === "ACTIVE");
  const isAdminOrGlobalReader =
    isActiveUser &&
    (hasRole(user, "ADMIN") || hasPermission(user, PERMISSIONS.EVENTS_READ_ALL));

  if (isAdminOrGlobalReader) {
    return true;
  }

  const isOwner = isActiveUser && user!.id === event.ownerId;
  const hasAssignment =
    isActiveUser &&
    (Boolean(getActiveEventAssignment(user, event.id)) ||
      Boolean(event.assignedUserIds?.includes(user!.id)));

  if (event.publicationStatus !== "PUBLISHED") {
    return isOwner || hasAssignment;
  }

  if (event.visibility === "PUBLIC") {
    return true;
  }

  if (!isActiveUser || !user) {
    return false;
  }

  if (isOwner || hasAssignment) {
    return true;
  }

  if (event.visibility === "CLUB_ONLY") {
    const activeOrganizingMembership = getOrganizingClubMembership(user);
    if (!activeOrganizingMembership) {
      return false;
    }
    if (event.clubId) {
      return activeOrganizingMembership.clubId === event.clubId;
    }
    return true;
  }

  if (event.visibility === "SELECTED_PARTICIPANTS") {
    return Boolean(event.audienceUserIds?.includes(user.id));
  }

  return false;
}

export function canManageAssignedEvent(
  user: AuthUserContext | null | undefined,
  eventId: string,
  capability: "event" | "registrations" | "participation" = "event"
): boolean {
  if (!user || user.status !== "ACTIVE") return false;

  if (hasRole(user, "ADMIN")) {
    return true;
  }

  if (capability === "event" && hasPermission(user, PERMISSIONS.EVENTS_UPDATE)) {
    return true;
  }
  if (
    capability === "registrations" &&
    hasPermission(user, PERMISSIONS.REGISTRATIONS_MANAGE)
  ) {
    return true;
  }
  if (
    capability === "participation" &&
    hasPermission(user, PERMISSIONS.PARTICIPATION_UPDATE)
  ) {
    return true;
  }

  if (!hasPermission(user, PERMISSIONS.EVENTS_MANAGE_ASSIGNED)) {
    return false;
  }

  const assignment = getActiveEventAssignment(user, eventId);
  if (!assignment) {
    return false;
  }

  if (capability === "event") return assignment.canManageEvent;
  if (capability === "registrations") return assignment.canManageRegistrations;
  if (capability === "participation") return assignment.canTrackParticipation;
  return false;
}

export function canAccessUserResource(
  actor: AuthUserContext | null | undefined,
  targetUserId: string,
  elevatedPermission: PermissionKey
): boolean {
  if (!actor || actor.status !== "ACTIVE") return false;
  if (actor.id === targetUserId) return true;
  return hasPermission(actor, elevatedPermission);
}

export function getAdministeredSecretSantaClubIds(
  user: AuthUserContext | null | undefined
): string[] | "ALL" {
  if (!user || user.status !== "ACTIVE") return [];
  if (!hasPermission(user, PERMISSIONS.SECRET_SANTA_MANAGE)) return [];
  if (hasRole(user, "ADMIN")) return "ALL";

  // Secret Santa is exclusively for active members of the single active Organizing Club.
  return user.clubMemberships
    .filter(
      (m) =>
        m.isActive &&
        m.isOrganizingClub === true &&
        m.clubIsActive !== false &&
        (m.memberType === "REPRESENTATIVE" ||
          m.memberType === "ORGANIZING_TEAM" ||
          m.responsibilities.includes("secret_santa") ||
          m.responsibilities.includes("secret_santa.manage"))
    )
    .map((m) => m.clubId);
}

export function canAdministerClubSecretSanta(
  user: AuthUserContext | null | undefined,
  clubId: string
): boolean {
  const scope = getAdministeredSecretSantaClubIds(user);
  if (scope === "ALL") return true;
  return scope.includes(clubId);
}

/**
 * Returns the user's active membership in the single designated Organizing Club.
 * Requires ACTIVE user status, CLUB_MEMBER or ADMIN role, active club membership,
 * and an active organizing club (isOrganizingClub === true && clubIsActive !== false).
 */
export function getOrganizingClubMembership(
  user: AuthUserContext | null | undefined
): ClubMembershipScope | undefined {
  if (!user || user.status !== "ACTIVE") return undefined;
  if (!hasRole(user, ["CLUB_MEMBER", "ADMIN"])) return undefined;
  return user.clubMemberships.find(
    (m) =>
      m.isActive &&
      m.isOrganizingClub === true &&
      m.clubIsActive !== false
  );
}

/**
 * Server-side boundary guard enforcing that only actual active members of the
 * designated Organizing Club may access the Club Member Portal and /api/club/*.
 */
export function requireOrganizingClubMember(
  user: AuthUserContext | null | undefined,
  message = "Active membership in the designated organizing club is required"
): ClubMembershipScope {
  const membership = getOrganizingClubMembership(user);
  if (!membership) {
    throw new ForbiddenError(message);
  }
  return membership;
}

/**
 * Shared authorization policy for the club-members-only Community & Gallery sections.
 * Grants access strictly to active organizing-club members or active administrators.
 */
export function canAccessClubCommunityAndGallery(
  user: AuthUserContext | null | undefined
): boolean {
  if (!user || user.status !== "ACTIVE") return false;
  if (hasRole(user, "ADMIN")) return true;
  return Boolean(getOrganizingClubMembership(user));
}

export function requireClubCommunityAndGalleryAccess(
  user: AuthUserContext | null | undefined,
  message = "Active organizing club membership or administrator access is required"
): AuthUserContext {
  if (!user || !canAccessClubCommunityAndGallery(user)) {
    throw new ForbiddenError(message);
  }
  return user;
}

/** Allows an active member of any active club (or an administrator) to place one tree wish. */
export function canSubmitTreeWish(
  user: AuthUserContext | null | undefined
): boolean {
  if (!user || user.status !== "ACTIVE") return false;
  if (hasRole(user, "ADMIN")) return true;
  return (
    hasRole(user, "CLUB_MEMBER") &&
    user.clubMemberships.some(
      (membership) => membership.isActive && membership.clubIsActive !== false
    )
  );
}

export function requireTreeWishSubmissionAccess(
  user: AuthUserContext | null | undefined,
  message = "Active club membership or administrator access is required to add a tree wish"
): AuthUserContext {
  if (!user || !canSubmitTreeWish(user)) {
    throw new ForbiddenError(message);
  }
  return user;
}

/**
 * Enforces strict club-member assigned-event scoping inside /api/club/*,
 * requiring both active organizing-club membership AND explicit assignment/tier capability.
 */
export function canOperateClubAssignedEvent(
  user: AuthUserContext | null | undefined,
  eventId: string,
  capability: "event" | "registrations" | "participation"
): boolean {
  const membership = getOrganizingClubMembership(user);
  if (!membership || !user) return false;

  if (capability === "event" && hasPermission(user, PERMISSIONS.EVENTS_UPDATE)) {
    return true;
  }
  if (
    capability === "registrations" &&
    hasPermission(user, PERMISSIONS.REGISTRATIONS_MANAGE)
  ) {
    return true;
  }
  if (
    capability === "participation" &&
    hasPermission(user, PERMISSIONS.PARTICIPATION_UPDATE)
  ) {
    return true;
  }

  if (!hasPermission(user, PERMISSIONS.EVENTS_MANAGE_ASSIGNED)) {
    return false;
  }

  const assignment = getActiveEventAssignment(user, eventId);
  if (!assignment) return false;

  if (capability === "event") return assignment.canManageEvent;
  if (capability === "registrations") return assignment.canManageRegistrations;
  if (capability === "participation") return assignment.canTrackParticipation;
  return false;
}

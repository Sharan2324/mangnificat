import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors/app-error";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
} from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  canAccessClubCommunityAndGallery,
  canAccessEvent,
  canAccessUserResource,
  canManageAssignedEvent,
  hasPermission,
  hasRole,
  requireClubCommunityAndGalleryAccess,
  requirePermission,
  requireRole,
  resolveEffectivePermissions,
} from "@/lib/permissions/policy";

function makeUser(overrides: Partial<AuthUserContext> = {}): AuthUserContext {
  return {
    id: "user-1",
    email: "user@college.edu",
    name: "Test User",
    status: "ACTIVE",
    roles: ["STUDENT"],
    permissions: new Set(DEFAULT_ROLE_PERMISSIONS.STUDENT),
    clubMemberships: [],
    eventAssignments: [],
    ...overrides,
  };
}

describe("Authorization and Permission Policy", () => {
  it("resolves role permissions with explicit grant and deny overrides", () => {
    const resolved = resolveEffectivePermissions({
      rolePermissions: [PERMISSIONS.EVENTS_MANAGE_ASSIGNED, PERMISSIONS.MEDIA_UPLOAD],
      userOverrides: [
        { permissionKey: PERMISSIONS.REGISTRATIONS_MANAGE, granted: true },
        { permissionKey: PERMISSIONS.MEDIA_UPLOAD, granted: false },
      ],
    });

    expect(resolved.has(PERMISSIONS.EVENTS_MANAGE_ASSIGNED)).toBe(true);
    expect(resolved.has(PERMISSIONS.REGISTRATIONS_MANAGE)).toBe(true);
    expect(resolved.has(PERMISSIONS.MEDIA_UPLOAD)).toBe(false);
  });

  it("denies all checks for suspended users", () => {
    const suspendedAdmin = makeUser({
      roles: ["ADMIN"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN),
      status: "SUSPENDED",
    });

    expect(hasRole(suspendedAdmin, "ADMIN")).toBe(false);
    expect(hasPermission(suspendedAdmin, PERMISSIONS.USERS_READ)).toBe(false);
    expect(() => requireRole(suspendedAdmin, "ADMIN")).toThrow(ForbiddenError);
    expect(() =>
      requirePermission(suspendedAdmin, PERMISSIONS.USERS_READ)
    ).toThrow(ForbiddenError);
  });

  it("enforces separate event publication status and visibility rules", () => {
    const student = makeUser({ id: "student-1", roles: ["STUDENT"] });
    const otherStudent = makeUser({ id: "student-2", roles: ["STUDENT"] });
    const clubMember = makeUser({
      id: "member-1",
      roles: ["CLUB_MEMBER"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
      clubMemberships: [
        {
          clubId: "club-a",
          clubIsActive: true,
          isOrganizingClub: true,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
          responsibilities: ["EVENT_COORDINATION"],
        },
      ],
      eventAssignments: [
        {
          eventId: "event-assigned",
          responsibility: "REGISTRATION_DESK",
          canManageEvent: false,
          canManageRegistrations: true,
          canTrackParticipation: false,
          isActive: true,
        },
      ],
    });
    const admin = makeUser({
      id: "admin-1",
      roles: ["ADMIN"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN),
    });

    // Draft event is hidden from guests & students even if visibility=PUBLIC
    const draftPublic = {
      id: "event-draft",
      publicationStatus: "DRAFT" as const,
      visibility: "PUBLIC" as const,
      ownerId: "admin-1",
      clubId: null,
    };
    expect(canAccessEvent(null, draftPublic)).toBe(false);
    expect(canAccessEvent(student, draftPublic)).toBe(false);
    expect(canAccessEvent(admin, draftPublic)).toBe(true);

    // Published PUBLIC event is accessible to guests & students
    const publishedPublic = {
      ...draftPublic,
      id: "event-pub",
      publicationStatus: "PUBLISHED" as const,
    };
    expect(canAccessEvent(null, publishedPublic)).toBe(true);
    expect(canAccessEvent(student, publishedPublic)).toBe(true);

    // Published CLUB_ONLY event denies guest & student, allows club member of that club
    const clubOnly = {
      id: "event-club",
      publicationStatus: "PUBLISHED" as const,
      visibility: "CLUB_ONLY" as const,
      ownerId: "admin-1",
      clubId: "club-a",
    };
    expect(canAccessEvent(null, clubOnly)).toBe(false);
    expect(canAccessEvent(student, clubOnly)).toBe(false);
    expect(canAccessEvent(clubMember, clubOnly)).toBe(true);

    // Published SELECTED_PARTICIPANTS event denies unselected students & guests
    const selectedOnly = {
      id: "event-selected",
      publicationStatus: "PUBLISHED" as const,
      visibility: "SELECTED_PARTICIPANTS" as const,
      ownerId: "admin-1",
      clubId: null,
      audienceUserIds: ["student-1"],
    };
    expect(canAccessEvent(null, selectedOnly)).toBe(false);
    expect(canAccessEvent(student, selectedOnly)).toBe(true);
    expect(canAccessEvent(otherStudent, selectedOnly)).toBe(false);
  });

  it("scopes club member event management to explicit assignments and capabilities", () => {
    const member = makeUser({
      id: "member-1",
      roles: ["CLUB_MEMBER"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
      eventAssignments: [
        {
          eventId: "event-1",
          responsibility: "REGISTRATION_DESK",
          canManageEvent: false,
          canManageRegistrations: true,
          canTrackParticipation: false,
          isActive: true,
        },
      ],
    });

    expect(canManageAssignedEvent(member, "event-1", "registrations")).toBe(true);
    expect(canManageAssignedEvent(member, "event-1", "event")).toBe(false);
    expect(canManageAssignedEvent(member, "event-2", "registrations")).toBe(false);
  });

  it("prevents IDOR access to other users' resources without elevated permission", () => {
    const studentA = makeUser({ id: "student-a" });
    expect(canAccessUserResource(studentA, "student-a", PERMISSIONS.USERS_READ)).toBe(true);
    expect(canAccessUserResource(studentA, "student-b", PERMISSIONS.USERS_READ)).toBe(false);
  });

  it("enforces club-members-only access policy identically across Community and Gallery", () => {
    const admin = makeUser({
      id: "admin-comm",
      roles: ["ADMIN"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN),
    });
    const orgMember = makeUser({
      id: "member-org",
      roles: ["CLUB_MEMBER"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
      clubMemberships: [
        {
          clubId: "org-club",
          clubIsActive: true,
          isOrganizingClub: true,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
          responsibilities: [],
        },
      ],
    });
    const otherClubMember = makeUser({
      id: "member-other",
      roles: ["CLUB_MEMBER"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
      clubMemberships: [
        {
          clubId: "other-club",
          clubIsActive: true,
          isOrganizingClub: false,
          memberType: "REPRESENTATIVE",
          isActive: true,
          responsibilities: [],
        },
      ],
    });
    const unclubbedMember = makeUser({
      id: "member-none",
      roles: ["CLUB_MEMBER"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
      clubMemberships: [],
    });
    const student = makeUser({ id: "student-comm", roles: ["STUDENT"] });
    const suspendedMember = makeUser({
      ...orgMember,
      id: "member-susp",
      status: "SUSPENDED",
    });

    expect(canAccessClubCommunityAndGallery(null)).toBe(false);
    expect(canAccessClubCommunityAndGallery(student)).toBe(false);
    expect(canAccessClubCommunityAndGallery(unclubbedMember)).toBe(false);
    expect(canAccessClubCommunityAndGallery(otherClubMember)).toBe(false);
    expect(canAccessClubCommunityAndGallery(suspendedMember)).toBe(false);
    expect(canAccessClubCommunityAndGallery(orgMember)).toBe(true);
    expect(canAccessClubCommunityAndGallery(admin)).toBe(true);

    expect(() => requireClubCommunityAndGalleryAccess(student)).toThrow(ForbiddenError);
    expect(() => requireClubCommunityAndGalleryAccess(orgMember)).not.toThrow();
  });
});

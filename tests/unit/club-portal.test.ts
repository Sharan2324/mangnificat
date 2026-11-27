import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors/app-error";
import { formatIstDate, formatIstDateTime } from "@/lib/format/date";
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
} from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  canOperateClubAssignedEvent,
  getOrganizingClubMembership,
  requireOrganizingClubMember,
} from "@/lib/permissions/policy";
import {
  clubCheckInSchema,
  clubSubmitMemorySchema,
  updateMemberTaskSchema,
} from "@/lib/validation/club-schemas";

function makeMember(overrides: Partial<AuthUserContext> = {}): AuthUserContext {
  return {
    id: "member-user-1",
    email: "member@college.edu",
    name: "Organizing Member",
    status: "ACTIVE",
    roles: ["CLUB_MEMBER"],
    permissions: new Set(DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER),
    clubMemberships: [
      {
        clubId: "org-club-1",
        clubSlug: "magnificate-organizing-club",
        clubName: "Magnificate Organizing Club",
        clubIsActive: true,
        isOrganizingClub: true,
        memberType: "ORGANIZING_TEAM",
        isActive: true,
        responsibilities: ["REGISTRATIONS"],
      },
    ],
    eventAssignments: [
      {
        eventId: "event-assigned-1",
        responsibility: "Check-in Desk",
        canManageEvent: false,
        canManageRegistrations: true,
        canTrackParticipation: true,
        isActive: true,
      },
    ],
    ...overrides,
  };
}

describe("Phase 3 Club Member Portal Policy, Schemas & Formatters", () => {
  it("allows only active members of the single active Organizing Club", () => {
    const valid = makeMember();
    expect(getOrganizingClubMembership(valid)?.clubId).toBe("org-club-1");
    expect(requireOrganizingClubMember(valid).memberType).toBe("ORGANIZING_TEAM");

    // Non-member ADMIN without club membership must be denied
    const nonMemberAdmin = makeMember({
      roles: ["ADMIN"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.ADMIN),
      clubMemberships: [],
    });
    expect(getOrganizingClubMembership(nonMemberAdmin)).toBeUndefined();
    expect(() => requireOrganizingClubMember(nonMemberAdmin)).toThrow(
      ForbiddenError
    );

    // Secondary non-organizing club member must be denied
    const secondaryClubMember = makeMember({
      clubMemberships: [
        {
          clubId: "other-club-2",
          clubSlug: "drama-club",
          clubName: "Drama Club",
          clubIsActive: true,
          isOrganizingClub: false,
          memberType: "REPRESENTATIVE",
          isActive: true,
          responsibilities: [],
        },
      ],
    });
    expect(getOrganizingClubMembership(secondaryClubMember)).toBeUndefined();

    // Inactive membership or inactive club denied
    const inactiveMember = makeMember({
      clubMemberships: [
        {
          clubId: "org-club-1",
          clubIsActive: true,
          isOrganizingClub: true,
          memberType: "ORGANIZING_TEAM",
          isActive: false,
          responsibilities: [],
        },
      ],
    });
    expect(getOrganizingClubMembership(inactiveMember)).toBeUndefined();

    const studentInClub = makeMember({
      roles: ["STUDENT"],
      permissions: new Set(DEFAULT_ROLE_PERMISSIONS.STUDENT),
    });
    expect(getOrganizingClubMembership(studentInClub)).toBeUndefined();
  });

  it("enforces club assigned-event capabilities and explicit deny overrides", () => {
    const member = makeMember();
    expect(canOperateClubAssignedEvent(member, "event-assigned-1", "registrations")).toBe(true);
    expect(canOperateClubAssignedEvent(member, "event-assigned-1", "participation")).toBe(true);
    expect(canOperateClubAssignedEvent(member, "event-assigned-1", "event")).toBe(false);
    expect(canOperateClubAssignedEvent(member, "event-other", "registrations")).toBe(false);

    const denied = makeMember({
      permissions: new Set(
        DEFAULT_ROLE_PERMISSIONS.CLUB_MEMBER.filter(
          (p) => p !== PERMISSIONS.EVENTS_MANAGE_ASSIGNED
        )
      ),
    });
    expect(canOperateClubAssignedEvent(denied, "event-assigned-1", "registrations")).toBe(false);
  });

  it("validates Phase 3 Club Portal Zod schemas and IST formatting", () => {
    expect(() =>
      clubCheckInSchema.parse({ eventId: "550e8400-e29b-41d4-a716-446655440000" })
    ).toThrow();
    expect(
      updateMemberTaskSchema.parse({ status: "COMPLETED", memberNotes: "Done" })
    ).toEqual({ status: "COMPLETED", memberNotes: "Done" });
    expect(() =>
      clubSubmitMemorySchema.parse({ title: "Too short story", story: "short" })
    ).toThrow();

    expect(formatIstDateTime("2026-12-01T00:00:00Z")).toContain("IST");
    expect(formatIstDate("2026-11-30T19:00:00Z")).toBe("2026-12-01");
  });
});

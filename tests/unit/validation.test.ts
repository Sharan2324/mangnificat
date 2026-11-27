import { describe, expect, it } from "vitest";
import {
  acceptInvitationSchema,
  createEventSchema,
  createInvitationSchema,
  createUnsentLetterSchema,
  loginSchema,
  moderateUnsentLetterSchema,
  passwordSchema,
} from "@/lib/validation/schemas";

describe("Validation schemas", () => {
  it("validates strong passwords and rejects weak ones", () => {
    expect(passwordSchema.safeParse("WinterFest2026!").success).toBe(true);
    expect(passwordSchema.safeParse("short1A").success).toBe(false);
    expect(passwordSchema.safeParse("alllowercase123").success).toBe(false);
    expect(passwordSchema.safeParse("ALLUPPERCASE123").success).toBe(false);
    expect(passwordSchema.safeParse("NoNumbersHereAtAll").success).toBe(false);
  });

  it("normalizes emails on login and invitation creation", () => {
    const login = loginSchema.parse({
      email: "  Student.Name@College.EDU ",
      password: "Password123",
    });
    expect(login.email).toBe("student.name@college.edu");

    const invite = createInvitationSchema.parse({
      email: "  New.Member@College.EDU ",
      roleKey: "CLUB_MEMBER",
      expiresInHours: 48,
    });
    expect(invite.email).toBe("new.member@college.edu");
    expect(invite.roleKey).toBe("CLUB_MEMBER");
  });

  it("rejects invalid invitation acceptance payloads", () => {
    const bad = acceptInvitationSchema.safeParse({
      token: "short",
      name: "A",
      password: "weak",
    });
    expect(bad.success).toBe(false);
  });

  it("validates event date ordering and team sizing", () => {
    const invalidDates = createEventSchema.safeParse({
      slug: "carol-night",
      title: "Carol Night",
      description: "Evening Christmas carol showcase at the quad.",
      startsAt: "2026-12-05T18:00:00Z",
      endsAt: "2026-12-05T17:00:00Z",
    });
    expect(invalidDates.success).toBe(false);

    const invalidTeamSize = createEventSchema.safeParse({
      slug: "treasure-hunt",
      title: "Christmas Treasure Hunt",
      description: "Campus-wide clues across festive landmarks.",
      startsAt: "2026-12-06T09:00:00Z",
      endsAt: "2026-12-06T16:00:00Z",
      teamSizeMin: 4,
      teamSizeMax: 2,
    });
    expect(invalidTeamSize.success).toBe(false);

    const valid = createEventSchema.safeParse({
      slug: "carol-night",
      title: "Carol Night",
      description: "Evening Christmas carol showcase at the quad.",
      startsAt: "2026-12-05T18:00:00Z",
      endsAt: "2026-12-05T21:00:00Z",
      visibility: "CLUB_ONLY",
      publicationStatus: "PUBLISHED",
    });
    expect(valid.success).toBe(true);
  });

  it("validates unsent letter submission and moderation payloads", () => {
    expect(
      createUnsentLetterSchema.safeParse({
        recipientLabel: "To my hostel roommate",
        body: "Too short",
      }).success
    ).toBe(false);

    expect(
      createUnsentLetterSchema.safeParse({
        recipientLabel: "To my hostel roommate",
        body: "Thank you for helping me survive finals week with warm tea.",
      }).success
    ).toBe(true);

    expect(
      moderateUnsentLetterSchema.safeParse({ status: "INVALID" }).success
    ).toBe(false);
  });
});

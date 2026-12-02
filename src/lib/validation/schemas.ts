import { z } from "zod";
import {
  isValidIsoTimestampWithExplicitOffset,
  isValidIstDateString,
  istDateStartUtc,
} from "@/lib/format/date";

export const strictIsoTimestampSchema = z.union([
  z.date().refine((d) => Number.isFinite(d.getTime()), {
    message: "Invalid timestamp",
  }),
  z
    .string()
    .trim()
    .refine(isValidIsoTimestampWithExplicitOffset, {
      message:
        "Timestamp must be a valid ISO-8601 date/time with explicit timezone offset (Z or ±HH:MM)",
    })
    .transform((v) => new Date(v)),
]);

export const strictIstScheduleDateSchema = z.union([
  z.date().refine((d) => Number.isFinite(d.getTime()), {
    message: "Invalid schedule date",
  }),
  z
    .string()
    .trim()
    .refine(
      (v) =>
        isValidIstDateString(v) || isValidIsoTimestampWithExplicitOffset(v),
      {
        message:
          "Schedule date must be a valid YYYY-MM-DD calendar date or ISO timestamp with explicit timezone offset",
      }
    )
    .transform((v) =>
      isValidIstDateString(v) ? istDateStartUtc(v) : new Date(v)
    ),
]);

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters long")
  .max(128, "Password must not exceed 128 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const clubMemberApplicationSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(2, "Enter your full name").max(120),
  password: passwordSchema,
});

export const reviewClubMemberApplicationSchema = z.object({
  applicationId: z.string().uuid(),
  decision: z.enum(["APPROVE", "REJECT"]),
});

export const roleKeySchema = z.enum(["ADMIN", "CLUB_MEMBER", "STUDENT"]);
export const invitableRoleSchema = z.enum(["STUDENT", "CLUB_MEMBER", "ADMIN"]);
export const clubMemberTypeSchema = z.enum([
  "REPRESENTATIVE",
  "ORGANIZING_TEAM",
  "VOLUNTEER",
]);

export const createInvitationSchema = z
  .object({
    email: emailSchema,
    inviteeName: z.string().trim().min(2).max(120).optional(),
    studentIdentifier: z.string().trim().min(2).max(64).optional(),
    department: z.string().trim().min(2).max(120).optional(),
    yearOfStudy: z.coerce.number().int().min(1).max(8).optional(),
    roleKey: invitableRoleSchema.default("STUDENT"),
    clubId: z.string().uuid().optional(),
    clubMemberType: clubMemberTypeSchema.optional(),
    intendedResponsibilities: z
      .array(z.string().trim().min(2).max(64))
      .max(10)
      .optional(),
    expiresInHours: z.coerce.number().int().min(1).max(720).default(72),
  })
  .refine(
    (data) =>
      data.roleKey === "CLUB_MEMBER" ||
      (!data.clubId && !data.clubMemberType && !data.intendedResponsibilities),
    {
      message:
        "Club assignment fields can only be set for CLUB_MEMBER invitations",
      path: ["clubId"],
    }
  )
  .refine(
    (data) =>
      Boolean(data.clubId) ||
      (!data.clubMemberType && !data.intendedResponsibilities),
    {
      message: "clubId is required when assigning club member type or responsibilities",
      path: ["clubId"],
    }
  );

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token").max(256),
  name: z.string().trim().min(2, "Full name is required").max(120),
  password: passwordSchema,
  studentIdentifier: z.string().trim().min(2).max(64).optional(),
  department: z.string().trim().min(2).max(120).optional(),
  yearOfStudy: z.coerce.number().int().min(1).max(8).optional(),
  phone: z.string().trim().min(6).max(32).optional(),
});

export const revokeInvitationSchema = z.object({
  invitationId: z.string().uuid(),
});

export const updateUserRoleSchema = z.object({
  roleKeys: z
    .array(roleKeySchema)
    .min(1, "At least one role is required")
    .transform((arr) => Array.from(new Set(arr))),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().trim().min(3).max(500).optional(),
});

export const eventVisibilitySchema = z.enum([
  "PUBLIC",
  "CLUB_ONLY",
  "SELECTED_PARTICIPANTS",
]);

export const eventStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "CANCELLED",
  "ARCHIVED",
]);

export const createEventSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case")
      .min(3)
      .max(100),
    title: z.string().trim().min(3).max(160),
    subtitle: z.string().trim().max(240).optional(),
    description: z.string().trim().min(10).max(10_000),
    category: z.string().trim().max(80).optional(),
    venue: z.string().trim().max(160).optional(),
    startsAt: strictIsoTimestampSchema,
    endsAt: strictIsoTimestampSchema,
    registrationOpensAt: strictIsoTimestampSchema.optional(),
    registrationClosesAt: strictIsoTimestampSchema.optional(),
    capacity: z.coerce.number().int().min(1).max(50_000).optional(),
    teamSizeMin: z.coerce.number().int().min(1).max(20).default(1),
    teamSizeMax: z.coerce.number().int().min(1).max(20).default(1),
    publicationStatus: eventStatusSchema.default("DRAFT"),
    visibility: eventVisibilitySchema.default("PUBLIC"),
    requiresApproval: z.boolean().default(false),
    clubId: z.string().uuid().optional(),
    bannerMediaId: z.string().uuid().optional(),
    selectedParticipantIds: z
      .array(z.string().uuid())
      .max(500)
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
  })
  .refine((data) => data.endsAt > data.startsAt, {
    message: "Event end time must be after start time",
    path: ["endsAt"],
  })
  .refine(
    (data) =>
      !data.registrationOpensAt ||
      !data.registrationClosesAt ||
      data.registrationClosesAt > data.registrationOpensAt,
    {
      message: "Registration close time must be after open time",
      path: ["registrationClosesAt"],
    }
  )
  .refine((data) => data.teamSizeMax >= data.teamSizeMin, {
    message: "Maximum team size must be >= minimum team size",
    path: ["teamSizeMax"],
  });

const answerPrimitiveSchema = z.union([
  z.string().max(500),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(120)).max(20),
]);

export const registerEventSchema = z.object({
  eventId: z.string().uuid(),
  teamName: z.string().trim().min(2).max(120).optional(),
  teamMemberIds: z.array(z.string().uuid()).max(19).optional(),
  answers: z
    .record(z.string().min(1).max(64), answerPrimitiveSchema)
    .refine((obj) => Object.keys(obj).length <= 25, {
      message: "Too many registration answer fields (max 25)",
    })
    .refine((obj) => Buffer.byteLength(JSON.stringify(obj), "utf8") <= 8192, {
      message: "Registration answers exceed 8 KB size limit",
    })
    .optional(),
});

export const createUnsentLetterSchema = z.object({
  recipientLabel: z.string().trim().min(1, "Recipient label is required").max(120),
  title: z.string().trim().max(160).optional(),
  body: z
    .string()
    .trim()
    .min(10, "Letter must be at least 10 characters")
    .max(3000, "Letter must not exceed 3000 characters"),
  moodTag: z.string().trim().max(40).optional(),
});

export const moderateUnsentLetterSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  moderationNotes: z.string().trim().max(500).optional(),
});

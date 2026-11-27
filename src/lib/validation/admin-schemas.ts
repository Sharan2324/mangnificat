import { z } from "zod";
import { BadRequestError } from "@/lib/errors/app-error";
import {
  clubMemberTypeSchema,
  eventStatusSchema,
  eventVisibilitySchema,
} from "./schemas";

const uuidSchema = z.string().uuid();

export function parseUuidParam(value: string, label = "ID"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new BadRequestError(`Invalid ${label} format; expected UUID`);
  }
  return parsed.data;
}

export const kebabSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case")
  .min(3)
  .max(100);

export const keyIdentifierSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{2,100}$/, "Key must use lowercase letters, numbers, '.', '_', or '-'");

export const time24HourSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use 24-hour HH:MM format");

export const updateEventSchema = z
  .object({
    slug: kebabSlugSchema.optional(),
    title: z.string().trim().min(3).max(160).optional(),
    subtitle: z.string().trim().max(240).nullable().optional(),
    description: z.string().trim().min(10).max(10_000).optional(),
    category: z.string().trim().max(80).nullable().optional(),
    venue: z.string().trim().max(160).nullable().optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
    registrationOpensAt: z.coerce.date().nullable().optional(),
    registrationClosesAt: z.coerce.date().nullable().optional(),
    capacity: z.coerce.number().int().min(1).max(50_000).nullable().optional(),
    teamSizeMin: z.coerce.number().int().min(1).max(20).optional(),
    teamSizeMax: z.coerce.number().int().min(1).max(20).optional(),
    publicationStatus: eventStatusSchema.optional(),
    visibility: eventVisibilitySchema.optional(),
    requiresApproval: z.boolean().optional(),
    clubId: z.string().uuid().nullable().optional(),
    bannerMediaId: z.string().uuid().nullable().optional(),
    selectedParticipantIds: z
      .array(z.string().uuid())
      .max(500)
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
  })
  .refine(
    (data) => !data.startsAt || !data.endsAt || data.endsAt > data.startsAt,
    {
      message: "Event end time must be after start time",
      path: ["endsAt"],
    }
  )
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
  .refine(
    (data) =>
      data.teamSizeMin === undefined ||
      data.teamSizeMax === undefined ||
      data.teamSizeMax >= data.teamSizeMin,
    {
      message: "Maximum team size must be >= minimum team size",
      path: ["teamSizeMax"],
    }
  );

export const upsertEventAssignmentSchema = z.object({
  userId: z.string().uuid(),
  clubMembershipId: z.string().uuid().nullable().optional(),
  responsibility: z.string().trim().min(2).max(120),
  canManageEvent: z.boolean().default(false),
  canManageRegistrations: z.boolean().default(false),
  canTrackParticipation: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const createScheduleItemSchema = z
  .object({
    eventId: z.string().uuid().nullable().optional(),
    dayDate: z.coerce.date(),
    startTime: time24HourSchema,
    endTime: time24HourSchema,
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000).nullable().optional(),
    venue: z.string().trim().max(160).nullable().optional(),
    track: z.string().trim().max(80).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
    isPublished: z.boolean().default(false),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: "End time must be later than start time",
    path: ["endTime"],
  });

export const updateScheduleItemSchema = z
  .object({
    eventId: z.string().uuid().nullable().optional(),
    dayDate: z.coerce.date().optional(),
    startTime: time24HourSchema.optional(),
    endTime: time24HourSchema.optional(),
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    venue: z.string().trim().max(160).nullable().optional(),
    track: z.string().trim().max(80).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
    isPublished: z.boolean().optional(),
  })
  .refine(
    (d) => !d.startTime || !d.endTime || d.endTime > d.startTime,
    {
      message: "End time must be later than start time",
      path: ["endTime"],
    }
  );

export const registrationStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "WAITLISTED",
  "CANCELLED",
  "REJECTED",
]);

export const adminUpdateRegistrationSchema = z
  .object({
    registrationId: z.string().uuid(),
    status: registrationStatusSchema.optional(),
    checkedIn: z.boolean().optional(),
  })
  .refine(
    (d) => d.status !== undefined || d.checkedIn !== undefined,
    { message: "Specify status or checkedIn update" }
  );

export const adminUpdateUserProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  studentIdentifier: z.string().trim().min(2).max(64).nullable().optional(),
  department: z.string().trim().min(2).max(120).nullable().optional(),
  yearOfStudy: z.coerce.number().int().min(1).max(8).nullable().optional(),
  phone: z.string().trim().min(6).max(32).nullable().optional(),
});

export const createClubSchema = z.object({
  slug: kebabSlugSchema,
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().default(true),
  isOrganizingClub: z.boolean().default(true),
});

export const updateClubSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
  isOrganizingClub: z.boolean().optional(),
});

export const upsertClubMembershipSchema = z.object({
  clubId: z.string().uuid(),
  userId: z.string().uuid(),
  memberType: clubMemberTypeSchema.default("ORGANIZING_TEAM"),
  title: z.string().trim().max(120).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const createResponsibilitySchema = z.object({
  clubMembershipId: z.string().uuid(),
  code: keyIdentifierSchema,
  label: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateUserPermissionOverrideSchema = z.object({
  permissionKey: z.string().trim().min(2).max(100),
  action: z.enum(["GRANT", "DENY", "RESET"]),
});

export const participationStatusSchema = z.enum([
  "REGISTERED",
  "ATTENDED",
  "COMPLETED",
  "AWARDED",
]);

export const createParticipationRecordSchema = z.object({
  userId: z.string().uuid(),
  eventId: z.string().uuid().nullable().optional(),
  activityType: z.string().trim().min(2).max(80),
  status: participationStatusSchema.default("ATTENDED"),
  points: z.coerce.number().int().min(0).max(10_000).default(0),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const updateParticipationRecordSchema = z.object({
  activityType: z.string().trim().min(2).max(80).optional(),
  status: participationStatusSchema.optional(),
  points: z.coerce.number().int().min(0).max(10_000).optional(),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const syncParticipationSchema = z.object({
  eventId: z.string().uuid(),
  points: z.coerce.number().int().min(0).max(1000).default(10),
});

export const createSecretSantaCampaignSchema = z.object({
  clubId: z.string().uuid().optional(),
  year: z.coerce.number().int().min(2024).max(2100).default(2026),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  budgetRule: z.string().trim().max(160).nullable().optional(),
  signupOpensAt: z.coerce.date().nullable().optional(),
  signupClosesAt: z.coerce.date().nullable().optional(),
  exchangeAt: z.coerce.date().nullable().optional(),
});

export const updateSecretSantaCampaignSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  budgetRule: z.string().trim().max(160).nullable().optional(),
  status: z.enum(["DRAFT", "SIGNUP_OPEN", "MATCHED", "COMPLETED"]).optional(),
  signupOpensAt: z.coerce.date().nullable().optional(),
  signupClosesAt: z.coerce.date().nullable().optional(),
  exchangeAt: z.coerce.date().nullable().optional(),
});

export const addSecretSantaParticipantSchema = z.object({
  userId: z.string().uuid(),
  wishlist: z.string().trim().max(1000).nullable().optional(),
  preferences: z.string().trim().max(1000).nullable().optional(),
  allergiesOrNotes: z.string().trim().max(500).nullable().optional(),
});

export const updateSecretSantaPairSchema = z
  .object({
    pairId: z.string().uuid(),
    giftStatus: z.enum(["PENDING", "PURCHASED", "DROPPED_OFF", "RECEIVED"]).optional(),
    revealAllowed: z.boolean().optional(),
  })
  .refine(
    (d) => d.giftStatus !== undefined || d.revealAllowed !== undefined,
    { message: "Specify giftStatus or revealAllowed update" }
  );

export const createTreasureHuntSchema = z.object({
  slug: kebabSlugSchema,
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(5000),
  participationMode: z.enum(["INDIVIDUAL", "TEAM", "BOTH"]).default("BOTH"),
  isActive: z.boolean().default(false),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  maxTeamSize: z.coerce.number().int().min(1).max(20).default(4),
});

export const updateTreasureHuntSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(5).max(5000).optional(),
  participationMode: z.enum(["INDIVIDUAL", "TEAM", "BOTH"]).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  maxTeamSize: z.coerce.number().int().min(1).max(20).optional(),
});

export const createTreasureHuntClueSchema = z.object({
  orderIndex: z.coerce.number().int().min(1).max(200),
  title: z.string().trim().min(2).max(160),
  prompt: z.string().trim().min(5).max(4000),
  hint: z.string().trim().max(1000).nullable().optional(),
  clueType: z
    .enum(["TEXT_CODE", "QR_TOKEN", "MANUAL_MARSHAL"])
    .default("TEXT_CODE"),
  answer: z.string().trim().min(1).max(256),
  points: z.coerce.number().int().min(0).max(5000).default(10),
  isActive: z.boolean().default(true),
});

export const updateTreasureHuntClueSchema = z.object({
  orderIndex: z.coerce.number().int().min(1).max(200).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  prompt: z.string().trim().min(5).max(4000).optional(),
  hint: z.string().trim().max(1000).nullable().optional(),
  clueType: z
    .enum(["TEXT_CODE", "QR_TOKEN", "MANUAL_MARSHAL"])
    .optional(),
  answer: z.string().trim().min(1).max(256).optional(),
  points: z.coerce.number().int().min(0).max(5000).optional(),
  isActive: z.boolean().optional(),
});

export const marshalVerifyClueSchema = z.object({
  clueId: z.string().uuid(),
  participantId: z.string().uuid(),
  isCorrect: z.boolean().default(true),
});

export const moderationStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);

export const createGalleryItemSchema = z.object({
  title: z.string().trim().min(2).max(160),
  caption: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  mediaAssetId: z.string().uuid(),
  eventId: z.string().uuid().nullable().optional(),
  moderationStatus: moderationStatusSchema.default("APPROVED"),
  isFeatured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const updateGalleryItemSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  caption: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  eventId: z.string().uuid().nullable().optional(),
  moderationStatus: moderationStatusSchema.optional(),
  isFeatured: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const createMemoryItemSchema = z.object({
  title: z.string().trim().min(2).max(160),
  story: z.string().trim().min(10).max(5000),
  yearOrTag: z.string().trim().max(80).nullable().optional(),
  mediaAssetId: z.string().uuid().nullable().optional(),
  moderationStatus: moderationStatusSchema.default("APPROVED"),
  isFeatured: z.boolean().default(false),
});

export const updateMemoryItemSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  story: z.string().trim().min(10).max(5000).optional(),
  yearOrTag: z.string().trim().max(80).nullable().optional(),
  mediaAssetId: z.string().uuid().nullable().optional(),
  moderationStatus: moderationStatusSchema.optional(),
  isFeatured: z.boolean().optional(),
});

export const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    body: z.string().trim().min(5).max(5000),
    priority: z.enum(["NORMAL", "IMPORTANT", "URGENT"]).default("NORMAL"),
    audience: z
      .enum(["PUBLIC", "STUDENTS", "CLUB_MEMBERS", "ALL_INTERNAL"])
      .default("PUBLIC"),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    pinned: z.boolean().default(false),
    publishAt: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
  })
  .refine(
    (d) => !d.publishAt || !d.expiresAt || d.expiresAt > d.publishAt,
    {
      message: "Expiration time must be after publish time",
      path: ["expiresAt"],
    }
  );

export const updateAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    body: z.string().trim().min(5).max(5000).optional(),
    priority: z.enum(["NORMAL", "IMPORTANT", "URGENT"]).optional(),
    audience: z
      .enum(["PUBLIC", "STUDENTS", "CLUB_MEMBERS", "ALL_INTERNAL"])
      .optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
    pinned: z.boolean().optional(),
    publishAt: z.coerce.date().nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
  })
  .refine(
    (d) => !d.publishAt || !d.expiresAt || d.expiresAt > d.publishAt,
    {
      message: "Expiration time must be after publish time",
      path: ["expiresAt"],
    }
  );

export const createContentBlockSchema = z.object({
  key: keyIdentifierSchema,
  section: z.string().trim().min(2).max(80),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(300).nullable().optional(),
  body: z.string().trim().max(15_000).nullable().optional(),
  dataJson: z
    .record(z.string(), z.unknown())
    .refine(
      (obj) => Buffer.byteLength(JSON.stringify(obj), "utf8") <= 16_384,
      "Block JSON payload must not exceed 16 KB"
    )
    .nullable()
    .optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  isPublished: z.boolean().default(false),
});

export const updateContentBlockSchema = z.object({
  section: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  subtitle: z.string().trim().max(300).nullable().optional(),
  body: z.string().trim().max(15_000).nullable().optional(),
  dataJson: z
    .record(z.string(), z.unknown())
    .refine(
      (obj) => Buffer.byteLength(JSON.stringify(obj), "utf8") <= 16_384,
      "Block JSON payload must not exceed 16 KB"
    )
    .nullable()
    .optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  isPublished: z.boolean().optional(),
});

export const upsertPlatformSettingSchema = z.object({
  key: keyIdentifierSchema,
  category: z.string().trim().min(2).max(60),
  isPublic: z.boolean().default(false),
  description: z.string().trim().max(500).nullable().optional(),
  value: z
    .record(z.string(), z.unknown())
    .refine(
      (obj) => Buffer.byteLength(JSON.stringify(obj), "utf8") <= 16_384,
      "Setting JSON value must not exceed 16 KB"
    ),
});

export const eventEmailUpdateSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(5000),
  batchKey: z.string().trim().min(8).max(120).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const adminTestEmailSchema = z.object({
  recipientEmail: z.string().trim().email().max(254),
  templateType: z.enum(["INVITATION", "EVENT_UPDATE"]),
  eventId: z.string().uuid().optional(),
});

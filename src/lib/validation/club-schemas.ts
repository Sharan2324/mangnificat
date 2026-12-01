import { z } from "zod";
import {
  participationStatusSchema,
  registrationStatusSchema,
} from "./admin-schemas";
import {
  eventStatusSchema,
  eventVisibilitySchema,
  strictIsoTimestampSchema,
} from "./schemas";

export const taskStatusSchema = z.enum([
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
]);

export const updateMemberTaskSchema = z.object({
  status: taskStatusSchema,
  memberNotes: z.string().trim().max(1000).nullable().optional(),
});

export const clubUpdateEventSchema = z
  .object({
    subtitle: z.string().trim().max(240).nullable().optional(),
    description: z.string().trim().min(10).max(10_000).optional(),
    category: z.string().trim().max(80).nullable().optional(),
    venue: z.string().trim().max(160).nullable().optional(),
    startsAt: strictIsoTimestampSchema.optional(),
    endsAt: strictIsoTimestampSchema.optional(),
    registrationOpensAt: strictIsoTimestampSchema.nullable().optional(),
    registrationClosesAt: strictIsoTimestampSchema.nullable().optional(),
    capacity: z.coerce.number().int().min(1).max(50_000).nullable().optional(),
    teamSizeMin: z.coerce.number().int().min(1).max(20).optional(),
    teamSizeMax: z.coerce.number().int().min(1).max(20).optional(),
    publicationStatus: eventStatusSchema.optional(),
    visibility: eventVisibilitySchema.optional(),
    requiresApproval: z.boolean().optional(),
    bannerMediaId: z.string().uuid().nullable().optional(),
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

export const clubCheckInSchema = z
  .object({
    eventId: z.string().uuid(),
    registrationId: z.string().uuid().optional(),
    checkInCode: z.string().trim().min(3).max(64).optional(),
    checkedIn: z.boolean().default(true),
  })
  .refine(
    (d) => Boolean(d.registrationId) || Boolean(d.checkInCode),
    {
      message: "Provide either registrationId or checkInCode",
    }
  );

export const clubUpdateRegistrationSchema = z
  .object({
    status: registrationStatusSchema.optional(),
    checkedIn: z.boolean().optional(),
  })
  .refine(
    (d) => d.status !== undefined || d.checkedIn !== undefined,
    {
      message: "Specify status or checkedIn update",
    }
  );

export const clubCreateParticipationSchema = z.object({
  userId: z.string().uuid(),
  eventId: z.string().uuid(),
  activityType: z.string().trim().min(2).max(80),
  status: participationStatusSchema.default("ATTENDED"),
  points: z.coerce.number().int().min(0).max(10_000).default(0),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const clubUpdateParticipationSchema = z
  .object({
    activityType: z.string().trim().min(2).max(80).optional(),
    status: participationStatusSchema.optional(),
    points: z.coerce.number().int().min(0).max(10_000).optional(),
    remarks: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (d) =>
      d.activityType !== undefined ||
      d.status !== undefined ||
      d.points !== undefined ||
      d.remarks !== undefined,
    {
      message: "Specify at least one field to update",
    }
  );

export const clubSyncParticipationSchema = z.object({
  eventId: z.string().uuid(),
  points: z.coerce.number().int().min(0).max(1000).default(10),
});

export const clubSubmitGallerySchema = z.object({
  title: z.string().trim().min(2).max(160),
  caption: z.string().trim().max(1000).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  mediaAssetId: z.string().uuid(),
  eventId: z.string().uuid().nullable().optional(),
});

export const clubSubmitMemorySchema = z.object({
  title: z.string().trim().min(2).max(160),
  story: z.string().trim().min(10).max(5000),
  yearOrTag: z.string().trim().max(80).nullable().optional(),
  mediaAssetId: z.string().uuid().nullable().optional(),
});

import { z } from "zod";

export const createCommunityPostSchema = z.object({
  title: z
    .string()
    .trim()
    .max(160, "Title must not exceed 160 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || v === undefined || v.length >= 2,
      "Title must be at least 2 characters when provided"
    ),
  body: z
    .string()
    .trim()
    .min(3, "Post message must be at least 3 characters")
    .max(3000, "Post message must not exceed 3000 characters"),
  tag: z
    .string()
    .trim()
    .max(60, "Tag must not exceed 60 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const reportCommunityPostSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Please explain why this post is inappropriate (at least 5 characters)")
    .max(1000, "Report reason must not exceed 1000 characters"),
});

export const adminReviewCommunityReportSchema = z.object({
  status: z.enum(["DISMISSED"]),
  resolutionNotes: z
    .string()
    .trim()
    .max(500, "Resolution notes must not exceed 500 characters")
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

import { z } from "zod";

export const reportTargetTypeSchema = z.enum([
  "post",
  "comment",
  "user",
  "message",
]);

export const reportReasonSchema = z.enum([
  "spam",
  "harassment",
  "misinformation",
  "inappropriate",
  "scam",
  "other",
]);

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().trim().min(1, "Target is required."),
  reason: reportReasonSchema,
  details: z
    .string()
    .trim()
    .max(1000, "Details must be 1000 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const moderateContentSchema = z.object({
  id: z.string().uuid("Invalid target ID."),
  decision: z.enum(["approve", "hide", "restore"]),
  expectedStatus: z.enum(["pending", "published", "hidden"]).optional(),
  note: z
    .string()
    .trim()
    .max(500, "Note must be 500 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const resolveReportSchema = z.object({
  reportId: z.string().uuid("Invalid report ID."),
  decision: z.enum(["resolved", "dismissed"]),
  resolutionNote: z
    .string()
    .trim()
    .max(500, "Note must be 500 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const banUserSchema = z.object({
  userId: z.string().trim().min(1, "User is required."),
  reason: z
    .string()
    .trim()
    .min(3, "Ban reason must be at least 3 characters.")
    .max(500, "Ban reason must be 500 characters or fewer."),
  durationDays: z.enum(["1", "7", "30", "permanent"]),
  expectedBanned: z.boolean().optional(),
  expectedBanExpires: z.string().nullable().optional(),
});

export const unbanUserSchema = z.object({
  userId: z.string().trim().min(1, "User is required."),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  expectedBanReason: z.string().nullable().optional(),
  expectedBanExpires: z.string().nullable().optional(),
  expectedSuspensionId: z.string().nullable().optional(),
});

export const changeUserRoleSchema = z.object({
  userId: z.string().trim().min(1, "User is required."),
  role: z.enum(["USER", "MODERATOR", "ADMIN"]),
});

export type CreateReportInput = z.input<typeof createReportSchema>;
export type ModerateContentInput = z.input<typeof moderateContentSchema>;
export type ResolveReportInput = z.input<typeof resolveReportSchema>;
export type BanUserInput = z.input<typeof banUserSchema>;
export type UnbanUserInput = z.input<typeof unbanUserSchema>;
export type ChangeUserRoleInput = z.input<typeof changeUserRoleSchema>;

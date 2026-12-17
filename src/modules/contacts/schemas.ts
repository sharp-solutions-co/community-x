import { z } from "zod";

export const requestTrustedContactSchema = z.object({
  targetUserId: z.string().trim().min(1, "Select a community member."),
  message: z
    .string()
    .trim()
    .max(240, "Note must be 240 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const respondTrustedContactSchema = z.object({
  requestId: z.string().uuid("Invalid request."),
  decision: z.enum(["accepted", "declined"]),
});

export const trustedContactIdSchema = z.string().uuid("Invalid contact ID.");

export type RequestTrustedContactInput = z.infer<
  typeof requestTrustedContactSchema
>;
export type RespondTrustedContactInput = z.infer<
  typeof respondTrustedContactSchema
>;

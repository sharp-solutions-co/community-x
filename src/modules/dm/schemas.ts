import { z } from "zod";

const nonEmptyExactIdSchema = z
  .string()
  .refine(
    (v) => v.length > 0 && v.trim() === v && !v.includes("\u0000"),
    "Invalid user ID."
  );

export const sendMessageSchema = z.object({
  recipientId: nonEmptyExactIdSchema,
  body: z
    .string()
    .refine((v) => !v.includes("\u0000"), "Message contains invalid characters.")
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, "Message cannot be empty.")
    .refine((v) => v.length <= 4000, "Message must be 4000 characters or fewer."),
});

export const respondDmRequestSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID."),
  decision: z.enum(["accepted", "declined"]),
});

export const markConversationReadSchema = z.object({
  conversationId: z.string().uuid("Invalid conversation ID."),
  lastReadMessageId: z.string().uuid("Invalid message ID."),
});

export const blockUserSchema = z.object({
  targetUserId: nonEmptyExactIdSchema,
});

export type SendMessageInput = z.input<typeof sendMessageSchema>;
export type RespondDmRequestInput = z.input<typeof respondDmRequestSchema>;
export type MarkConversationReadInput = z.input<
  typeof markConversationReadSchema
>;
export type BlockUserInput = z.input<typeof blockUserSchema>;

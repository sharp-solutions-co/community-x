import { z } from "zod";

export const sendMessageSchema = z.object({
  recipientId: z.string().trim().min(1, "Recipient is required."),
  body: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(4000, "Message must be 4000 characters or fewer."),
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
  targetUserId: z.string().trim().min(1, "User is required."),
});

export type SendMessageInput = z.input<typeof sendMessageSchema>;
export type RespondDmRequestInput = z.input<typeof respondDmRequestSchema>;
export type MarkConversationReadInput = z.input<
  typeof markConversationReadSchema
>;
export type BlockUserInput = z.input<typeof blockUserSchema>;

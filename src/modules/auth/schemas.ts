import { z } from "zod";
import { normalizePhoneE164 } from "@/lib/phone";

export const phoneVisibilitySchema = z.enum(["public", "private"]);

export const phoneNumberFieldSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required.")
  .transform((value, ctx) => {
    const normalized = normalizePhoneE164(value);
    if (!normalized) {
      ctx.addIssue({
        code: "custom",
        message: "Enter a valid phone number with country code (e.g. +14155550100).",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name must be 80 characters or fewer."),
  phoneNumber: phoneNumberFieldSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  phoneVisibility: phoneVisibilitySchema.default("private"),
});

export const loginSchema = z.object({
  phoneNumber: phoneNumberFieldSchema,
  password: z.string().min(1, "Password is required."),
});

export const updateAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name must be 80 characters or fewer."),
  phoneVisibility: phoneVisibilitySchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

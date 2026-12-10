import { z } from "zod";

export const relativeRoleSchema = z.enum(["parent", "child", "spouse", "sibling"]);

export const familyGenderSchema = z.enum(["male", "female", "other", "unknown"]);

const optionalYearSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    const raw = typeof val === "string" ? val.trim() : val;
    if (raw === "" || raw === null || raw === undefined) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : Number.NaN;
  })
  .refine(
    (val) => val === null || (Number.isInteger(val) && val >= 1800 && val <= 2100),
    "Enter a valid year between 1800 and 2100."
  );

const optionalNotesSchema = z
  .string()
  .trim()
  .max(240, "Notes must be 240 characters or fewer.")
  .transform((v) => (v === "" ? null : v));

export const addPlaceholderRelativeSchema = z
  .object({
    anchorNodeId: z.string().uuid("Invalid anchor person."),
    relationship: relativeRoleSchema,
    displayName: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must be 80 characters or fewer."),
    gender: familyGenderSchema.default("unknown"),
    birthYear: optionalYearSchema.default(null),
    isDeceased: z.boolean().default(false),
    deathYear: optionalYearSchema.default(null),
    notes: optionalNotesSchema.default(""),
  })
  .superRefine((data, ctx) => {
    if (data.deathYear !== null && !data.isDeceased) {
      ctx.addIssue({
        code: "custom",
        path: ["deathYear"],
        message: "Mark as deceased to enter a death year.",
      });
    }
    if (
      data.birthYear !== null &&
      data.deathYear !== null &&
      data.deathYear < data.birthYear
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["deathYear"],
        message: "Death year cannot be earlier than birth year.",
      });
    }
  });

export const updatePlaceholderSchema = z
  .object({
    nodeId: z.string().uuid("Invalid person ID."),
    displayName: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must be 80 characters or fewer."),
    gender: familyGenderSchema.default("unknown"),
    birthYear: optionalYearSchema.default(null),
    isDeceased: z.boolean().default(false),
    deathYear: optionalYearSchema.default(null),
    notes: optionalNotesSchema.default(""),
  })
  .superRefine((data, ctx) => {
    if (data.deathYear !== null && !data.isDeceased) {
      ctx.addIssue({
        code: "custom",
        path: ["deathYear"],
        message: "Mark as deceased to enter a death year.",
      });
    }
    if (
      data.birthYear !== null &&
      data.deathYear !== null &&
      data.deathYear < data.birthYear
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["deathYear"],
        message: "Death year cannot be earlier than birth year.",
      });
    }
  });

export const requestMemberConnectionSchema = z.object({
  anchorNodeId: z.string().uuid("Invalid anchor person."),
  targetUserId: z.string().min(1, "Select a community member."),
  relationship: relativeRoleSchema,
  message: optionalNotesSchema.default(""),
});

export type RelativeRole = z.infer<typeof relativeRoleSchema>;
export type FamilyGender = z.infer<typeof familyGenderSchema>;
export type AddPlaceholderRelativeInput = z.input<
  typeof addPlaceholderRelativeSchema
>;
export type UpdatePlaceholderInput = z.input<typeof updatePlaceholderSchema>;
export type RequestMemberConnectionInput = z.input<
  typeof requestMemberConnectionSchema
>;

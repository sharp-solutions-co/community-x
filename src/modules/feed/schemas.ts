import { z } from "zod";
import { isSafeHttpUrl } from "@/lib/url";

export const postTypeSchema = z.enum([
  "general",
  "job",
  "event",
  "news",
  "matrimonial",
  "newborn",
  "obituary",
]);

export const feedFilterSchema = z.enum([
  "all",
  "general",
  "job",
  "event",
  "news",
  "matrimonial",
  "newborn",
  "obituary",
]);

const optionalUrlSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => (val ?? "").trim())
  .refine(
    (val) => val === "" || (isSafeHttpUrl(val) && /^https?:\/\//i.test(val)),
    "Enter a valid http:// or https:// URL."
  )
  .transform((val) => (val === "" ? null : new URL(val).toString()))
  .default(null);

const optionalTextSchema = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .transform((val) => (val === "" ? null : val));

const basePostFields = {
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(140, "Title must be 140 characters or fewer."),
  body: z
    .string()
    .trim()
    .min(10, "Details must be at least 10 characters.")
    .max(5000, "Details must be 5000 characters or fewer."),
  externalUrl: optionalUrlSchema,
  attachmentReceipts: z.array(z.string().min(1)).max(4).default([]),
};

export const createGeneralPostSchema = z
  .object({
    type: z.literal("general"),
    title: z
      .string()
      .trim()
      .max(140, "Title must be 140 characters or fewer.")
      .optional()
      .default(""),
    body: z
      .string()
      .trim()
      .max(5000, "Details must be 5000 characters or fewer.")
      .optional()
      .default(""),
    externalUrl: optionalUrlSchema,
    attachmentReceipts: z.array(z.string().min(1)).max(4).default([]),
  })
  .refine(
    (data) => data.body.length > 0 || data.attachmentReceipts.length > 0,
    {
      message: "Write a message or attach an image.",
      path: ["body"],
    }
  );

export const createJobPostSchema = z.object({
  type: z.literal("job"),
  ...basePostFields,
  intent: z.enum(["hiring", "seeking"]),
  companyOrPerson: optionalTextSchema(120),
  location: optionalTextSchema(120),
  workMode: z.enum(["onsite", "remote", "hybrid"]),
  employmentType: z.enum([
    "full_time",
    "part_time",
    "contract",
    "freelance",
    "internship",
  ]),
  compensation: optionalTextSchema(100),
  contactNote: optionalTextSchema(240),
});

export const createEventPostSchema = z
  .object({
    type: z.literal("event"),
    ...basePostFields,
    startsAt: z.iso.datetime({
      offset: true,
      message: "Enter a valid start date and time.",
    }),
    endsAt: z
      .union([
        z.literal(""),
        z.iso.datetime({
          offset: true,
          message: "Enter a valid end date and time.",
        }),
      ])
      .optional()
      .default(""),
    venue: optionalTextSchema(160),
    externalUrl: optionalUrlSchema,
    isPinned: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const start = new Date(data.startsAt);
    if (Number.isNaN(start.getTime())) {
      ctx.addIssue({
        code: "custom",
        path: ["startsAt"],
        message: "Enter a valid start date and time.",
      });
      return;
    }
    if (data.endsAt) {
      const end = new Date(data.endsAt);
      if (Number.isNaN(end.getTime())) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "Enter a valid end date and time.",
        });
      } else if (end < start) {
        ctx.addIssue({
          code: "custom",
          path: ["endsAt"],
          message: "End time must be after start time.",
        });
      }
    }
  });

export const createNewsPostSchema = z.object({
  type: z.literal("news"),
  ...basePostFields,
  externalUrl: optionalUrlSchema,
  isPinned: z.boolean().default(false),
});

export const createMatrimonialPostSchema = z.object({
  type: z.literal("matrimonial"),
  ...basePostFields,
  lookingFor: z.enum(["bride", "groom"]),
  postedFor: z.enum(["self", "son", "daughter", "sibling", "relative"]),
  age: z.coerce
    .number()
    .int("Age must be a whole number.")
    .min(18, "Subject must be at least 18 years old.")
    .max(100, "Age must be 100 or fewer."),
  maritalStatus: z.enum(["never_married", "divorced", "widowed"]),
  city: optionalTextSchema(100),
  education: optionalTextSchema(120),
  occupation: optionalTextSchema(120),
  preferences: optionalTextSchema(1000),
  adultConsentConfirmed: z.literal(true, {
    message: "You must confirm the person is 18+ and consented to this listing.",
  }),
});

export const createLifeEventPostSchema = z.object({
  type: z.enum(["newborn", "obituary"]),
  ...basePostFields,
  honoreeName: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(120, "Name must be 120 characters or fewer."),
  familyName: optionalTextSchema(160),
  eventDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date (YYYY-MM-DD).")
    .refine((val) => {
      const [yearStr, monthStr, dayStr] = val.split("-");
      const year = Number(yearStr);
      const month = Number(monthStr);
      const day = Number(dayStr);
      const dt = new Date(Date.UTC(year, month - 1, day));
      return (
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
      );
    }, "Enter a valid calendar date."),
  location: optionalTextSchema(160),
  memorialDetails: optionalTextSchema(600),
});

export const createPostSchema = z.discriminatedUnion("type", [
  createGeneralPostSchema,
  createJobPostSchema,
  createEventPostSchema,
  createNewsPostSchema,
  createMatrimonialPostSchema,
  createLifeEventPostSchema,
]);

export const createCommentSchema = z
  .object({
    postId: z.string().uuid("Invalid post ID."),
    body: z
      .string()
      .trim()
      .max(2000, "Comment must be 2000 characters or fewer.")
      .default(""),
    externalUrl: optionalUrlSchema,
    imageReceipt: z.string().min(1).nullable().default(null),
  })
  .refine(
    (data) => data.body.length > 0 || data.imageReceipt !== null,
    {
      message: "Write a comment or attach an image.",
      path: ["body"],
    }
  );

export type PostType = z.infer<typeof postTypeSchema>;
export type FeedFilter = z.infer<typeof feedFilterSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreatePostFormInput = z.input<typeof createPostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CreateCommentFormInput = z.input<typeof createCommentSchema>;

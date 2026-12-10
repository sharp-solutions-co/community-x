import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const phoneVisibilityEnum = pgEnum("phone_visibility", [
  "public",
  "private",
]);

export const userRoleEnum = pgEnum("user_role", [
  "ADMIN",
  "MODERATOR",
  "USER",
]);

export const postTypeEnum = pgEnum("post_type", [
  "job",
  "event",
  "news",
  "matrimonial",
  "newborn",
  "obituary",
]);

export const postStatusEnum = pgEnum("post_status", [
  "published",
  "pending",
  "hidden",
]);

export const jobIntentEnum = pgEnum("job_intent", ["hiring", "seeking"]);

export const jobEmploymentTypeEnum = pgEnum("job_employment_type", [
  "full_time",
  "part_time",
  "contract",
  "freelance",
  "internship",
]);

export const jobWorkModeEnum = pgEnum("job_work_mode", [
  "onsite",
  "remote",
  "hybrid",
]);

export const matrimonialLookingForEnum = pgEnum("matrimonial_looking_for", [
  "bride",
  "groom",
]);

export const matrimonialPostedForEnum = pgEnum("matrimonial_posted_for", [
  "self",
  "son",
  "daughter",
  "sibling",
  "relative",
]);

export const maritalStatusEnum = pgEnum("marital_status", [
  "never_married",
  "divorced",
  "widowed",
]);

export const attachmentKindEnum = pgEnum("attachment_kind", [
  "image",
  "pdf",
]);

export const commentStatusEnum = pgEnum("comment_status", [
  "published",
  "pending",
  "hidden",
]);

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  phoneNumber: text("phone_number").notNull().unique(),
  phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
  phoneVisibility: phoneVisibilityEnum("phone_visibility")
    .notNull()
    .default("private"),
  role: userRoleEnum("role").notNull().default("USER"),
  banned: boolean("banned").notNull().default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  impersonatedBy: text("impersonated_by"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const actionRateLimit = pgTable("action_rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: postTypeEnum("type").notNull(),
    status: postStatusEnum("status").notNull().default("published"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    externalUrl: text("external_url"),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { precision: 3, withTimezone: true }),
  },
  (t) => [
    index("posts_main_feed_idx")
      .on(t.createdAt.desc(), t.id.desc())
      .where(
        sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL AND ${t.type} IN ('job', 'event', 'news', 'matrimonial')`
      ),
    index("posts_type_feed_idx")
      .on(t.type, t.createdAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
    index("posts_author_idx").on(t.authorId, t.createdAt.desc()),
    index("posts_moderation_idx").on(t.status, t.createdAt.desc()),
  ]
);

export const jobPosts = pgTable("job_posts", {
  postId: uuid("post_id")
    .primaryKey()
    .references(() => posts.id, { onDelete: "cascade" }),
  intent: jobIntentEnum("intent").notNull(),
  companyOrPerson: text("company_or_person"),
  location: text("location"),
  workMode: jobWorkModeEnum("work_mode").notNull().default("onsite"),
  employmentType: jobEmploymentTypeEnum("employment_type")
    .notNull()
    .default("full_time"),
  compensation: text("compensation"),
  contactNote: text("contact_note"),
  isClosed: boolean("is_closed").notNull().default(false),
});

export const eventNewsPosts = pgTable(
  "event_news_posts",
  {
    postId: uuid("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { precision: 3, withTimezone: true }),
    endsAt: timestamp("ends_at", { precision: 3, withTimezone: true }),
    venue: text("venue"),
    externalUrl: text("external_url"),
    isPinned: boolean("is_pinned").notNull().default(false),
  },
  (t) => [
    check(
      "event_news_dates_check",
      sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} >= ${t.startsAt}`
    ),
  ]
);

export const matrimonialPosts = pgTable(
  "matrimonial_posts",
  {
    postId: uuid("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    lookingFor: matrimonialLookingForEnum("looking_for").notNull(),
    postedFor: matrimonialPostedForEnum("posted_for").notNull().default("self"),
    age: integer("age").notNull(),
    maritalStatus: maritalStatusEnum("marital_status")
      .notNull()
      .default("never_married"),
    city: text("city"),
    education: text("education"),
    occupation: text("occupation"),
    preferences: text("preferences"),
    adultConsentConfirmed: boolean("adult_consent_confirmed")
      .notNull()
      .default(false),
    isClosed: boolean("is_closed").notNull().default(false),
  },
  (t) => [
    check("matrimonial_age_check", sql`${t.age} >= 18 AND ${t.age} <= 100`),
    check(
      "matrimonial_consent_check",
      sql`${t.adultConsentConfirmed} = true`
    ),
  ]
);

export const lifeEvents = pgTable("life_events", {
  postId: uuid("post_id")
    .primaryKey()
    .references(() => posts.id, { onDelete: "cascade" }),
  honoreeName: text("honoree_name").notNull(),
  familyName: text("family_name"),
  eventDate: date("event_date", { mode: "string" }).notNull(),
  location: text("location"),
  memorialDetails: text("memorial_details"),
});

export const postAttachments = pgTable(
  "post_attachments",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    uploaderId: text("uploader_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: attachmentKindEnum("kind").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("post_attachments_post_idx").on(
      t.postId,
      t.sortOrder.asc(),
      t.createdAt.asc()
    ),
    check(
      "post_attachments_mime_check",
      sql`${t.mimeType} IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')`
    ),
    check(
      "post_attachments_size_check",
      sql`${t.byteSize} > 0 AND ${t.byteSize} <= 10485760`
    ),
  ]
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull().default(""),
    externalUrl: text("external_url"),
    imageStorageKey: text("image_storage_key").unique(),
    imageMimeType: text("image_mime_type"),
    imageByteSize: integer("image_byte_size"),
    imageWidth: integer("image_width"),
    imageHeight: integer("image_height"),
    status: commentStatusEnum("status").notNull().default("published"),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { precision: 3, withTimezone: true }),
  },
  (t) => [
    check(
      "comments_content_check",
      sql`length(trim(${t.body})) > 0 OR ${t.imageStorageKey} IS NOT NULL`
    ),
    check(
      "comments_image_mime_check",
      sql`${t.imageMimeType} IS NULL OR ${t.imageMimeType} IN ('image/jpeg', 'image/png', 'image/webp')`
    ),
    index("comments_post_published_idx")
      .on(t.postId, t.createdAt.asc(), t.id.asc())
      .where(sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL`),
    index("comments_moderation_idx").on(t.status, t.createdAt.desc()),
    index("comments_author_idx").on(t.authorId, t.createdAt.desc()),
  ]
);

export const postLikes = pgTable(
  "post_likes",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId] }),
    index("post_likes_user_idx").on(t.userId, t.postId),
  ]
);

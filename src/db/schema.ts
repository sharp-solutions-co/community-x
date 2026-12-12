import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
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
  "general",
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

export const familyNodeKindEnum = pgEnum("family_node_kind", [
  "user",
  "placeholder",
]);

export const familyGenderEnum = pgEnum("family_gender", [
  "male",
  "female",
  "other",
  "unknown",
]);

export const familyRelationTypeEnum = pgEnum("family_relation_type", [
  "parent_of",
  "spouse_of",
  "sibling_of",
]);

export const familyRequestStatusEnum = pgEnum("family_request_status", [
  "pending",
  "accepted",
  "declined",
  "cancelled",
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
        sql`${t.status} = 'published' AND ${t.deletedAt} IS NULL AND ${t.type} IN ('general', 'job', 'event', 'news', 'matrimonial')`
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

export const familyNodes = pgTable(
  "family_nodes",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    kind: familyNodeKindEnum("kind").notNull(),
    userId: text("user_id")
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    managedByUserId: text("managed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    displayName: text("display_name").notNull(),
    gender: familyGenderEnum("gender").notNull().default("unknown"),
    birthYear: integer("birth_year"),
    deathYear: integer("death_year"),
    isDeceased: boolean("is_deceased").notNull().default(false),
    notes: text("notes"),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "family_nodes_kind_user_check",
      sql`(${t.kind} = 'user' AND ${t.userId} IS NOT NULL) OR (${t.kind} = 'placeholder' AND ${t.userId} IS NULL)`
    ),
    check(
      "family_nodes_years_check",
      sql`${t.deathYear} IS NULL OR (${t.isDeceased} = true AND (${t.birthYear} IS NULL OR ${t.deathYear} >= ${t.birthYear}))`
    ),
    index("family_nodes_manager_idx").on(t.managedByUserId),
  ]
);

export const familyEdges = pgTable(
  "family_edges",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    fromNodeId: uuid("from_node_id")
      .notNull()
      .references(() => familyNodes.id, { onDelete: "cascade" }),
    toNodeId: uuid("to_node_id")
      .notNull()
      .references(() => familyNodes.id, { onDelete: "cascade" }),
    relationType: familyRelationTypeEnum("relation_type").notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "family_edges_no_self_loop",
      sql`${t.fromNodeId} <> ${t.toNodeId}`
    ),
    check(
      "family_edges_canonical_order",
      sql`${t.relationType} = 'parent_of' OR ${t.fromNodeId} < ${t.toNodeId}`
    ),
    uniqueIndex("family_edges_unique_idx").on(
      t.fromNodeId,
      t.toNodeId,
      t.relationType
    ),
    index("family_edges_from_idx").on(t.fromNodeId, t.relationType),
    index("family_edges_to_idx").on(t.toNodeId, t.relationType),
  ]
);

export const familyConnectionRequests = pgTable(
  "family_connection_requests",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    requesterUserId: text("requester_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fromNodeId: uuid("from_node_id")
      .notNull()
      .references(() => familyNodes.id, { onDelete: "cascade" }),
    toNodeId: uuid("to_node_id")
      .notNull()
      .references(() => familyNodes.id, { onDelete: "cascade" }),
    relationType: familyRelationTypeEnum("relation_type").notNull(),
    status: familyRequestStatusEnum("status").notNull().default("pending"),
    message: text("message"),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    respondedAt: timestamp("responded_at", {
      precision: 3,
      withTimezone: true,
    }),
  },
  (t) => [
    check(
      "family_req_no_self",
      sql`${t.requesterUserId} <> ${t.recipientUserId}`
    ),
    check(
      "family_req_no_self_node",
      sql`${t.fromNodeId} <> ${t.toNodeId}`
    ),
    check(
      "family_req_canonical_order",
      sql`${t.relationType} = 'parent_of' OR ${t.fromNodeId} < ${t.toNodeId}`
    ),
    uniqueIndex("family_req_pending_unique_idx")
      .on(t.fromNodeId, t.toNodeId, t.relationType)
      .where(sql`${t.status} = 'pending'`),
    index("family_req_recipient_idx").on(
      t.recipientUserId,
      t.status,
      t.createdAt.desc()
    ),
    index("family_req_requester_idx").on(
      t.requesterUserId,
      t.status,
      t.createdAt.desc()
    ),
  ]
);

export const reportTargetTypeEnum = pgEnum("report_target_type", [
  "post",
  "comment",
  "user",
  "message",
]);

export const reportReasonEnum = pgEnum("report_reason", [
  "spam",
  "harassment",
  "misinformation",
  "inappropriate",
  "scam",
  "other",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "resolved",
  "dismissed",
]);

export const moderationTargetTypeEnum = pgEnum("moderation_target_type", [
  "post",
  "comment",
  "user",
  "report",
]);

export const moderationActionEnum = pgEnum("moderation_action", [
  "post_approved",
  "post_hidden",
  "post_restored",
  "comment_approved",
  "comment_hidden",
  "comment_restored",
  "report_resolved",
  "report_dismissed",
  "user_banned",
  "user_unbanned",
  "role_changed",
]);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    targetType: reportTargetTypeEnum("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: reportReasonEnum("reason").notNull(),
    details: text("details"),
    status: reportStatusEnum("status").notNull().default("open"),
    resolvedById: text("resolved_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { precision: 3, withTimezone: true }),
  },
  (t) => [
    check(
      "reports_no_self_user_report",
      sql`${t.targetType} <> 'user' OR ${t.targetId} <> ${t.reporterId}`
    ),
    check(
      "reports_resolution_consistency",
      sql`(${t.status} = 'open' AND ${t.resolvedAt} IS NULL) OR (${t.status} <> 'open' AND ${t.resolvedAt} IS NOT NULL)`
    ),
    uniqueIndex("reports_open_unique_idx")
      .on(t.reporterId, t.targetType, t.targetId)
      .where(sql`${t.status} = 'open'`),
    index("reports_status_created_idx").on(
      t.status,
      t.createdAt.desc(),
      t.id.desc()
    ),
    index("reports_target_idx").on(t.targetType, t.targetId, t.status),
    index("reports_reporter_idx").on(t.reporterId, t.createdAt.desc()),
  ]
);

export const moderationLogs = pgTable(
  "moderation_logs",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: moderationActionEnum("action").notNull(),
    targetType: moderationTargetTypeEnum("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("moderation_logs_created_idx").on(t.createdAt.desc(), t.id.desc()),
    index("moderation_logs_target_idx").on(
      t.targetType,
      t.targetId,
      t.createdAt.desc()
    ),
    index("moderation_logs_actor_idx").on(t.actorId, t.createdAt.desc()),
  ]
);

export const dmStatusEnum = pgEnum("dm_status", [
  "pending",
  "accepted",
  "declined",
]);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    userLowId: text("user_low_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userHighId: text("user_high_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: dmStatusEnum("status").notNull().default("pending"),
    requestedById: text("requested_by_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    respondedAt: timestamp("responded_at", { precision: 3, withTimezone: true }),
    lastMessageSeq: integer("last_message_seq").notNull().default(0),
    lastMessageAt: timestamp("last_message_at", {
      precision: 3,
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastMessageSenderId: text("last_message_sender_id").references(
      () => user.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "conversations_canonical_pair",
      sql`${t.userLowId} COLLATE "C" < ${t.userHighId} COLLATE "C"`
    ),
    uniqueIndex("conversations_pair_unique_idx").on(t.userLowId, t.userHighId),
    index("conversations_low_last_idx").on(
      t.userLowId,
      t.status,
      t.lastMessageAt.desc()
    ),
    index("conversations_high_last_idx").on(
      t.userHighId,
      t.status,
      t.lastMessageAt.desc()
    ),
  ]
);

export const conversationParticipants = pgTable(
  "conversation_participants",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lastReadSeq: integer("last_read_seq").notNull().default(0),
    joinedAt: timestamp("joined_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.conversationId, t.userId] }),
    index("conversation_participants_user_idx").on(t.userId, t.conversationId),
  ]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").default(sql`uuidv7()`).primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    senderId: text("sender_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { precision: 3, withTimezone: true }),
  },
  (t) => [
    check(
      "messages_body_nonempty",
      sql`length(trim(${t.body})) > 0 AND length(${t.body}) <= 4000`
    ),
    uniqueIndex("messages_conv_seq_unique_idx").on(t.conversationId, t.seq),
    index("messages_conv_seq_idx").on(t.conversationId, t.seq.desc()),
    index("messages_unread_idx")
      .on(t.conversationId, t.senderId, t.seq)
      .where(sql`${t.deletedAt} IS NULL`),
  ]
);

export const userBlocks = pgTable(
  "user_blocks",
  {
    blockerId: text("blocker_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { precision: 3, withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("user_blocks_no_self", sql`${t.blockerId} <> ${t.blockedId}`),
    index("user_blocks_blocked_idx").on(t.blockedId),
  ]
);

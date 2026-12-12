import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  comments,
  messages,
  moderationLogs,
  posts,
  reports,
  user,
} from "@/db/schema";
import { isActivelyBanned } from "@/lib/permissions";
import { normalizePhoneE164 } from "@/lib/phone";
import { FAMILY_PHONE_DEPTH } from "@/modules/family/queries";

export interface PendingPostItem {
  id: string;
  type: string;
  title: string | null;
  body: string;
  status: "pending" | "hidden";
  createdAt: string;
  authorId: string;
  authorName: string;
  authorImage: string | null;
  authorRole: string;
}

export interface PendingCommentItem {
  id: string;
  postId: string;
  body: string | null;
  imageUrl: string | null;
  status: "pending" | "hidden";
  createdAt: string;
  authorId: string;
  authorName: string;
  authorImage: string | null;
  authorRole: string;
}

export interface OpenReportItem {
  id: string;
  targetType: "post" | "comment" | "user" | "message";
  targetId: string;
  reason: string;
  details: string | null;
  createdAt: string;
  reporterId: string;
  reporterName: string;
  openCountForTarget: number;
  targetSummary: {
    title: string | null;
    body: string | null;
    status: string | null;
    postId: string | null;
    imageUrl: string | null;
    isDeleted: boolean;
    authorId: string | null;
    authorName: string | null;
    authorImage: string | null;
    authorRole: string | null;
    authorBanned: boolean;
  };
}

export interface ModerationUserItem {
  id: string;
  name: string;
  image: string | null;
  role: string;
  banned: boolean;
  activelyBanned: boolean;
  banReason: string | null;
  banExpires: string | null;
  suspensionId: string | null;
  createdAt: string;
}

export interface ModerationAuditItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorName: string | null;
  actorImage: string | null;
  actorRole: string | null;
}

export const MAX_MODERATION_PAGE = 10_000;

function clampModerationPage(page: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), MAX_MODERATION_PAGE);
}

export async function getModerationBadgeCounts(): Promise<{
  pendingCount: number;
  openReportsCount: number;
}> {
  const [pendingPostsRes, pendingCommentsRes, openReportsRes] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(and(eq(posts.status, "pending"), isNull(posts.deletedAt))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)
      .where(and(eq(comments.status, "pending"), isNull(comments.deletedAt))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(reports)
      .where(eq(reports.status, "open")),
  ]);

  const pendingCount =
    (pendingPostsRes[0]?.count ?? 0) + (pendingCommentsRes[0]?.count ?? 0);
  const openReportsCount = openReportsRes[0]?.count ?? 0;

  return { pendingCount, openReportsCount };
}

export async function getModerationQueues({
  hiddenQuery = "",
  hiddenPage = 1,
}: {
  hiddenQuery?: string;
  hiddenPage?: number;
} = {}): Promise<{
  pendingPosts: PendingPostItem[];
  pendingComments: PendingCommentItem[];
  hiddenPosts: PendingPostItem[];
  hiddenComments: PendingCommentItem[];
  hiddenPostsTotal: number;
  hiddenCommentsTotal: number;
}> {
  const safePage = clampModerationPage(hiddenPage);
  const pageSize = 20;
  const offset = (safePage - 1) * pageSize;
  const trimmedHidden = hiddenQuery.replace(/\0/g, "").trim();
  const escapedHidden = trimmedHidden.replace(/[%_\\]/g, "\\$&");

  const hiddenPostWhere =
    trimmedHidden.length > 0
      ? and(
          eq(posts.status, "hidden"),
          isNull(posts.deletedAt),
          or(
            ilike(posts.title, `%${escapedHidden}%`),
            ilike(posts.body, `%${escapedHidden}%`),
            ilike(user.name, `%${escapedHidden}%`)
          )
        )
      : and(eq(posts.status, "hidden"), isNull(posts.deletedAt));

  const hiddenCommentWhere =
    trimmedHidden.length > 0
      ? and(
          eq(comments.status, "hidden"),
          isNull(comments.deletedAt),
          or(
            ilike(comments.body, `%${escapedHidden}%`),
            ilike(user.name, `%${escapedHidden}%`)
          )
        )
      : and(eq(comments.status, "hidden"), isNull(comments.deletedAt));

  const [
    pendingPostRows,
    pendingCommentRows,
    hiddenPostRows,
    hiddenCommentRows,
    hiddenPostCountRes,
    hiddenCommentCountRes,
  ] = await Promise.all([
    db
      .select({
        id: posts.id,
        type: posts.type,
        title: posts.title,
        body: posts.body,
        status: posts.status,
        createdAt: posts.createdAt,
        authorId: posts.authorId,
        authorName: user.name,
        authorImage: user.image,
        authorRole: user.role,
      })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .where(and(eq(posts.status, "pending"), isNull(posts.deletedAt)))
      .orderBy(asc(posts.createdAt))
      .limit(50),
    db
      .select({
        id: comments.id,
        postId: comments.postId,
        body: comments.body,
        imageStorageKey: comments.imageStorageKey,
        status: comments.status,
        createdAt: comments.createdAt,
        authorId: comments.authorId,
        authorName: user.name,
        authorImage: user.image,
        authorRole: user.role,
      })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(and(eq(comments.status, "pending"), isNull(comments.deletedAt)))
      .orderBy(asc(comments.createdAt))
      .limit(50),
    db
      .select({
        id: posts.id,
        type: posts.type,
        title: posts.title,
        body: posts.body,
        status: posts.status,
        createdAt: posts.createdAt,
        authorId: posts.authorId,
        authorName: user.name,
        authorImage: user.image,
        authorRole: user.role,
      })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .where(hiddenPostWhere)
      .orderBy(desc(posts.updatedAt), desc(posts.id))
      .limit(pageSize)
      .offset(offset),
    db
      .select({
        id: comments.id,
        postId: comments.postId,
        body: comments.body,
        imageStorageKey: comments.imageStorageKey,
        status: comments.status,
        createdAt: comments.createdAt,
        authorId: comments.authorId,
        authorName: user.name,
        authorImage: user.image,
        authorRole: user.role,
      })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(hiddenCommentWhere)
      .orderBy(desc(comments.updatedAt), desc(comments.id))
      .limit(pageSize)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .where(hiddenPostWhere),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(hiddenCommentWhere),
  ]);

  return {
    pendingPosts: pendingPostRows.map((r) => ({
      ...r,
      status: r.status as "pending" | "hidden",
      createdAt: r.createdAt.toISOString(),
    })),
    pendingComments: pendingCommentRows.map((r) => ({
      id: r.id,
      postId: r.postId,
      body: r.body,
      imageUrl: r.imageStorageKey ? `/api/media/comments/${r.id}` : null,
      status: r.status as "pending" | "hidden",
      createdAt: r.createdAt.toISOString(),
      authorId: r.authorId,
      authorName: r.authorName,
      authorImage: r.authorImage,
      authorRole: r.authorRole,
    })),
    hiddenPosts: hiddenPostRows.map((r) => ({
      ...r,
      status: r.status as "pending" | "hidden",
      createdAt: r.createdAt.toISOString(),
    })),
    hiddenComments: hiddenCommentRows.map((r) => ({
      id: r.id,
      postId: r.postId,
      body: r.body,
      imageUrl: r.imageStorageKey ? `/api/media/comments/${r.id}` : null,
      status: r.status as "pending" | "hidden",
      createdAt: r.createdAt.toISOString(),
      authorId: r.authorId,
      authorName: r.authorName,
      authorImage: r.authorImage,
      authorRole: r.authorRole,
    })),
    hiddenPostsTotal: hiddenPostCountRes[0]?.count ?? 0,
    hiddenCommentsTotal: hiddenCommentCountRes[0]?.count ?? 0,
  };
}

export async function getOpenReportsQueue({
  page = 1,
  pageSize = 20,
}: {
  page?: number;
  pageSize?: number;
} = {}): Promise<{ items: OpenReportItem[]; total: number }> {
  const safePage = clampModerationPage(page);
  const safePageSize = Math.min(Math.max(Math.trunc(pageSize), 1), 50);
  const offset = (safePage - 1) * safePageSize;

  const [rows, totalRes] = await Promise.all([
    db
      .select({
        id: reports.id,
        targetType: reports.targetType,
        targetId: reports.targetId,
        reason: reports.reason,
        details: reports.details,
        createdAt: reports.createdAt,
        reporterId: reports.reporterId,
        reporterName: user.name,
      })
      .from(reports)
      .innerJoin(user, eq(reports.reporterId, user.id))
      .where(eq(reports.status, "open"))
      .orderBy(desc(reports.createdAt), desc(reports.id))
      .limit(safePageSize)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(reports)
      .where(eq(reports.status, "open")),
  ]);

  const total = totalRes[0]?.count ?? 0;
  if (rows.length === 0) return { items: [], total };

  const postIds = rows
    .filter((r) => r.targetType === "post")
    .map((r) => r.targetId);
  const commentIds = rows
    .filter((r) => r.targetType === "comment")
    .map((r) => r.targetId);
  const userIds = rows
    .filter((r) => r.targetType === "user")
    .map((r) => r.targetId);
  const messageIds = rows
    .filter((r) => r.targetType === "message")
    .map((r) => r.targetId);

  const [postTargets, commentTargets, userTargets, openCountRows, messageTargets] =
    await Promise.all([
    postIds.length > 0
      ? db
          .select({
            id: posts.id,
            title: posts.title,
            body: posts.body,
            status: posts.status,
            deletedAt: posts.deletedAt,
            authorId: posts.authorId,
            authorName: user.name,
            authorImage: user.image,
            authorRole: user.role,
            authorBanned: user.banned,
            authorBanExpires: user.banExpires,
          })
          .from(posts)
          .innerJoin(user, eq(posts.authorId, user.id))
          .where(inArray(posts.id, postIds))
      : Promise.resolve([]),
    commentIds.length > 0
      ? db
          .select({
            id: comments.id,
            postId: comments.postId,
            body: comments.body,
            imageStorageKey: comments.imageStorageKey,
            status: comments.status,
            deletedAt: comments.deletedAt,
            authorId: comments.authorId,
            authorName: user.name,
            authorImage: user.image,
            authorRole: user.role,
            authorBanned: user.banned,
            authorBanExpires: user.banExpires,
          })
          .from(comments)
          .innerJoin(user, eq(comments.authorId, user.id))
          .where(inArray(comments.id, commentIds))
      : Promise.resolve([]),
    userIds.length > 0
      ? db
          .select({
            id: user.id,
            name: user.name,
            image: user.image,
            role: user.role,
            banned: user.banned,
            banExpires: user.banExpires,
          })
          .from(user)
          .where(inArray(user.id, userIds))
      : Promise.resolve([]),
    db
      .select({
        targetType: reports.targetType,
        targetId: reports.targetId,
        count: sql<number>`count(*)::int`,
      })
      .from(reports)
      .where(
        and(
          eq(reports.status, "open"),
          inArray(
            reports.targetId,
            Array.from(new Set([...postIds, ...commentIds, ...userIds, ...messageIds]))
          )
        )
      )
      .groupBy(reports.targetType, reports.targetId),
    messageIds.length > 0
      ? db
          .select({
            id: messages.id,
            body: messages.body,
            deletedAt: messages.deletedAt,
            senderId: messages.senderId,
            senderName: user.name,
            senderImage: user.image,
            senderRole: user.role,
            senderBanned: user.banned,
            senderBanExpires: user.banExpires,
          })
          .from(messages)
          .innerJoin(user, eq(messages.senderId, user.id))
          .where(inArray(messages.id, messageIds))
      : Promise.resolve([]),
  ]);

  const postMap = new Map(postTargets.map((p) => [p.id, p]));
  const commentMap = new Map(commentTargets.map((c) => [c.id, c]));
  const userMap = new Map(userTargets.map((u) => [u.id, u]));
  const messageMap = new Map(messageTargets.map((m) => [m.id, m]));

  const countMap = new Map<string, number>();
  for (const row of openCountRows) {
    countMap.set(`${row.targetType}:${row.targetId}`, row.count);
  }

  const items = rows.map((r) => {
    const openCountForTarget = countMap.get(`${r.targetType}:${r.targetId}`) ?? 1;

    if (r.targetType === "post") {
      const target = postMap.get(r.targetId);
      return {
        ...r,
        createdAt: r.createdAt.toISOString(),
        openCountForTarget,
        targetSummary: {
          title: target?.title ?? null,
          body: target?.body ?? null,
          status: target?.status ?? null,
          postId: target?.id ?? null,
          imageUrl: null,
          isDeleted: !target || Boolean(target.deletedAt),
          authorId: target?.authorId ?? null,
          authorName: target?.authorName ?? null,
          authorImage: target?.authorImage ?? null,
          authorRole: target?.authorRole ?? null,
          authorBanned: target
            ? isActivelyBanned({
                banned: target.authorBanned,
                banExpires: target.authorBanExpires,
              })
            : false,
        },
      };
    }

    if (r.targetType === "comment") {
      const target = commentMap.get(r.targetId);
      return {
        ...r,
        createdAt: r.createdAt.toISOString(),
        openCountForTarget,
        targetSummary: {
          title: null,
          body: target?.body ?? null,
          status: target?.status ?? null,
          postId: target?.postId ?? null,
          imageUrl: target?.imageStorageKey
            ? `/api/media/comments/${target.id}`
            : null,
          isDeleted: !target || Boolean(target.deletedAt),
          authorId: target?.authorId ?? null,
          authorName: target?.authorName ?? null,
          authorImage: target?.authorImage ?? null,
          authorRole: target?.authorRole ?? null,
          authorBanned: target
            ? isActivelyBanned({
                banned: target.authorBanned,
                banExpires: target.authorBanExpires,
              })
            : false,
        },
      };
    }

    if (r.targetType === "message") {
      const target = messageMap.get(r.targetId);
      return {
        ...r,
        createdAt: r.createdAt.toISOString(),
        openCountForTarget,
        targetSummary: {
          title: null,
          body: target?.body ?? null,
          status: null,
          postId: null,
          imageUrl: null,
          isDeleted: !target || Boolean(target.deletedAt),
          authorId: target?.senderId ?? null,
          authorName: target?.senderName ?? null,
          authorImage: target?.senderImage ?? null,
          authorRole: target?.senderRole ?? null,
          authorBanned: target
            ? isActivelyBanned({
                banned: target.senderBanned,
                banExpires: target.senderBanExpires,
              })
            : false,
        },
      };
    }

    const target = userMap.get(r.targetId);
    return {
      ...r,
      createdAt: r.createdAt.toISOString(),
      openCountForTarget,
      targetSummary: {
        title: null,
        body: null,
        status: null,
        postId: null,
        imageUrl: null,
        isDeleted: false,
        authorId: target?.id ?? r.targetId,
        authorName: target?.name ?? "Unknown user",
        authorImage: target?.image ?? null,
        authorRole: target?.role ?? null,
        authorBanned: target
          ? isActivelyBanned({
              banned: target.banned,
              banExpires: target.banExpires,
            })
          : false,
      },
    };
  });

  return { items, total };
}

export async function getModerationUsers(
  search?: string,
  viewer?: { id: string; role?: string | null }
): Promise<ModerationUserItem[]> {
  const trimmed = (search ?? "").replace(/\0/g, "").trim();
  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");
  const rawEscaped = trimmed.replace(/[!%_]/g, "!$&");
  const normalizedPhone = trimmed ? normalizePhoneE164(trimmed) : null;

  if (trimmed.length > 0 && viewer?.role !== "ADMIN") {
    const viewerId = viewer?.id ?? "";
    const phoneMatchClause = normalizedPhone
      ? sql`OR (
          u.phone_number = ${normalizedPhone}
          AND (
            u.phone_visibility = 'public'
            OR u.id = ${viewerId}
            OR (
              NOT (
                u.banned = true
                AND (
                  u.ban_expires IS NULL
                  OR (u.ban_expires AT TIME ZONE 'UTC') >= NOW()
                )
              )
              AND EXISTS (
                SELECT 1 FROM connected_users cu WHERE cu.user_id = u.id
              )
            )
          )
        )`
      : sql``;

    const result = await db.execute<{
      id: string;
      name: string;
      image: string | null;
      role: string;
      banned: boolean | null;
      ban_reason: string | null;
      ban_expires: Date | string | null;
      suspension_id: string | null;
      created_at: Date | string;
    }>(sql`
      WITH RECURSIVE
      bidir_edges AS (
        SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
        UNION ALL
        SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
      ),
      tree AS (
        SELECT fn.id AS node_id, 0 AS depth
        FROM family_nodes fn
        WHERE fn.user_id = ${viewerId}
        UNION
        SELECT e.dst_id AS node_id, t.depth + 1 AS depth
        FROM tree t
        JOIN bidir_edges e ON e.src_id = t.node_id
        WHERE t.depth < ${FAMILY_PHONE_DEPTH}
      ),
      connected_users AS (
        SELECT DISTINCT fn.user_id
        FROM tree t
        JOIN family_nodes fn ON fn.id = t.node_id
        WHERE fn.user_id IS NOT NULL
      )
      SELECT
        u.id,
        u.name,
        u.image,
        u.role,
        u.banned,
        u.ban_reason,
        u.ban_expires AT TIME ZONE 'UTC' AS ban_expires,
        CASE
          WHEN u.banned THEN (
            SELECT ml.id::text
            FROM moderation_logs ml
            WHERE ml.target_type = 'user'
              AND ml.target_id = u.id
              AND ml.action = 'user_banned'
            ORDER BY ml.created_at DESC, ml.id DESC
            LIMIT 1
          )
          ELSE NULL
        END AS suspension_id,
        u.created_at AT TIME ZONE 'UTC' AS created_at
      FROM "user" u
      WHERE (
        u.name ILIKE ${`%${rawEscaped}%`} ESCAPE '!'
        ${phoneMatchClause}
      )
      ORDER BY u.banned DESC, u.created_at DESC
      LIMIT 50
    `);

    return result.rows.map((u) => ({
      id: u.id,
      name: u.name,
      image: u.image,
      role: u.role,
      banned: Boolean(u.banned),
      activelyBanned: isActivelyBanned({
        banned: u.banned,
        banExpires: u.ban_expires,
      }),
      banReason: u.ban_reason,
      banExpires: u.ban_expires
        ? (u.ban_expires instanceof Date
            ? u.ban_expires
            : new Date(u.ban_expires)
          ).toISOString()
        : null,
      suspensionId: u.suspension_id,
      createdAt: (u.created_at instanceof Date
        ? u.created_at
        : new Date(u.created_at)
      ).toISOString(),
    }));
  }

  const whereClause =
    trimmed.length > 0
      ? normalizedPhone
        ? or(
            ilike(user.name, `%${escaped}%`),
            eq(user.phoneNumber, normalizedPhone)
          )
        : ilike(user.name, `%${escaped}%`)
      : undefined;

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      suspensionId: sql<string | null>`CASE
        WHEN ${user.banned} THEN (
          SELECT ml.id::text
          FROM moderation_logs ml
          WHERE ml.target_type = 'user'
            AND ml.target_id = "user".id
            AND ml.action = 'user_banned'
          ORDER BY ml.created_at DESC, ml.id DESC
          LIMIT 1
        )
        ELSE NULL
      END`,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(whereClause)
    .orderBy(desc(user.banned), desc(user.createdAt))
    .limit(50);

  return rows.map((u) => ({
    id: u.id,
    name: u.name,
    image: u.image,
    role: u.role,
    banned: Boolean(u.banned),
    activelyBanned: isActivelyBanned({
      banned: u.banned,
      banExpires: u.banExpires,
    }),
    banReason: u.banReason,
    banExpires: u.banExpires ? u.banExpires.toISOString() : null,
    suspensionId: u.suspensionId,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function getModerationAuditLogs({
  page = 1,
  pageSize = 30,
}: {
  page?: number;
  pageSize?: number;
} = {}): Promise<{ items: ModerationAuditItem[]; total: number }> {
  const safePage = clampModerationPage(page);
  const safePageSize = Math.min(Math.max(Math.trunc(pageSize), 1), 50);
  const offset = (safePage - 1) * safePageSize;

  const [rows, totalRes] = await Promise.all([
    db
      .select({
        id: moderationLogs.id,
        action: moderationLogs.action,
        targetType: moderationLogs.targetType,
        targetId: moderationLogs.targetId,
        reason: moderationLogs.reason,
        metadata: moderationLogs.metadata,
        createdAt: moderationLogs.createdAt,
        actorName: user.name,
        actorImage: user.image,
        actorRole: user.role,
      })
      .from(moderationLogs)
      .leftJoin(user, eq(moderationLogs.actorId, user.id))
      .orderBy(desc(moderationLogs.createdAt), desc(moderationLogs.id))
      .limit(safePageSize)
      .offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(moderationLogs),
  ]);

  return {
    items: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    total: totalRes[0]?.count ?? 0,
  };
}

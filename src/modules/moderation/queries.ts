import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  comments,
  moderationLogs,
  posts,
  reports,
  user,
} from "@/db/schema";
import { isActivelyBanned } from "@/lib/permissions";

export interface PendingPostItem {
  id: string;
  type: string;
  title: string | null;
  body: string;
  status: "pending" | "hidden";
  createdAt: string;
  authorId: string;
  authorName: string;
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
  authorRole: string;
}

export interface OpenReportItem {
  id: string;
  targetType: "post" | "comment" | "user";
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
    authorId: string | null;
    authorName: string | null;
    authorRole: string | null;
    authorBanned: boolean;
  };
}

export interface ModerationUserItem {
  id: string;
  name: string;
  role: string;
  banned: boolean;
  activelyBanned: boolean;
  banReason: string | null;
  banExpires: string | null;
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
  actorRole: string | null;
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
  const safePage = Math.max(1, Math.trunc(hiddenPage));
  const pageSize = 20;
  const offset = (safePage - 1) * pageSize;
  const trimmedHidden = hiddenQuery.trim();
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
        authorRole: user.role,
      })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .where(hiddenPostWhere)
      .orderBy(desc(posts.updatedAt))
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
        authorRole: user.role,
      })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(hiddenCommentWhere)
      .orderBy(desc(comments.updatedAt))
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
  const safePage = Math.max(1, Math.trunc(page));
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

  const [postTargets, commentTargets, userTargets, openCountRows] =
    await Promise.all([
    postIds.length > 0
      ? db
          .select({
            id: posts.id,
            title: posts.title,
            body: posts.body,
            status: posts.status,
            authorId: posts.authorId,
            authorName: user.name,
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
            status: comments.status,
            authorId: comments.authorId,
            authorName: user.name,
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
            Array.from(new Set([...postIds, ...commentIds, ...userIds]))
          )
        )
      )
      .groupBy(reports.targetType, reports.targetId),
  ]);

  const postMap = new Map(postTargets.map((p) => [p.id, p]));
  const commentMap = new Map(commentTargets.map((c) => [c.id, c]));
  const userMap = new Map(userTargets.map((u) => [u.id, u]));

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
          authorId: target?.authorId ?? null,
          authorName: target?.authorName ?? null,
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
          authorId: target?.authorId ?? null,
          authorName: target?.authorName ?? null,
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
        authorId: target?.id ?? r.targetId,
        authorName: target?.name ?? "Unknown user",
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
  search?: string
): Promise<ModerationUserItem[]> {
  const trimmed = search?.trim() ?? "";
  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");
  const whereClause =
    trimmed.length > 0
      ? or(
          ilike(user.name, `%${escaped}%`),
          ilike(user.phoneNumber, `%${escaped}%`)
        )
      : undefined;

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(whereClause)
    .orderBy(desc(user.banned), desc(user.createdAt))
    .limit(50);

  return rows.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    banned: Boolean(u.banned),
    activelyBanned: isActivelyBanned({
      banned: u.banned,
      banExpires: u.banExpires,
    }),
    banReason: u.banReason,
    banExpires: u.banExpires ? u.banExpires.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function getModerationAuditLogs(): Promise<ModerationAuditItem[]> {
  const rows = await db
    .select({
      id: moderationLogs.id,
      action: moderationLogs.action,
      targetType: moderationLogs.targetType,
      targetId: moderationLogs.targetId,
      reason: moderationLogs.reason,
      metadata: moderationLogs.metadata,
      createdAt: moderationLogs.createdAt,
      actorName: user.name,
      actorRole: user.role,
    })
    .from(moderationLogs)
    .leftJoin(user, eq(moderationLogs.actorId, user.id))
    .orderBy(desc(moderationLogs.createdAt), desc(moderationLogs.id))
    .limit(60);

  return rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));
}

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  comments,
  eventNewsPosts,
  jobPosts,
  lifeEvents,
  matrimonialPosts,
  postAttachments,
  postLikes,
  posts,
  user,
} from "@/db/schema";
import { isModeratorOrAdmin } from "@/lib/permissions";
import { canViewPhone } from "@/modules/auth/privacy";
import { getTrustedContactUserIds } from "@/modules/contacts/queries";
import type { FeedFilter, PostType } from "./schemas";

const cursorPayloadSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().uuid(),
});

export type PostAttachmentDTO = {
  id: string;
  kind: "image" | "pdf";
  originalName: string;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  url: string;
};

export type FeedPostDTO = {
  id: string;
  type: PostType;
  status: "published" | "pending" | "hidden";
  title: string;
  body: string;
  externalUrl: string | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    image: string | null;
    role: string;
    phoneNumber: string | null;
    isActive: boolean;
  };
  attachments: PostAttachmentDTO[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  job: {
    intent: "hiring" | "seeking";
    companyOrPerson: string | null;
    location: string | null;
    workMode: "onsite" | "remote" | "hybrid";
    employmentType:
      | "full_time"
      | "part_time"
      | "contract"
      | "freelance"
      | "internship";
    compensation: string | null;
    contactNote: string | null;
    isClosed: boolean;
  } | null;
  eventNews: {
    startsAt: string | null;
    endsAt: string | null;
    venue: string | null;
    externalUrl: string | null;
    isPinned: boolean;
  } | null;
  matrimonial: {
    lookingFor: "bride" | "groom";
    postedFor: "self" | "son" | "daughter" | "sibling" | "relative";
    age: number;
    maritalStatus: "never_married" | "divorced" | "widowed";
    city: string | null;
    education: string | null;
    occupation: string | null;
    preferences: string | null;
    isClosed: boolean;
  } | null;
  lifeEvent: {
    honoreeName: string;
    familyName: string | null;
    eventDate: string;
    location: string | null;
    memorialDetails: string | null;
  } | null;
};

export type FeedPageResult = {
  items: FeedPostDTO[];
  nextCursor: string | null;
};

export type CommentDTO = {
  id: string;
  postId: string;
  body: string;
  externalUrl: string | null;
  imageUrl: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    image: string | null;
    role: string;
  };
};

export type CommentsPageResult = {
  items: CommentDTO[];
  nextCursor: string | null;
};

export type LifeEventSidebarItem = {
  id: string;
  type: "newborn" | "obituary";
  title: string;
  honoreeName: string;
  familyName: string | null;
  eventDate: string;
  location: string | null;
  thumbnailUrl: string | null;
};

export type NewMemberItem = {
  id: string;
  name: string;
  image: string | null;
  createdAt: string;
};

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
    "utf8"
  ).toString("base64url");
}

export function decodeCursor(
  raw: string | null | undefined
): { createdAt: Date; id: string } | null {
  if (!raw) return null;
  try {
    const json = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    const parsed = cursorPayloadSchema.safeParse(json);
    if (!parsed.success) return null;
    return {
      createdAt: new Date(parsed.data.createdAt),
      id: parsed.data.id,
    };
  } catch {
    return null;
  }
}

const activeAuthorCondition = or(
  eq(user.banned, false),
  and(
    eq(user.banned, true),
    sql`${user.banExpires} IS NOT NULL AND ${user.banExpires} < NOW()`
  )
);

type RawJoinedPostRow = {
  post: {
    id: string;
    type: PostType;
    status: "published" | "pending" | "hidden";
    title: string;
    body: string;
    externalUrl: string | null;
    createdAt: Date;
  };
  author: {
    id: string;
    name: string;
    image: string | null;
    role: string;
    phoneNumber: string;
    phoneVisibility: "public" | "private";
    banned?: boolean;
    banExpires?: Date | null;
  };
  job: FeedPostDTO["job"];
  eventNews: {
    startsAt: Date | null;
    endsAt: Date | null;
    venue: string | null;
    externalUrl: string | null;
    isPinned: boolean;
  } | null;
  matrimonial: FeedPostDTO["matrimonial"];
  lifeEvent: FeedPostDTO["lifeEvent"];
};

async function enrichFeedPosts(
  rows: RawJoinedPostRow[],
  viewerId?: string | null
): Promise<FeedPostDTO[]> {
  if (rows.length === 0) return [];

  const postIds = rows.map((r) => r.post.id);
  const privateAuthorIds = Array.from(
    new Set(
      rows
        .filter(
          (r) =>
            r.author.phoneVisibility === "private" && r.author.id !== viewerId
        )
        .map((r) => r.author.id)
    )
  );

  const [
    attachmentRows,
    likeCountRows,
    commentCountRows,
    viewerLikeRows,
    trustedContactIds,
  ] = await Promise.all([
    db
      .select({
        id: postAttachments.id,
        postId: postAttachments.postId,
        kind: postAttachments.kind,
        originalName: postAttachments.originalName,
        mimeType: postAttachments.mimeType,
        byteSize: postAttachments.byteSize,
        width: postAttachments.width,
        height: postAttachments.height,
      })
      .from(postAttachments)
      .where(inArray(postAttachments.postId, postIds))
      .orderBy(asc(postAttachments.sortOrder), asc(postAttachments.id)),
    db
      .select({
        postId: postLikes.postId,
        count: count(),
      })
      .from(postLikes)
      .where(inArray(postLikes.postId, postIds))
      .groupBy(postLikes.postId),
    db
      .select({
        postId: comments.postId,
        count: count(),
      })
      .from(comments)
      .innerJoin(user, eq(comments.authorId, user.id))
      .where(
        and(
          inArray(comments.postId, postIds),
          eq(comments.status, "published"),
          isNull(comments.deletedAt),
          activeAuthorCondition
        )
      )
      .groupBy(comments.postId),
    viewerId
      ? db
          .select({ postId: postLikes.postId })
          .from(postLikes)
          .where(
            and(
              inArray(postLikes.postId, postIds),
              eq(postLikes.userId, viewerId)
            )
          )
      : Promise.resolve([]),
    viewerId && privateAuthorIds.length > 0
      ? getTrustedContactUserIds(viewerId, privateAuthorIds)
      : Promise.resolve(new Set<string>()),
  ]);

  const attachmentsByPost = new Map<string, PostAttachmentDTO[]>();
  for (const att of attachmentRows) {
    const list = attachmentsByPost.get(att.postId) ?? [];
    list.push({
      id: att.id,
      kind: att.kind,
      originalName: att.originalName,
      mimeType: att.mimeType,
      byteSize: att.byteSize,
      width: att.width,
      height: att.height,
      url: `/api/media/attachments/${att.id}`,
    });
    attachmentsByPost.set(att.postId, list);
  }

  const likesByPost = new Map<string, number>();
  for (const row of likeCountRows) {
    likesByPost.set(row.postId, Number(row.count));
  }

  const commentsByPost = new Map<string, number>();
  for (const row of commentCountRows) {
    commentsByPost.set(row.postId, Number(row.count));
  }

  const viewerLikedSet = new Set(viewerLikeRows.map((r) => r.postId));
  const now = new Date();

  return rows.map((row) => ({
    id: row.post.id,
    type: row.post.type,
    status: row.post.status,
    title: row.post.title,
    body: row.post.body,
    externalUrl: row.post.externalUrl ?? row.eventNews?.externalUrl ?? null,
    createdAt: row.post.createdAt.toISOString(),
    author: {
      id: row.author.id,
      name: row.author.name,
      image:
        !(
          Boolean(row.author.banned) &&
          (!row.author.banExpires || row.author.banExpires > now)
        )
          ? row.author.image
          : null,
      role: row.author.role,
      phoneNumber: canViewPhone(
        viewerId,
        {
          id: row.author.id,
          phoneVisibility: row.author.phoneVisibility,
        },
        { isTrustedContact: trustedContactIds.has(row.author.id) }
      )
        ? row.author.phoneNumber
        : null,
      isActive: !(
        Boolean(row.author.banned) &&
        (!row.author.banExpires || row.author.banExpires > now)
      ),
    },
    attachments: attachmentsByPost.get(row.post.id) ?? [],
    likeCount: likesByPost.get(row.post.id) ?? 0,
    commentCount: commentsByPost.get(row.post.id) ?? 0,
    likedByMe: viewerLikedSet.has(row.post.id),
    job: row.post.type === "job" && row.job ? row.job : null,
    eventNews:
      (row.post.type === "event" || row.post.type === "news") && row.eventNews
        ? {
            startsAt: row.eventNews.startsAt
              ? row.eventNews.startsAt.toISOString()
              : null,
            endsAt: row.eventNews.endsAt
              ? row.eventNews.endsAt.toISOString()
              : null,
            venue: row.eventNews.venue,
            externalUrl: row.eventNews.externalUrl,
            isPinned: row.eventNews.isPinned,
          }
        : null,
    matrimonial:
      row.post.type === "matrimonial" && row.matrimonial
        ? row.matrimonial
        : null,
    lifeEvent:
      (row.post.type === "newborn" || row.post.type === "obituary") &&
      row.lifeEvent
        ? row.lifeEvent
        : null,
  }));
}

export async function getFeedPage({
  filter = "all",
  q,
  cursor,
  limit = 15,
  viewerId,
  authorId,
}: {
  filter?: FeedFilter;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
  viewerId?: string | null;
  authorId?: string | null;
}): Promise<FeedPageResult> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 30);
  const decodedCursor = decodeCursor(cursor);
  const trimmedQ = (q ?? "").replace(/\0/g, "").trim().slice(0, 80);
  const trimmedAuthorId = authorId?.trim() || null;

  const conditions = [
    eq(posts.status, "published"),
    isNull(posts.deletedAt),
    activeAuthorCondition,
  ];

  if (trimmedAuthorId) {
    conditions.push(eq(posts.authorId, trimmedAuthorId));
  }

  if (filter !== "all") {
    conditions.push(eq(posts.type, filter));
  }

  if (trimmedQ.length >= 2) {
    const escaped = trimmedQ.replace(/[%_\\]/g, "\\$&");
    const pattern = `%${escaped}%`;
    const searchCond = or(
      ilike(posts.title, pattern),
      ilike(posts.body, pattern),
      ilike(user.name, pattern),
      ilike(jobPosts.companyOrPerson, pattern),
      ilike(jobPosts.location, pattern),
      ilike(eventNewsPosts.venue, pattern),
      ilike(matrimonialPosts.city, pattern),
      ilike(matrimonialPosts.education, pattern),
      ilike(matrimonialPosts.occupation, pattern),
      ilike(lifeEvents.honoreeName, pattern),
      ilike(lifeEvents.familyName, pattern),
      ilike(lifeEvents.location, pattern)
    );
    if (searchCond) {
      conditions.push(searchCond);
    }
  }

  if (decodedCursor) {
    conditions.push(
      sql`(${posts.createdAt}, ${posts.id}) < (${decodedCursor.createdAt.toISOString()}::timestamptz, ${decodedCursor.id}::uuid)`
    );
  }

  const rows = await db
    .select({
      post: {
        id: posts.id,
        type: posts.type,
        status: posts.status,
        title: posts.title,
        body: posts.body,
        externalUrl: posts.externalUrl,
        createdAt: posts.createdAt,
      },
      author: {
        id: user.id,
        name: user.name,
        image: user.image,
        role: user.role,
        phoneNumber: user.phoneNumber,
        phoneVisibility: user.phoneVisibility,
        banned: user.banned,
        banExpires: user.banExpires,
      },
      job: {
        intent: jobPosts.intent,
        companyOrPerson: jobPosts.companyOrPerson,
        location: jobPosts.location,
        workMode: jobPosts.workMode,
        employmentType: jobPosts.employmentType,
        compensation: jobPosts.compensation,
        contactNote: jobPosts.contactNote,
        isClosed: jobPosts.isClosed,
      },
      eventNews: {
        startsAt: eventNewsPosts.startsAt,
        endsAt: eventNewsPosts.endsAt,
        venue: eventNewsPosts.venue,
        externalUrl: eventNewsPosts.externalUrl,
        isPinned: eventNewsPosts.isPinned,
      },
      matrimonial: {
        lookingFor: matrimonialPosts.lookingFor,
        postedFor: matrimonialPosts.postedFor,
        age: matrimonialPosts.age,
        maritalStatus: matrimonialPosts.maritalStatus,
        city: matrimonialPosts.city,
        education: matrimonialPosts.education,
        occupation: matrimonialPosts.occupation,
        preferences: matrimonialPosts.preferences,
        isClosed: matrimonialPosts.isClosed,
      },
      lifeEvent: {
        honoreeName: lifeEvents.honoreeName,
        familyName: lifeEvents.familyName,
        eventDate: lifeEvents.eventDate,
        location: lifeEvents.location,
        memorialDetails: lifeEvents.memorialDetails,
      },
    })
    .from(posts)
    .innerJoin(user, eq(posts.authorId, user.id))
    .leftJoin(jobPosts, eq(posts.id, jobPosts.postId))
    .leftJoin(eventNewsPosts, eq(posts.id, eventNewsPosts.postId))
    .leftJoin(matrimonialPosts, eq(posts.id, matrimonialPosts.postId))
    .leftJoin(lifeEvents, eq(posts.id, lifeEvents.postId))
    .where(and(...conditions))
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(safeLimit + 1);

  const hasMore = rows.length > safeLimit;
  const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;
  const lastRow = pageRows.at(-1);
  const items = await enrichFeedPosts(pageRows, viewerId);

  return {
    items,
    nextCursor:
      hasMore && lastRow
        ? encodeCursor(lastRow.post.createdAt, lastRow.post.id)
        : null,
  };
}

export async function getLifeEventsSidebar(): Promise<{
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}> {
  const fetchByType = async (type: "newborn" | "obituary") => {
    const rows = await db
      .select({
        id: posts.id,
        type: posts.type,
        title: posts.title,
        honoreeName: lifeEvents.honoreeName,
        familyName: lifeEvents.familyName,
        eventDate: lifeEvents.eventDate,
        location: lifeEvents.location,
      })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .innerJoin(lifeEvents, eq(posts.id, lifeEvents.postId))
      .where(
        and(
          eq(posts.type, type),
          eq(posts.status, "published"),
          isNull(posts.deletedAt),
          activeAuthorCondition
        )
      )
      .orderBy(desc(posts.createdAt), desc(posts.id))
      .limit(5);

    return rows.map((row) => ({
      ...row,
      type,
    }));
  };

  const [newbornsRaw, obituariesRaw] = await Promise.all([
    fetchByType("newborn"),
    fetchByType("obituary"),
  ]);

  const allIds = [...newbornsRaw, ...obituariesRaw].map((item) => item.id);
  const thumbByPost = new Map<string, string>();

  if (allIds.length > 0) {
    const thumbRows = await db
      .select({
        id: postAttachments.id,
        postId: postAttachments.postId,
      })
      .from(postAttachments)
      .where(
        and(
          inArray(postAttachments.postId, allIds),
          eq(postAttachments.kind, "image")
        )
      )
      .orderBy(asc(postAttachments.sortOrder), asc(postAttachments.createdAt));

    for (const row of thumbRows) {
      if (!thumbByPost.has(row.postId)) {
        thumbByPost.set(row.postId, `/api/media/attachments/${row.id}`);
      }
    }
  }

  return {
    newborns: newbornsRaw.map((item) => ({
      ...item,
      thumbnailUrl: thumbByPost.get(item.id) ?? null,
    })),
    obituaries: obituariesRaw.map((item) => ({
      ...item,
      thumbnailUrl: thumbByPost.get(item.id) ?? null,
    })),
  };
}

export async function getPostById(
  id: string,
  viewerId?: string | null,
  options?: { viewerRole?: string | null }
): Promise<FeedPostDTO | null> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id
    );
  if (!isUuid) return null;

  const isMod = isModeratorOrAdmin(options?.viewerRole);
  const statusCondition = isMod
    ? sql`true`
    : viewerId
      ? or(eq(posts.status, "published"), eq(posts.authorId, viewerId))
      : eq(posts.status, "published");

  const rows = await db
    .select({
      post: {
        id: posts.id,
        type: posts.type,
        status: posts.status,
        title: posts.title,
        body: posts.body,
        externalUrl: posts.externalUrl,
        createdAt: posts.createdAt,
      },
      author: {
        id: user.id,
        name: user.name,
        image: user.image,
        role: user.role,
        phoneNumber: user.phoneNumber,
        phoneVisibility: user.phoneVisibility,
        banned: user.banned,
        banExpires: user.banExpires,
      },
      job: {
        intent: jobPosts.intent,
        companyOrPerson: jobPosts.companyOrPerson,
        location: jobPosts.location,
        workMode: jobPosts.workMode,
        employmentType: jobPosts.employmentType,
        compensation: jobPosts.compensation,
        contactNote: jobPosts.contactNote,
        isClosed: jobPosts.isClosed,
      },
      eventNews: {
        startsAt: eventNewsPosts.startsAt,
        endsAt: eventNewsPosts.endsAt,
        venue: eventNewsPosts.venue,
        externalUrl: eventNewsPosts.externalUrl,
        isPinned: eventNewsPosts.isPinned,
      },
      matrimonial: {
        lookingFor: matrimonialPosts.lookingFor,
        postedFor: matrimonialPosts.postedFor,
        age: matrimonialPosts.age,
        maritalStatus: matrimonialPosts.maritalStatus,
        city: matrimonialPosts.city,
        education: matrimonialPosts.education,
        profession: matrimonialPosts.occupation,
        occupation: matrimonialPosts.occupation,
        preferences: matrimonialPosts.preferences,
        isClosed: matrimonialPosts.isClosed,
      },
      lifeEvent: {
        honoreeName: lifeEvents.honoreeName,
        familyName: lifeEvents.familyName,
        eventDate: lifeEvents.eventDate,
        location: lifeEvents.location,
        memorialDetails: lifeEvents.memorialDetails,
      },
    })
    .from(posts)
    .innerJoin(user, eq(posts.authorId, user.id))
    .leftJoin(jobPosts, eq(posts.id, jobPosts.postId))
    .leftJoin(eventNewsPosts, eq(posts.id, eventNewsPosts.postId))
    .leftJoin(matrimonialPosts, eq(posts.id, matrimonialPosts.postId))
    .leftJoin(lifeEvents, eq(posts.id, lifeEvents.postId))
    .where(
      and(
        eq(posts.id, id),
        statusCondition,
        isNull(posts.deletedAt),
        isMod ? sql`true` : activeAuthorCondition
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  const [enriched] = await enrichFeedPosts(rows, viewerId);
  return enriched ?? null;
}

export async function getPostComments({
  postId,
  cursor,
  limit = 20,
  viewerId,
  viewerRole,
}: {
  postId: string;
  cursor?: string | null;
  limit?: number;
  viewerId?: string | null;
  viewerRole?: string | null;
}): Promise<CommentsPageResult | null> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      postId
    );
  if (!isUuid) return null;

  const isMod = isModeratorOrAdmin(viewerRole);
  const statusCondition = isMod
    ? sql`true`
    : viewerId
      ? or(eq(posts.status, "published"), eq(posts.authorId, viewerId))
      : eq(posts.status, "published");

  const [parent] = await db
    .select({ id: posts.id, status: posts.status, authorId: posts.authorId })
    .from(posts)
    .innerJoin(user, eq(posts.authorId, user.id))
    .where(
      and(
        eq(posts.id, postId),
        statusCondition,
        isNull(posts.deletedAt),
        isMod ? sql`true` : activeAuthorCondition
      )
    )
    .limit(1);

  if (!parent) return null;

  const isPostOwner = Boolean(viewerId && parent.authorId === viewerId);
  const canReadCommentMedia =
    isMod || parent.status === "published" || isPostOwner;

  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 50);
  const decodedCursor = decodeCursor(cursor);

  const conditions = [
    eq(comments.postId, postId),
    eq(comments.status, "published"),
    isNull(comments.deletedAt),
    activeAuthorCondition,
  ];

  if (decodedCursor) {
    conditions.push(
      sql`(${comments.createdAt}, ${comments.id}) > (${decodedCursor.createdAt.toISOString()}::timestamptz, ${decodedCursor.id}::uuid)`
    );
  }

  const rows = await db
    .select({
      id: comments.id,
      postId: comments.postId,
      body: comments.body,
      externalUrl: comments.externalUrl,
      imageStorageKey: comments.imageStorageKey,
      imageWidth: comments.imageWidth,
      imageHeight: comments.imageHeight,
      createdAt: comments.createdAt,
      authorId: user.id,
      authorName: user.name,
      authorImage: user.image,
      authorRole: user.role,
    })
    .from(comments)
    .innerJoin(user, eq(comments.authorId, user.id))
    .where(and(...conditions))
    .orderBy(asc(comments.createdAt), asc(comments.id))
    .limit(safeLimit + 1);

  const hasMore = rows.length > safeLimit;
  const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;
  const lastRow = pageRows.at(-1);

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      postId: row.postId,
      body: row.body,
      externalUrl: row.externalUrl,
      imageUrl:
        canReadCommentMedia && row.imageStorageKey
          ? `/api/media/comments/${row.id}`
          : null,
      imageWidth: row.imageWidth,
      imageHeight: row.imageHeight,
      createdAt: row.createdAt.toISOString(),
      author: {
        id: row.authorId,
        name: row.authorName,
        image: row.authorImage,
        role: row.authorRole,
      },
    })),
    nextCursor:
      hasMore && lastRow
        ? encodeCursor(lastRow.createdAt, lastRow.id)
        : null,
  };
}

export async function getNewCommunityMembers({
  viewerId,
  limit = 5,
}: {
  viewerId?: string | null;
  limit?: number;
} = {}): Promise<NewMemberItem[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 10);
  const conditions = [activeAuthorCondition];

  if (viewerId) {
    conditions.push(ne(user.id, viewerId));
    conditions.push(
      sql`NOT EXISTS (
        SELECT 1 FROM user_blocks ub
        WHERE (ub.blocker_id = ${viewerId} AND ub.blocked_id = ${user.id})
           OR (ub.blocker_id = ${user.id} AND ub.blocked_id = ${viewerId})
      )`
    );
  }

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(and(...conditions))
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(safeLimit);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    image: row.image,
    createdAt: row.createdAt.toISOString(),
  }));
}

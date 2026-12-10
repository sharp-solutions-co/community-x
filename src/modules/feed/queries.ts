import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  eventNewsPosts,
  jobPosts,
  lifeEvents,
  matrimonialPosts,
  posts,
  user,
} from "@/db/schema";
import { canViewPhone } from "@/modules/auth/privacy";
import type { FeedFilter, PostType } from "./schemas";

const cursorPayloadSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.string().uuid(),
});

export type FeedPostDTO = {
  id: string;
  type: PostType;
  title: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    role: string;
    phoneNumber: string | null;
  };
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

export type LifeEventSidebarItem = {
  id: string;
  type: "newborn" | "obituary";
  title: string;
  honoreeName: string;
  familyName: string | null;
  eventDate: string;
  location: string | null;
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
  and(eq(user.banned, true), sql`${user.banExpires} IS NOT NULL AND ${user.banExpires} < NOW()`)
);

export async function getFeedPage({
  filter = "all",
  cursor,
  limit = 15,
  viewerId,
}: {
  filter?: FeedFilter;
  cursor?: string | null;
  limit?: number;
  viewerId?: string | null;
}): Promise<FeedPageResult> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 30);
  const decodedCursor = decodeCursor(cursor);

  const conditions = [
    eq(posts.status, "published"),
    isNull(posts.deletedAt),
    activeAuthorCondition,
  ];

  if (filter === "all") {
    conditions.push(inArray(posts.type, ["job", "event", "news", "matrimonial"]));
  } else {
    conditions.push(eq(posts.type, filter));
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
        title: posts.title,
        body: posts.body,
        createdAt: posts.createdAt,
      },
      author: {
        id: user.id,
        name: user.name,
        role: user.role,
        phoneNumber: user.phoneNumber,
        phoneVisibility: user.phoneVisibility,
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

  const items: FeedPostDTO[] = pageRows.map((row) => ({
    id: row.post.id,
    type: row.post.type,
    title: row.post.title,
    body: row.post.body,
    createdAt: row.post.createdAt.toISOString(),
    author: {
      id: row.author.id,
      name: row.author.name,
      role: row.author.role,
      phoneNumber: canViewPhone(viewerId, {
        id: row.author.id,
        phoneVisibility: row.author.phoneVisibility,
      })
        ? row.author.phoneNumber
        : null,
    },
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

  const [newborns, obituaries] = await Promise.all([
    fetchByType("newborn"),
    fetchByType("obituary"),
  ]);

  return { newborns, obituaries };
}

export async function getPostById(
  id: string,
  viewerId?: string | null
): Promise<FeedPostDTO | null> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id
    );
  if (!isUuid) return null;

  const rows = await db
    .select({
      post: {
        id: posts.id,
        type: posts.type,
        title: posts.title,
        body: posts.body,
        createdAt: posts.createdAt,
      },
      author: {
        id: user.id,
        name: user.name,
        role: user.role,
        phoneNumber: user.phoneNumber,
        phoneVisibility: user.phoneVisibility,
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
    .where(
      and(
        eq(posts.id, id),
        eq(posts.status, "published"),
        isNull(posts.deletedAt),
        activeAuthorCondition
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  const row = rows[0];

  return {
    id: row.post.id,
    type: row.post.type,
    title: row.post.title,
    body: row.post.body,
    createdAt: row.post.createdAt.toISOString(),
    author: {
      id: row.author.id,
      name: row.author.name,
      role: row.author.role,
      phoneNumber: canViewPhone(viewerId, {
        id: row.author.id,
        phoneVisibility: row.author.phoneVisibility,
      })
        ? row.author.phoneNumber
        : null,
    },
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
  };
}

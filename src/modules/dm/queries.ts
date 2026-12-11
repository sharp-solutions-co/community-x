import { and, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  conversationParticipants,
  conversations,
  messages,
  user,
  userBlocks,
} from "@/db/schema";
import { isActivelyBanned } from "@/lib/permissions";

export interface DmConversationItem {
  id: string;
  status: "pending" | "accepted" | "declined";
  requestedById: string;
  lastMessageAt: string;
  lastMessageSenderId: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  isBlockedByViewer: boolean;
  isBlockingViewer: boolean;
  counterpart: {
    id: string;
    name: string;
    image: string | null;
    role: string;
    activelyBanned: boolean;
  };
}

export interface DmMessageDTO {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface DmThreadResult {
  conversation: DmConversationItem | null;
  draftCounterpart: {
    id: string;
    name: string;
    image: string | null;
    role: string;
    activelyBanned: boolean;
  } | null;
  isBlockedByViewer: boolean;
  isBlockingViewer: boolean;
  messages: DmMessageDTO[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface DmMemberSearchItem {
  id: string;
  name: string;
  image: string | null;
  role: string;
}

export interface DmBlockedUserItem {
  id: string;
  name: string;
  image: string | null;
  role: string;
  blockedAt: string;
}

export function canonicalPair(a: string, b: string): [string, string] {
  return Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8")) <= 0
    ? [a, b]
    : [b, a];
}

type DmDbExecutor = Pick<typeof db, "select" | "execute">;

export async function getUnreadDmCount(
  userId: string,
  executor: DmDbExecutor = db
): Promise<number> {
  const res = await executor.execute<{ count: number }>(sql`
    SELECT COUNT(*)::int AS count
    FROM messages m
    JOIN conversations c ON c.id = m.conversation_id
    JOIN conversation_participants cp
      ON cp.conversation_id = c.id AND cp.user_id = ${userId}
    WHERE m.deleted_at IS NULL
      AND m.sender_id <> ${userId}
      AND (c.status = 'accepted' OR (c.status = 'pending' AND c.requested_by_id <> ${userId}))
      AND m.seq > cp.last_read_seq
      AND NOT EXISTS (
        SELECT 1 FROM user_blocks ub
        WHERE (ub.blocker_id = ${userId} AND ub.blocked_id = m.sender_id)
           OR (ub.blocker_id = m.sender_id AND ub.blocked_id = ${userId})
      )
  `);

  return res.rows[0]?.count ?? 0;
}

async function runListDmConversations(
  executor: DmDbExecutor,
  viewerId: string,
  onlyConversationId?: string,
  bucket?: "inbox" | "requests"
): Promise<DmConversationItem[]> {
  const participantCondition = or(
    eq(conversations.userLowId, viewerId),
    eq(conversations.userHighId, viewerId)
  );

  const bucketCondition =
    bucket === "inbox"
      ? and(
          participantCondition,
          or(
            eq(conversations.status, "accepted"),
            and(
              eq(conversations.status, "pending"),
              eq(conversations.requestedById, viewerId)
            )
          )
        )
      : bucket === "requests"
        ? and(
            participantCondition,
            eq(conversations.status, "pending"),
            ne(conversations.requestedById, viewerId)
          )
        : participantCondition;

  const convRows = await executor
    .select({
      id: conversations.id,
      userLowId: conversations.userLowId,
      userHighId: conversations.userHighId,
      status: conversations.status,
      requestedById: conversations.requestedById,
      lastMessageAt: conversations.lastMessageAt,
      lastMessageSenderId: conversations.lastMessageSenderId,
      lastReadSeq: conversationParticipants.lastReadSeq,
    })
    .from(conversations)
    .innerJoin(
      conversationParticipants,
      and(
        eq(conversationParticipants.conversationId, conversations.id),
        eq(conversationParticipants.userId, viewerId)
      )
    )
    .where(
      onlyConversationId
        ? eq(conversations.id, onlyConversationId)
        : bucketCondition
    )
    .orderBy(desc(conversations.lastMessageAt), desc(conversations.id))
    .limit(onlyConversationId ? 1 : 60);

  if (convRows.length === 0) return [];

  const counterpartIds = convRows.map((c) =>
    c.userLowId === viewerId ? c.userHighId : c.userLowId
  );
  const convIds = convRows.map((c) => c.id);

  const counterparts = await executor
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(inArray(user.id, counterpartIds));

  const blocks = await executor
    .select({
      blockerId: userBlocks.blockerId,
      blockedId: userBlocks.blockedId,
    })
    .from(userBlocks)
    .where(
      or(
        and(
          eq(userBlocks.blockerId, viewerId),
          inArray(userBlocks.blockedId, counterpartIds)
        ),
        and(
          inArray(userBlocks.blockerId, counterpartIds),
          eq(userBlocks.blockedId, viewerId)
        )
      )
    );

  const lastMsgs = await executor.execute<{
    conversation_id: string;
    body: string;
  }>(sql`
    SELECT DISTINCT ON (m.conversation_id)
      m.conversation_id,
      m.body
    FROM messages m
    WHERE m.conversation_id = ANY(ARRAY[${sql.join(
      convIds.map((id) => sql`${id}::uuid`),
      sql`, `
    )}])
      AND m.deleted_at IS NULL
    ORDER BY m.conversation_id, m.seq DESC
  `);

  const unreadRes = await executor.execute<{
    conversation_id: string;
    unread_count: number;
  }>(sql`
    SELECT
      m.conversation_id,
      COUNT(*)::int AS unread_count
    FROM messages m
    JOIN conversation_participants cp
      ON cp.conversation_id = m.conversation_id AND cp.user_id = ${viewerId}
    WHERE m.conversation_id = ANY(ARRAY[${sql.join(
      convIds.map((id) => sql`${id}::uuid`),
      sql`, `
    )}])
      AND m.deleted_at IS NULL
      AND m.sender_id <> ${viewerId}
      AND m.seq > cp.last_read_seq
    GROUP BY m.conversation_id
  `);

  const userMap = new Map(counterparts.map((u) => [u.id, u]));
  const previewMap = new Map(
    lastMsgs.rows.map((r) => [r.conversation_id, r.body])
  );
  const unreadMap = new Map(
    unreadRes.rows.map((r) => [r.conversation_id, r.unread_count])
  );

  const blockedByViewerSet = new Set<string>();
  const blockingViewerSet = new Set<string>();
  for (const b of blocks) {
    if (b.blockerId === viewerId) blockedByViewerSet.add(b.blockedId);
    if (b.blockedId === viewerId) blockingViewerSet.add(b.blockerId);
  }

  return convRows.map((c) => {
    const counterpartId = c.userLowId === viewerId ? c.userHighId : c.userLowId;
    const cp = userMap.get(counterpartId);
    const isBlockedByViewer = blockedByViewerSet.has(counterpartId);
    const isBlockingViewer = blockingViewerSet.has(counterpartId);

    return {
      id: c.id,
      status: c.status,
      requestedById: c.requestedById,
      lastMessageAt: c.lastMessageAt.toISOString(),
      lastMessageSenderId: c.lastMessageSenderId,
      lastMessagePreview: previewMap.get(c.id) ?? null,
      unreadCount:
        isBlockedByViewer || isBlockingViewer
          ? 0
          : (unreadMap.get(c.id) ?? 0),
      isBlockedByViewer,
      isBlockingViewer,
      counterpart: {
        id: counterpartId,
        name: cp?.name ?? "Community member",
        image:
          cp && !isActivelyBanned({ banned: cp.banned, banExpires: cp.banExpires })
            ? cp.image
            : null,
        role: cp?.role ?? "USER",
        activelyBanned: cp
          ? isActivelyBanned({ banned: cp.banned, banExpires: cp.banExpires })
          : false,
      },
    };
  });
}

export async function listDmConversations(
  viewerId: string,
  onlyConversationId?: string,
  bucket?: "inbox" | "requests",
  executor?: DmDbExecutor
): Promise<DmConversationItem[]> {
  if (executor) {
    return runListDmConversations(
      executor,
      viewerId,
      onlyConversationId,
      bucket
    );
  }
  return db.transaction(
    async (tx) =>
      runListDmConversations(tx, viewerId, onlyConversationId, bucket),
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

export async function getConversationThread({
  viewerId,
  conversationId,
  recipientId,
  cursor,
  limit = 40,
  executor,
}: {
  viewerId: string;
  conversationId?: string | null;
  recipientId?: string | null;
  cursor?: string | null;
  limit?: number;
  executor?: DmDbExecutor;
}): Promise<DmThreadResult | null> {
  if (executor) {
    return runGetConversationThread({
      viewerId,
      conversationId,
      recipientId,
      cursor,
      limit,
      executor,
    });
  }
  return db.transaction(
    async (tx) =>
      runGetConversationThread({
        viewerId,
        conversationId,
        recipientId,
        cursor,
        limit,
        executor: tx,
      }),
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

async function runGetConversationThread({
  viewerId,
  conversationId,
  recipientId,
  cursor,
  limit = 40,
  executor,
}: {
  viewerId: string;
  conversationId?: string | null;
  recipientId?: string | null;
  cursor?: string | null;
  limit?: number;
  executor: DmDbExecutor;
}): Promise<DmThreadResult | null> {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (recipientId && recipientId.includes("\u0000")) {
    return null;
  }

  let targetConvId =
    conversationId && uuidRegex.test(conversationId) ? conversationId : null;

  if (!targetConvId && recipientId && recipientId !== viewerId) {
    const [low, high] = canonicalPair(viewerId, recipientId);
    const [existing] = await executor
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(eq(conversations.userLowId, low), eq(conversations.userHighId, high))
      )
      .limit(1);

    if (existing) {
      targetConvId = existing.id;
    } else {
      const [cp] = await executor
        .select({
          id: user.id,
          name: user.name,
          image: user.image,
          role: user.role,
          banned: user.banned,
          banExpires: user.banExpires,
        })
        .from(user)
        .where(eq(user.id, recipientId))
        .limit(1);

      if (!cp) return null;

      const blockRows = await executor
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(
          or(
            and(
              eq(userBlocks.blockerId, viewerId),
              eq(userBlocks.blockedId, recipientId)
            ),
            and(
              eq(userBlocks.blockerId, recipientId),
              eq(userBlocks.blockedId, viewerId)
            )
          )
        );

      return {
        conversation: null,
        draftCounterpart: {
          id: cp.id,
          name: cp.name,
          image: !isActivelyBanned({
            banned: cp.banned,
            banExpires: cp.banExpires,
          })
            ? cp.image
            : null,
          role: cp.role,
          activelyBanned: isActivelyBanned({
            banned: cp.banned,
            banExpires: cp.banExpires,
          }),
        },
        isBlockedByViewer: blockRows.some((b) => b.blockerId === viewerId),
        isBlockingViewer: blockRows.some((b) => b.blockerId === recipientId),
        messages: [],
        hasMore: false,
        nextCursor: null,
      };
    }
  }

  if (!targetConvId) return null;

  const [conv] = await listDmConversations(
    viewerId,
    targetConvId,
    undefined,
    executor
  );
  if (!conv) return null;

  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  let cursorCondition = sql`true`;
  if (cursor && /^\d+$/.test(cursor)) {
    const parsedSeq = Number(cursor);
    if (
      Number.isInteger(parsedSeq) &&
      parsedSeq > 0 &&
      parsedSeq <= 2_147_483_647
    ) {
      cursorCondition = sql`${messages.seq} < ${parsedSeq}`;
    }
  }

  const msgRows = await executor
    .select({
      id: messages.id,
      conversationId: messages.conversationId,
      seq: messages.seq,
      senderId: messages.senderId,
      body: messages.body,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(
      and(
        eq(messages.conversationId, targetConvId),
        isNull(messages.deletedAt),
        cursorCondition
      )
    )
    .orderBy(desc(messages.seq))
    .limit(safeLimit + 1);

  const hasMore = msgRows.length > safeLimit;
  const pageItems = hasMore ? msgRows.slice(0, safeLimit) : msgRows;
  const chronological = pageItems.reverse().map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    seq: m.seq,
    senderId: m.senderId,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
  }));

  const oldest = chronological[0];

  return {
    conversation: conv,
    draftCounterpart: null,
    isBlockedByViewer: conv.isBlockedByViewer,
    isBlockingViewer: conv.isBlockingViewer,
    messages: chronological,
    hasMore,
    nextCursor: hasMore && oldest ? String(oldest.seq) : null,
  };
}

export async function searchDmMembers(
  viewerId: string,
  query: string
): Promise<DmMemberSearchItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
    })
    .from(user)
    .where(
      and(
        ne(user.id, viewerId),
        ilike(user.name, `%${escaped}%`),
        or(
          eq(user.banned, false),
          and(
            eq(user.banned, true),
            sql`${user.banExpires} IS NOT NULL AND (${user.banExpires} AT TIME ZONE 'UTC') < NOW()`
          )
        ),
        sql`NOT EXISTS (
          SELECT 1 FROM user_blocks ub
          WHERE ub.blocker_id = "user".id
            AND ub.blocked_id = ${viewerId}
        )`
      )
    )
    .limit(15);

  return rows;
}

export async function listBlockedUsers(
  viewerId: string,
  executor: DmDbExecutor = db
): Promise<DmBlockedUserItem[]> {
  const rows = await executor
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      banned: user.banned,
      banExpires: user.banExpires,
      blockedAt: userBlocks.createdAt,
    })
    .from(userBlocks)
    .innerJoin(user, eq(userBlocks.blockedId, user.id))
    .where(eq(userBlocks.blockerId, viewerId))
    .orderBy(desc(userBlocks.createdAt));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    image: !isActivelyBanned({ banned: row.banned, banExpires: row.banExpires })
      ? row.image
      : null,
    role: row.role,
    blockedAt: row.blockedAt.toISOString(),
  }));
}

export async function getMessagesWorkspaceData(
  viewerId: string,
  threadTarget?: {
    conversationId?: string | null;
    recipientId?: string | null;
  }
): Promise<{
  conversations: DmConversationItem[];
  blockedUsers: DmBlockedUserItem[];
  unreadCount: number;
  initialThread: DmThreadResult | null;
}> {
  return db.transaction(
    async (tx) => {
      const inboxConversations = await listDmConversations(
        viewerId,
        undefined,
        "inbox",
        tx
      );
      const requestConversations = await listDmConversations(
        viewerId,
        undefined,
        "requests",
        tx
      );
      const blockedUsers = await listBlockedUsers(viewerId, tx);
      const unreadCount = await getUnreadDmCount(viewerId, tx);
      const initialThread =
        threadTarget &&
        (threadTarget.conversationId || threadTarget.recipientId)
          ? await getConversationThread({
              viewerId,
              conversationId: threadTarget.conversationId,
              recipientId: threadTarget.recipientId,
              executor: tx,
            })
          : null;

      return {
        conversations: [...inboxConversations, ...requestConversations],
        blockedUsers,
        unreadCount,
        initialThread,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

"use server";

import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  conversationParticipants,
  conversations,
  messages,
  trustedContacts,
  user,
  userBlocks,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getTrustedContactUserIds } from "@/modules/contacts/queries";
import { canonicalPair } from "./queries";
import {
  type BlockUserInput,
  blockUserSchema,
  type MarkConversationReadInput,
  markConversationReadSchema,
  type RespondDmRequestInput,
  respondDmRequestSchema,
  type SendMessageInput,
  sendMessageSchema,
} from "./schemas";

export type DmActionResult =
  | { ok: true; conversationId?: string; messageId?: string }
  | { ok: false; error: string };

async function acquirePairLock(
  executor: Pick<typeof db, "execute">,
  userA: string,
  userB: string
): Promise<void> {
  const [lowId, highId] = canonicalPair(userA, userB);
  await executor.execute(
    sql`SELECT pg_advisory_xact_lock(
      hashtext('dm_pair_1:' || ${lowId} || ':' || ${highId}),
      hashtext('dm_pair_2:' || ${lowId} || ':' || ${highId})
    )`
  );
}

export async function sendMessageAction(
  input: SendMessageInput
): Promise<DmActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid message.",
    };
  }

  const { recipientId, body } = parsed.data;
  if (recipientId === session.user.id) {
    return { ok: false, error: "You cannot send a message to yourself." };
  }

  const limit = await consumeRateLimit(
    `dm:send:${session.user.id}`,
    30,
    60 * 1000
  );
  if (!limit.allowed) {
    return {
      ok: false,
      error: "You are sending messages too quickly. Please wait a moment.",
    };
  }

  const [lowId, highId] = canonicalPair(session.user.id, recipientId);

  const outcome = await db.transaction(async (tx) => {
    await acquirePairLock(tx, session.user.id, recipientId);

    const lockedUsers = await tx
      .select({
        id: user.id,
        banned: user.banned,
        banExpires: user.banExpires,
      })
      .from(user)
      .where(inArray(user.id, [lowId, highId]))
      .orderBy(asc(user.id))
      .for("share");

    const sender = lockedUsers.find((u) => u.id === session.user.id);
    if (!sender || isActivelyBanned(sender)) {
      return {
        ok: false as const,
        error: "Your account is currently suspended.",
      };
    }

    const recipient = lockedUsers.find((u) => u.id === recipientId);
    if (!recipient || isActivelyBanned(recipient)) {
      return { ok: false as const, error: "Recipient is unavailable." };
    }

    const [block] = await tx
      .select({ blockerId: userBlocks.blockerId })
      .from(userBlocks)
      .where(
        or(
          and(
            eq(userBlocks.blockerId, session.user.id),
            eq(userBlocks.blockedId, recipientId)
          ),
          and(
            eq(userBlocks.blockerId, recipientId),
            eq(userBlocks.blockedId, session.user.id)
          )
        )
      )
      .limit(1);

    if (block) {
      return {
        ok: false as const,
        error: "Messaging is unavailable because one of you has blocked the other.",
      };
    }

    let [conv] = await tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.userLowId, lowId),
          eq(conversations.userHighId, highId)
        )
      )
      .for("update")
      .limit(1);

    if (!conv) {
      const trustedIds = await getTrustedContactUserIds(
        session.user.id,
        [recipientId],
        tx
      );
      const isTrustedContact = trustedIds.has(recipientId);

      const [created] = await tx
        .insert(conversations)
        .values({
          userLowId: lowId,
          userHighId: highId,
          status: isTrustedContact ? "accepted" : "pending",
          requestedById: session.user.id,
          respondedAt: isTrustedContact ? sql`clock_timestamp()` : null,
          lastMessageSeq: 0,
          lastMessageAt: sql`clock_timestamp()`,
          lastMessageSenderId: session.user.id,
        })
        .onConflictDoNothing()
        .returning();

      if (created) {
        conv = created;
        await tx
          .insert(conversationParticipants)
          .values([
            {
              conversationId: conv.id,
              userId: session.user.id,
              lastReadSeq: 0,
            },
            {
              conversationId: conv.id,
              userId: recipientId,
              lastReadSeq: 0,
            },
          ])
          .onConflictDoNothing();
      } else {
        const [refetched] = await tx
          .select()
          .from(conversations)
          .where(
            and(
              eq(conversations.userLowId, lowId),
              eq(conversations.userHighId, highId)
            )
          )
          .for("update")
          .limit(1);
        conv = refetched;
      }
    }

    if (!conv) {
      return { ok: false as const, error: "Could not open conversation." };
    }

    if (conv.status === "declined" && conv.requestedById === session.user.id) {
      return {
        ok: false as const,
        error: "This message request was declined.",
      };
    }

    const shouldAutoAccept =
      (conv.status === "pending" || conv.status === "declined") &&
      conv.requestedById !== session.user.id;
    const nextSeq = conv.lastMessageSeq + 1;

    const [insertedMsg] = await tx
      .insert(messages)
      .values({
        conversationId: conv.id,
        seq: nextSeq,
        senderId: session.user.id,
        body,
        createdAt: sql`clock_timestamp()`,
      })
      .returning({ id: messages.id, createdAt: messages.createdAt });

    await tx
      .update(conversations)
      .set({
        status: shouldAutoAccept ? "accepted" : conv.status,
        respondedAt: shouldAutoAccept ? sql`clock_timestamp()` : conv.respondedAt,
        lastMessageSeq: nextSeq,
        lastMessageAt: sql`GREATEST(${conversations.lastMessageAt}, ${insertedMsg.createdAt})`,
        lastMessageSenderId: session.user.id,
        updatedAt: sql`clock_timestamp()`,
      })
      .where(eq(conversations.id, conv.id));

    const payload = JSON.stringify({
      type: "message_created",
      conversationId: conv.id,
      messageId: insertedMsg.id,
      recipientIds: [session.user.id, recipientId],
      createdAt: insertedMsg.createdAt.toISOString(),
    });

    await tx.execute(sql`SELECT pg_notify('dm_events', ${payload})`);

    return {
      ok: true as const,
      conversationId: conv.id,
      messageId: insertedMsg.id,
    };
  });

  if (!outcome.ok) return outcome;

  revalidatePath("/messages");
  revalidatePath("/", "layout");
  return outcome;
}

export async function respondDmRequestAction(
  input: RespondDmRequestInput
): Promise<DmActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = respondDmRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid request." };
  }

  const { conversationId, decision } = parsed.data;

  const outcome = await db.transaction(async (tx) => {
    const [initialConv] = await tx
      .select({
        id: conversations.id,
        userLowId: conversations.userLowId,
        userHighId: conversations.userHighId,
      })
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          or(
            eq(conversations.userLowId, session.user.id),
            eq(conversations.userHighId, session.user.id)
          )
        )
      )
      .limit(1);

    if (!initialConv) {
      return { ok: false as const, error: "Message request not found." };
    }

    await acquirePairLock(tx, initialConv.userLowId, initialConv.userHighId);

    const [conv] = await tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          or(
            eq(conversations.userLowId, session.user.id),
            eq(conversations.userHighId, session.user.id)
          )
        )
      )
      .for("update")
      .limit(1);

    if (!conv || conv.requestedById === session.user.id) {
      return { ok: false as const, error: "Message request not found." };
    }

    if (conv.status !== "pending") {
      return { ok: false as const, error: "Request already handled." };
    }

    const otherUserId =
      conv.userLowId === session.user.id ? conv.userHighId : conv.userLowId;

    if (decision === "accepted") {
      const [block] = await tx
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(
          or(
            and(
              eq(userBlocks.blockerId, session.user.id),
              eq(userBlocks.blockedId, otherUserId)
            ),
            and(
              eq(userBlocks.blockerId, otherUserId),
              eq(userBlocks.blockedId, session.user.id)
            )
          )
        )
        .limit(1);

      if (block) {
        return {
          ok: false as const,
          error: "Cannot accept a request from a blocked user.",
        };
      }
    }

    const now = new Date();
    const updated = await tx
      .update(conversations)
      .set({ status: decision, respondedAt: now, updatedAt: now })
      .where(
        and(
          eq(conversations.id, conv.id),
          eq(conversations.status, "pending")
        )
      )
      .returning({ id: conversations.id });

    if (updated.length === 0) {
      return { ok: false as const, error: "Request already handled." };
    }

    const payload = JSON.stringify({
      type: "conversation_updated",
      conversationId: conv.id,
      recipientIds: [session.user.id, otherUserId],
      createdAt: now.toISOString(),
    });
    await tx.execute(sql`SELECT pg_notify('dm_events', ${payload})`);

    return { ok: true as const };
  });

  if (!outcome.ok) return outcome;

  revalidatePath("/messages");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markConversationReadAction(
  input: MarkConversationReadInput
): Promise<DmActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = markConversationReadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid read marker." };

  const { conversationId, lastReadMessageId } = parsed.data;

  const outcome = await db.transaction(async (tx) => {
    const [boundaryMsg] = await tx
      .select({ seq: messages.seq })
      .from(messages)
      .innerJoin(
        conversationParticipants,
        and(
          eq(conversationParticipants.conversationId, messages.conversationId),
          eq(conversationParticipants.userId, session.user.id)
        )
      )
      .where(
        and(
          eq(messages.id, lastReadMessageId),
          eq(messages.conversationId, conversationId),
          isNull(messages.deletedAt)
        )
      )
      .limit(1);

    if (!boundaryMsg) {
      return { ok: false as const, error: "Message not found." };
    }

    const updated = await tx
      .update(conversationParticipants)
      .set({
        lastReadSeq: sql`GREATEST(${conversationParticipants.lastReadSeq}, ${boundaryMsg.seq})`,
      })
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, session.user.id)
        )
      )
      .returning({ userId: conversationParticipants.userId });

    if (updated.length === 0) {
      return { ok: false as const, error: "Message not found." };
    }

    const payload = JSON.stringify({
      type: "conversation_updated",
      conversationId,
      recipientIds: [session.user.id],
      createdAt: new Date().toISOString(),
    });
    await tx.execute(sql`SELECT pg_notify('dm_events', ${payload})`);

    return { ok: true as const };
  });

  if (!outcome.ok) return outcome;

  revalidatePath("/messages");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function blockUserAction(
  input: BlockUserInput
): Promise<DmActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = blockUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid user." };

  const { targetUserId } = parsed.data;
  if (targetUserId === session.user.id) {
    return { ok: false, error: "You cannot block yourself." };
  }

  const [lowId, highId] = canonicalPair(session.user.id, targetUserId);
  const blockResult = await db.transaction(async (tx) => {
    await acquirePairLock(tx, session.user.id, targetUserId);
    const lockedUsers = await tx
      .select({ id: user.id })
      .from(user)
      .where(inArray(user.id, [lowId, highId]))
      .orderBy(asc(user.id))
      .for("share");

    if (!lockedUsers.some((u) => u.id === session.user.id)) {
      return { ok: false as const, error: "Unauthorized." };
    }
    if (!lockedUsers.some((u) => u.id === targetUserId)) {
      return { ok: false as const, error: "User no longer exists." };
    }

    const inserted = await tx
      .insert(userBlocks)
      .values({
        blockerId: session.user.id,
        blockedId: targetUserId,
      })
      .onConflictDoNothing()
      .returning({ blockerId: userBlocks.blockerId });

    if (inserted.length > 0) {
      await tx
        .delete(trustedContacts)
        .where(
          and(
            eq(trustedContacts.userLowId, lowId),
            eq(trustedContacts.userHighId, highId)
          )
        );
      const payload = JSON.stringify({
        type: "block_updated",
        recipientIds: [session.user.id, targetUserId],
        createdAt: new Date().toISOString(),
      });
      await tx.execute(sql`SELECT pg_notify('dm_events', ${payload})`);
    }
    return { ok: true as const };
  });

  if (!blockResult.ok) {
    return blockResult;
  }

  revalidatePath("/messages");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function unblockUserAction(
  input: BlockUserInput
): Promise<DmActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = blockUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid user." };

  const { targetUserId } = parsed.data;

  await db.transaction(async (tx) => {
    await acquirePairLock(tx, session.user.id, targetUserId);
    const deleted = await tx
      .delete(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerId, session.user.id),
          eq(userBlocks.blockedId, targetUserId)
        )
      )
      .returning({ blockerId: userBlocks.blockerId });

    if (deleted.length > 0) {
      const payload = JSON.stringify({
        type: "block_updated",
        recipientIds: [session.user.id, targetUserId],
        createdAt: new Date().toISOString(),
      });
      await tx.execute(sql`SELECT pg_notify('dm_events', ${payload})`);
    }
  });

  revalidatePath("/messages");
  revalidatePath("/", "layout");
  return { ok: true };
}

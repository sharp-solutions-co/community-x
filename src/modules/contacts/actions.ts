"use server";

import { and, eq, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { trustedContacts, user, userBlocks } from "@/db/schema";
import { auth } from "@/lib/auth";
import { canonicalPair } from "@/lib/pair";
import { isActivelyBanned } from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  type RequestTrustedContactInput,
  requestTrustedContactSchema,
  type RespondTrustedContactInput,
  respondTrustedContactSchema,
  trustedContactIdSchema,
} from "./schemas";

export type TrustedContactActionResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      code?: "NOT_PENDING";
      fieldErrors?: Record<string, string>;
    };

async function acquireContactPairLock(
  executor: Pick<typeof db, "execute">,
  userA: string,
  userB: string
): Promise<void> {
  const [lowId, highId] = canonicalPair(userA, userB);
  await executor.execute(
    sql`SELECT pg_advisory_xact_lock(
      hashtext('trusted_contact_1:' || ${lowId} || ':' || ${highId}),
      hashtext('trusted_contact_2:' || ${lowId} || ':' || ${highId})
    )`
  );
}

function revalidateContactPaths() {
  revalidatePath("/contacts");
  revalidatePath("/account");
  revalidatePath("/messages");
  revalidatePath("/users/[id]", "page");
  revalidatePath("/");
}

export async function sendTrustedContactRequestAction(
  input: RequestTrustedContactInput
): Promise<TrustedContactActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const limit = await consumeRateLimit(
    `contacts:request:${session.user.id}`,
    20,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return { ok: false, error: "Too many connection requests. Please wait." };
  }

  const parsed = requestTrustedContactSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid request.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  if (data.targetUserId === session.user.id) {
    return { ok: false, error: "You cannot add yourself." };
  }

  const [targetUser] = await db
    .select({
      id: user.id,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, data.targetUserId))
    .limit(1);

  if (!targetUser || isActivelyBanned(targetUser)) {
    return { ok: false, error: "Member not found." };
  }

  const [lowId, highId] = canonicalPair(session.user.id, targetUser.id);

  const outcome = await db.transaction(async (tx) => {
    await acquireContactPairLock(tx, session.user.id, targetUser.id);

    const [block] = await tx
      .select({ blockerId: userBlocks.blockerId })
      .from(userBlocks)
      .where(
        or(
          and(
            eq(userBlocks.blockerId, session.user.id),
            eq(userBlocks.blockedId, targetUser.id)
          ),
          and(
            eq(userBlocks.blockerId, targetUser.id),
            eq(userBlocks.blockedId, session.user.id)
          )
        )
      )
      .limit(1);

    if (block) {
      return {
        ok: false as const,
        error: "You cannot connect with this member.",
      };
    }

    const [existing] = await tx
      .select({
        id: trustedContacts.id,
        status: trustedContacts.status,
        requesterUserId: trustedContacts.requesterUserId,
      })
      .from(trustedContacts)
      .where(
        and(
          eq(trustedContacts.userLowId, lowId),
          eq(trustedContacts.userHighId, highId)
        )
      )
      .for("update")
      .limit(1);

    if (!existing) {
      await tx.insert(trustedContacts).values({
        userLowId: lowId,
        userHighId: highId,
        requesterUserId: session.user.id,
        recipientUserId: targetUser.id,
        status: "pending",
        message: data.message,
      });
      return { ok: true as const };
    }

    if (existing.status === "accepted") {
      return {
        ok: false as const,
        error: "You are already trusted contacts.",
      };
    }

    if (existing.status === "pending") {
      return {
        ok: false as const,
        error:
          existing.requesterUserId === session.user.id
            ? "You already sent a request to this member."
            : "This member already sent you a request. Check your Requests tab.",
      };
    }

    await tx
      .update(trustedContacts)
      .set({
        requesterUserId: session.user.id,
        recipientUserId: targetUser.id,
        status: "pending",
        message: data.message,
        createdAt: new Date(),
        respondedAt: null,
      })
      .where(eq(trustedContacts.id, existing.id));

    return { ok: true as const };
  });

  if (!outcome.ok) return outcome;

  revalidateContactPaths();
  return { ok: true };
}

export async function respondTrustedContactRequestAction(
  input: RespondTrustedContactInput
): Promise<TrustedContactActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = respondTrustedContactSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid request." };
  }

  const { requestId, decision } = parsed.data;

  const outcome = await db.transaction(async (tx) => {
    const [reqRow] = await tx
      .select()
      .from(trustedContacts)
      .where(
        and(
          eq(trustedContacts.id, requestId),
          eq(trustedContacts.recipientUserId, session.user.id)
        )
      )
      .limit(1);

    if (!reqRow) {
      return { ok: false as const, error: "Connection request not found." };
    }

    await acquireContactPairLock(
      tx,
      reqRow.userLowId,
      reqRow.userHighId
    );

    const [lockedReq] = await tx
      .select()
      .from(trustedContacts)
      .where(eq(trustedContacts.id, requestId))
      .for("update")
      .limit(1);

    if (!lockedReq || lockedReq.status !== "pending") {
      return {
        ok: false as const,
        code: "NOT_PENDING" as const,
        error: "This request has already been handled.",
      };
    }

    if (decision === "accepted") {
      const [block] = await tx
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(
          or(
            and(
              eq(userBlocks.blockerId, lockedReq.userLowId),
              eq(userBlocks.blockedId, lockedReq.userHighId)
            ),
            and(
              eq(userBlocks.blockerId, lockedReq.userHighId),
              eq(userBlocks.blockedId, lockedReq.userLowId)
            )
          )
        )
        .limit(1);

      if (block) {
        return {
          ok: false as const,
          error: "Cannot accept a request while one of you has blocked the other.",
        };
      }
    }

    await tx
      .update(trustedContacts)
      .set({
        status: decision,
        respondedAt: new Date(),
      })
      .where(eq(trustedContacts.id, requestId));

    return { ok: true as const };
  });

  if (!outcome.ok) return outcome;

  revalidateContactPaths();
  return { ok: true };
}

export async function cancelTrustedContactRequestAction(
  requestId: string
): Promise<TrustedContactActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = trustedContactIdSchema.safeParse(requestId);
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  const updated = await db
    .update(trustedContacts)
    .set({
      status: "cancelled",
      respondedAt: new Date(),
    })
    .where(
      and(
        eq(trustedContacts.id, parsed.data),
        eq(trustedContacts.requesterUserId, session.user.id),
        eq(trustedContacts.status, "pending")
      )
    )
    .returning({ id: trustedContacts.id });

  if (updated.length === 0) {
    return {
      ok: false,
      code: "NOT_PENDING",
      error: "Pending request not found.",
    };
  }

  revalidateContactPaths();
  return { ok: true };
}

export async function removeTrustedContactAction(
  contactId: string
): Promise<TrustedContactActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = trustedContactIdSchema.safeParse(contactId);
  if (!parsed.success) return { ok: false, error: "Invalid contact ID." };

  const deleted = await db
    .delete(trustedContacts)
    .where(
      and(
        eq(trustedContacts.id, parsed.data),
        eq(trustedContacts.status, "accepted"),
        or(
          eq(trustedContacts.userLowId, session.user.id),
          eq(trustedContacts.userHighId, session.user.id)
        )
      )
    )
    .returning({ id: trustedContacts.id });

  if (deleted.length === 0) {
    return { ok: false, error: "Trusted contact not found." };
  }

  revalidateContactPaths();
  return { ok: true };
}

"use server";

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import {
  comments,
  conversationParticipants,
  messages,
  moderationLogs,
  posts,
  reports,
  session as sessionTable,
  user,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  canBanTarget,
  isActivelyBanned,
  isAdmin,
  isModeratorOrAdmin,
} from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  type BanUserInput,
  banUserSchema,
  type ChangeUserRoleInput,
  changeUserRoleSchema,
  type CreateReportInput,
  createReportSchema,
  type ModerateContentInput,
  moderateContentSchema,
  type ResolveReportInput,
  resolveReportSchema,
  type UnbanUserInput,
  unbanUserSchema,
} from "./schemas";

export type ModerationActionResult =
  | { ok: true; postId?: string }
  | { ok: false; error: string };

type ModerationTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function verifyModeratorActorInTx(
  tx: ModerationTx,
  actorId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [actor] = await tx
    .select({
      id: user.id,
      role: user.role,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, actorId))
    .for("share")
    .limit(1);

  if (!actor || isActivelyBanned(actor) || !isModeratorOrAdmin(actor.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  return { ok: true };
}

type UserRole = typeof user.$inferSelect.role;

interface LockedModerationUser {
  id: string;
  role: UserRole;
  banned: boolean | null;
  banReason: string | null;
  banExpires: Date | null;
}

async function lockActorAndTargetUsersInTx(
  tx: ModerationTx,
  {
    actorId,
    targetUserId,
    requireAdmin = false,
  }: {
    actorId: string;
    targetUserId: string;
    requireAdmin?: boolean;
  }
): Promise<
  | {
      ok: true;
      actor: LockedModerationUser;
      targetUser: LockedModerationUser;
    }
  | { ok: false; error: string }
> {
  const idsToLock =
    actorId === targetUserId ? [actorId] : [actorId, targetUserId];
  const lockedUsers = await tx
    .select({
      id: user.id,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(inArray(user.id, idsToLock))
    .orderBy(asc(user.id))
    .for("no key update");

  const actor = lockedUsers.find((u) => u.id === actorId);
  if (
    !actor ||
    isActivelyBanned(actor) ||
    (requireAdmin ? !isAdmin(actor.role) : !isModeratorOrAdmin(actor.role))
  ) {
    return {
      ok: false,
      error: requireAdmin
        ? "Admin access is required to change roles."
        : "Moderator access is required.",
    };
  }

  const targetUser = lockedUsers.find((u) => u.id === targetUserId);
  if (!targetUser) {
    return { ok: false, error: "User not found." };
  }

  return {
    ok: true,
    actor,
    targetUser,
  };
}

const uuidSchema = z.string().uuid();

function isActiveUserRecord(u: {
  banned: boolean;
  banExpires: Date | null;
}): boolean {
  return !u.banned || (u.banExpires !== null && u.banExpires <= new Date());
}

export async function createReportAction(
  input: CreateReportInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in to report content." };
  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = createReportSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid report submission.",
    };
  }

  const { targetType, targetId, reason, details } = parsed.data;

  const limit = await consumeRateLimit(
    `report:create:${session.user.id}`,
    10,
    15 * 60 * 1000
  );
  if (!limit.allowed) {
    return {
      ok: false,
      error: "Too many reports submitted recently. Please wait before trying again.",
    };
  }

  if (
    targetType === "post" ||
    targetType === "comment" ||
    targetType === "message"
  ) {
    if (!uuidSchema.safeParse(targetId).success) {
      return { ok: false, error: "Invalid target ID." };
    }
  }

  let canonicalTargetId = targetId;

  const insertOutcome = await db.transaction(async (tx) => {
    const [reporter] = await tx
      .select({
        banned: user.banned,
        banExpires: user.banExpires,
      })
      .from(user)
      .where(eq(user.id, session.user.id))
      .for("share")
      .limit(1);

    if (!reporter || isActivelyBanned(reporter)) {
      return {
        ok: false as const,
        error: "Your account is currently suspended.",
      };
    }

    if (targetType === "post") {
      const [target] = await tx
        .select({
          id: posts.id,
          authorId: posts.authorId,
          authorBanned: user.banned,
          authorBanExpires: user.banExpires,
        })
        .from(posts)
        .innerJoin(user, eq(posts.authorId, user.id))
        .where(
          and(
            eq(posts.id, targetId),
            eq(posts.status, "published"),
            isNull(posts.deletedAt)
          )
        )
        .for("share", { of: posts })
        .limit(1);

      if (
        !target ||
        !isActiveUserRecord({
          banned: target.authorBanned,
          banExpires: target.authorBanExpires,
        })
      ) {
        return { ok: false as const, error: "Post not found." };
      }
      if (target.authorId === session.user.id) {
        return { ok: false as const, error: "You cannot report your own post." };
      }
      canonicalTargetId = target.id;
    } else if (targetType === "comment") {
      const postAuthor = alias(user, "post_author");
      const [target] = await tx
        .select({
          id: comments.id,
          authorId: comments.authorId,
          commentAuthorBanned: user.banned,
          commentAuthorBanExpires: user.banExpires,
          postStatus: posts.status,
          postDeletedAt: posts.deletedAt,
          postAuthorBanned: postAuthor.banned,
          postAuthorBanExpires: postAuthor.banExpires,
        })
        .from(comments)
        .innerJoin(posts, eq(comments.postId, posts.id))
        .innerJoin(user, eq(comments.authorId, user.id))
        .innerJoin(postAuthor, eq(posts.authorId, postAuthor.id))
        .where(
          and(
            eq(comments.id, targetId),
            eq(comments.status, "published"),
            isNull(comments.deletedAt),
            eq(posts.status, "published"),
            isNull(posts.deletedAt)
          )
        )
        .for("share", { of: [comments, posts] })
        .limit(1);

      if (
        !target ||
        !isActiveUserRecord({
          banned: target.commentAuthorBanned,
          banExpires: target.commentAuthorBanExpires,
        }) ||
        !isActiveUserRecord({
          banned: target.postAuthorBanned,
          banExpires: target.postAuthorBanExpires,
        })
      ) {
        return { ok: false as const, error: "Comment not found." };
      }
      if (target.authorId === session.user.id) {
        return {
          ok: false as const,
          error: "You cannot report your own comment.",
        };
      }
      canonicalTargetId = target.id;
    } else if (targetType === "message") {
      const [target] = await tx
        .select({
          id: messages.id,
          senderId: messages.senderId,
          conversationId: messages.conversationId,
        })
        .from(messages)
        .innerJoin(
          conversationParticipants,
          and(
            eq(conversationParticipants.conversationId, messages.conversationId),
            eq(conversationParticipants.userId, session.user.id)
          )
        )
        .where(and(eq(messages.id, targetId), isNull(messages.deletedAt)))
        .for("share", { of: messages })
        .limit(1);

      if (!target) return { ok: false as const, error: "Message not found." };
      if (target.senderId === session.user.id) {
        return {
          ok: false as const,
          error: "You cannot report your own message.",
        };
      }
      canonicalTargetId = target.id;
    } else {
      if (targetId === session.user.id) {
        return { ok: false as const, error: "You cannot report yourself." };
      }
      const [target] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, targetId))
        .limit(1);

      if (!target) return { ok: false as const, error: "User not found." };
      canonicalTargetId = target.id;
    }

    await tx.insert(reports).values({
      targetType,
      targetId: canonicalTargetId,
      reporterId: session.user.id,
      reason,
      details,
      status: "open",
    });

    return { ok: true as const };
  }).catch((err: unknown) => {
    const topCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    const cause =
      typeof err === "object" && err !== null && "cause" in err
        ? (err as { cause?: unknown }).cause
        : null;
    const causeCode =
      typeof cause === "object" && cause !== null && "code" in cause
        ? String((cause as { code?: unknown }).code)
        : "";
    if (topCode === "23505" || causeCode === "23505") {
      return {
        ok: false as const,
        error: "You already have an open report for this item.",
      };
    }
    return {
      ok: false as const,
      error: "Could not submit report. Please try again.",
    };
  });

  if (!insertOutcome.ok) {
    return insertOutcome;
  }

  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function moderatePostAction(
  input: ModerateContentInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  const parsed = moderateContentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid moderation request." };
  }

  const { id, decision, expectedStatus, note } = parsed.data;
  const nextStatus = decision === "hide" ? "hidden" : "published";
  const auditAction =
    decision === "approve"
      ? "post_approved"
      : decision === "hide"
        ? "post_hidden"
        : "post_restored";

  const result = await db.transaction(async (tx) => {
    const actorCheck = await verifyModeratorActorInTx(tx, session.user.id);
    if (!actorCheck.ok) return actorCheck;

    const postConditions = [eq(posts.id, id), isNull(posts.deletedAt)];
    if (decision === "approve") {
      postConditions.push(eq(posts.status, "pending"));
    } else if (decision === "restore") {
      postConditions.push(eq(posts.status, "hidden"));
    } else if (decision === "hide" && expectedStatus) {
      postConditions.push(eq(posts.status, expectedStatus));
    }

    const [updated] = await tx
      .update(posts)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(and(...postConditions))
      .returning({ id: posts.id });

    if (!updated) {
      return {
        ok: false as const,
        error:
          decision === "approve"
            ? "Post is no longer pending approval."
            : decision === "restore"
              ? "Post is no longer hidden."
              : expectedStatus
                ? "Post status changed; please reload and try again."
                : "Post not found.",
      };
    }

    if (decision === "hide") {
      await tx
        .update(reports)
        .set({
          status: "resolved",
          resolvedById: session.user.id,
          resolutionNote: note ?? "Post hidden by moderator.",
          resolvedAt: new Date(),
        })
        .where(
          and(
            eq(reports.targetType, "post"),
            eq(reports.targetId, updated.id),
            eq(reports.status, "open")
          )
        );
    }

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: auditAction,
      targetType: "post",
      targetId: updated.id,
      reason: note,
      metadata: { nextStatus },
    });

    return { ok: true as const, postId: updated.id };
  });

  if (!result.ok) return result;

  revalidatePath("/");
  revalidatePath(`/posts/${result.postId}`);
  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function moderateCommentAction(
  input: ModerateContentInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  const parsed = moderateContentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid moderation request." };
  }

  const { id, decision, expectedStatus, note } = parsed.data;
  const nextStatus = decision === "hide" ? "hidden" : "published";
  const auditAction =
    decision === "approve"
      ? "comment_approved"
      : decision === "hide"
        ? "comment_hidden"
        : "comment_restored";

  const result = await db.transaction(async (tx) => {
    const actorCheck = await verifyModeratorActorInTx(tx, session.user.id);
    if (!actorCheck.ok) return actorCheck;

    const commentConditions = [eq(comments.id, id), isNull(comments.deletedAt)];
    if (decision === "approve") {
      commentConditions.push(eq(comments.status, "pending"));
    } else if (decision === "restore") {
      commentConditions.push(eq(comments.status, "hidden"));
    } else if (decision === "hide" && expectedStatus) {
      commentConditions.push(eq(comments.status, expectedStatus));
    }

    const [updated] = await tx
      .update(comments)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(and(...commentConditions))
      .returning({ id: comments.id, postId: comments.postId });

    if (!updated) {
      return {
        ok: false as const,
        error:
          decision === "approve"
            ? "Comment is no longer pending approval."
            : decision === "restore"
              ? "Comment is no longer hidden."
              : expectedStatus
                ? "Comment status changed; please reload and try again."
                : "Comment not found.",
      };
    }

    if (decision === "hide") {
      await tx
        .update(reports)
        .set({
          status: "resolved",
          resolvedById: session.user.id,
          resolutionNote: note ?? "Comment hidden by moderator.",
          resolvedAt: new Date(),
        })
        .where(
          and(
            eq(reports.targetType, "comment"),
            eq(reports.targetId, updated.id),
            eq(reports.status, "open")
          )
        );
    }

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: auditAction,
      targetType: "comment",
      targetId: updated.id,
      reason: note,
      metadata: { nextStatus, postId: updated.postId },
    });

    return { ok: true as const, postId: updated.postId };
  });

  if (!result.ok) return result;

  revalidatePath(`/posts/${result.postId}`);
  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true, postId: result.postId };
}

export async function resolveReportAction(
  input: ResolveReportInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  const parsed = resolveReportSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid report resolution request." };
  }

  const { reportId, decision, resolutionNote } = parsed.data;

  const result = await db.transaction(async (tx) => {
    const actorCheck = await verifyModeratorActorInTx(tx, session.user.id);
    if (!actorCheck.ok) return actorCheck;

    const [updated] = await tx
      .update(reports)
      .set({
        status: decision,
        resolvedById: session.user.id,
        resolutionNote,
        resolvedAt: new Date(),
      })
      .where(and(eq(reports.id, reportId), eq(reports.status, "open")))
      .returning({
        id: reports.id,
        targetType: reports.targetType,
        targetId: reports.targetId,
      });

    if (!updated) {
      return { ok: false as const, error: "Open report not found." };
    }

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: decision === "resolved" ? "report_resolved" : "report_dismissed",
      targetType: "report",
      targetId: updated.id,
      reason: resolutionNote,
      metadata: {
        reportTargetType: updated.targetType,
        reportTargetId: updated.targetId,
      },
    });

    return { ok: true as const };
  });

  if (!result.ok) return result;

  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function banUserAction(
  input: BanUserInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  const parsed = banUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid ban parameters.",
    };
  }

  const { userId, reason, durationDays, expectedBanned, expectedBanExpires } =
    parsed.data;
  const banExpires =
    durationDays === "permanent"
      ? null
      : new Date(Date.now() + Number(durationDays) * 24 * 60 * 60 * 1000);

  const result = await db.transaction(async (tx) => {
    const locked = await lockActorAndTargetUsersInTx(tx, {
      actorId: session.user.id,
      targetUserId: userId,
    });
    if (!locked.ok) return locked;
    const { actor, targetUser } = locked;

    if (
      !canBanTarget({
        actorRole: actor.role,
        actorId: actor.id,
        targetRole: targetUser.role,
        targetId: targetUser.id,
      })
    ) {
      return {
        ok: false as const,
        error: "You do not have permission to ban this account.",
      };
    }

    if (isActivelyBanned(targetUser)) {
      return {
        ok: false as const,
        error:
          "This account is already actively suspended. Unban it first before issuing a new suspension.",
      };
    }

    const actualExpires = targetUser.banExpires
      ? targetUser.banExpires.toISOString()
      : null;
    if (
      (expectedBanned !== undefined && targetUser.banned !== expectedBanned) ||
      (expectedBanExpires !== undefined && actualExpires !== expectedBanExpires)
    ) {
      return {
        ok: false as const,
        error:
          "Account suspension state changed; please reload and try again.",
      };
    }

    const [updatedUser] = await tx
      .update(user)
      .set({
        banned: true,
        banReason: reason,
        banExpires,
        updatedAt: new Date(),
      })
      .where(
        and(eq(user.id, targetUser.id), eq(user.role, targetUser.role))
      )
      .returning({ id: user.id });

    if (!updatedUser) {
      return {
        ok: false as const,
        error: "Account role changed; please retry.",
      };
    }

    await tx
      .delete(sessionTable)
      .where(eq(sessionTable.userId, targetUser.id));

    await tx
      .update(reports)
      .set({
        status: "resolved",
        resolvedById: session.user.id,
        resolutionNote: `User banned: ${reason}`,
        resolvedAt: new Date(),
      })
      .where(
        and(
          eq(reports.targetType, "user"),
          eq(reports.targetId, targetUser.id),
          eq(reports.status, "open")
        )
      );

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: "user_banned",
      targetType: "user",
      targetId: targetUser.id,
      reason,
      metadata: {
        durationDays,
        banExpires: banExpires ? banExpires.toISOString() : null,
      },
    });

    return { ok: true as const };
  });

  if (!result.ok) return result;

  revalidatePath("/");
  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function unbanUserAction(
  input: UnbanUserInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    return { ok: false, error: "Moderator access is required." };
  }

  const parsed = unbanUserSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid unban request." };
  }

  const {
    userId,
    note,
    expectedBanReason,
    expectedBanExpires,
    expectedSuspensionId,
  } = parsed.data;

  const result = await db.transaction(async (tx) => {
    const locked = await lockActorAndTargetUsersInTx(tx, {
      actorId: session.user.id,
      targetUserId: userId,
    });
    if (!locked.ok) return locked;
    const { actor, targetUser } = locked;

    if (
      !canBanTarget({
        actorRole: actor.role,
        actorId: actor.id,
        targetRole: targetUser.role,
        targetId: targetUser.id,
      })
    ) {
      return {
        ok: false as const,
        error: "You do not have permission to unban this account.",
      };
    }

    if (!targetUser.banned) {
      return {
        ok: false as const,
        error: "Account is no longer banned.",
      };
    }

    const actualExpires = targetUser.banExpires
      ? targetUser.banExpires.toISOString()
      : null;
    if (
      (expectedBanReason !== undefined &&
        (targetUser.banReason ?? null) !== expectedBanReason) ||
      (expectedBanExpires !== undefined && actualExpires !== expectedBanExpires)
    ) {
      return {
        ok: false as const,
        error:
          "Suspension details changed; please reload before unbanning.",
      };
    }

    if (expectedSuspensionId !== undefined) {
      const [latestBanLog] = await tx
        .select({ id: moderationLogs.id })
        .from(moderationLogs)
        .where(
          and(
            eq(moderationLogs.targetType, "user"),
            eq(moderationLogs.targetId, targetUser.id),
            eq(moderationLogs.action, "user_banned")
          )
        )
        .orderBy(desc(moderationLogs.createdAt), desc(moderationLogs.id))
        .limit(1);

      if ((latestBanLog?.id ?? null) !== expectedSuspensionId) {
        return {
          ok: false as const,
          error:
            "Suspension details changed; please reload before unbanning.",
        };
      }
    }

    const [updatedUser] = await tx
      .update(user)
      .set({
        banned: false,
        banReason: null,
        banExpires: null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(user.id, targetUser.id), eq(user.role, targetUser.role))
      )
      .returning({ id: user.id });

    if (!updatedUser) {
      return {
        ok: false as const,
        error: "Account role changed; please retry.",
      };
    }

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: "user_unbanned",
      targetType: "user",
      targetId: targetUser.id,
      reason: note,
      metadata: {},
    });

    return { ok: true as const };
  });

  if (!result.ok) return result;

  revalidatePath("/");
  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changeUserRoleAction(
  input: ChangeUserRoleInput
): Promise<ModerationActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "Unauthorized." };
  if (isActivelyBanned(session.user) || !isAdmin(session.user.role)) {
    return { ok: false, error: "Admin access is required to change roles." };
  }

  const parsed = changeUserRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid role change request." };
  }

  const { userId, role } = parsed.data;
  if (userId === session.user.id) {
    return { ok: false, error: "You cannot change your own role." };
  }

  const result = await db.transaction(async (tx) => {
    const locked = await lockActorAndTargetUsersInTx(tx, {
      actorId: session.user.id,
      targetUserId: userId,
      requireAdmin: true,
    });
    if (!locked.ok) return locked;
    const { targetUser } = locked;

    if (targetUser.role === role) {
      return { ok: true as const, changed: false };
    }

    await tx
      .update(user)
      .set({ role, updatedAt: new Date() })
      .where(eq(user.id, targetUser.id));

    await tx.insert(moderationLogs).values({
      actorId: session.user.id,
      action: "role_changed",
      targetType: "user",
      targetId: targetUser.id,
      reason: null,
      metadata: {
        previousRole: targetUser.role,
        nextRole: role,
      },
    });

    return { ok: true as const, changed: true };
  });

  if (!result.ok) return result;
  if (!result.changed) return { ok: true };

  revalidatePath("/moderation");
  revalidatePath("/", "layout");
  return { ok: true };
}

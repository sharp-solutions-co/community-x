"use server";

import { and, count, eq, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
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
import { auth } from "@/lib/auth";
import { verifyMediaReceipt, type MediaUploadReceiptPayload } from "@/lib/media-receipt";
import {
  canPublishOfficialPost,
  isActivelyBanned,
  isModeratorOrAdmin,
} from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  type CreateCommentFormInput,
  createCommentSchema,
  type CreatePostFormInput,
  createPostSchema,
} from "./schemas";

export type CreatePostResult =
  | { ok: true; postId: string; status: "published" | "pending" }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type ToggleLikeResult =
  | { ok: true; liked: boolean; likeCount: number }
  | { ok: false; error: string };

export type CreateCommentResult =
  | { ok: true; commentId: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type DeleteCommentResult =
  | { ok: true }
  | { ok: false; error: string };

const officialOnlyTypes = new Set(["event", "news", "newborn", "obituary"]);

export async function createPostAction(
  input: CreatePostFormInput
): Promise<CreatePostResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { ok: false, error: "You must be signed in to publish a post." };
  }

  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const data = parsed.data;

  if (
    officialOnlyTypes.has(data.type) &&
    !canPublishOfficialPost(session.user.role)
  ) {
    return {
      ok: false,
      error:
        "Only admins and moderators can publish events, news, or life event announcements.",
    };
  }

  const verifiedAttachments: MediaUploadReceiptPayload[] = [];
  const seenKeys = new Set<string>();
  for (const token of data.attachmentReceipts) {
    const verified = verifyMediaReceipt(token, {
      uploaderId: session.user.id,
      scope: "post",
    });
    if (!verified || seenKeys.has(verified.key)) {
      return {
        ok: false,
        error: "One or more uploaded attachments expired or are invalid. Please re-upload.",
      };
    }
    seenKeys.add(verified.key);
    verifiedAttachments.push(verified);
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [actor] = await tx
        .select({
          role: user.role,
          banned: user.banned,
          banExpires: user.banExpires,
        })
        .from(user)
        .where(eq(user.id, session.user.id))
        .for("share")
        .limit(1);

      if (!actor || isActivelyBanned(actor)) {
        return {
          ok: false as const,
          error: "Your account is currently suspended.",
        };
      }

      if (
        officialOnlyTypes.has(data.type) &&
        !canPublishOfficialPost(actor.role)
      ) {
        return {
          ok: false as const,
          error:
            "Only admins and moderators can publish events, news, or life event announcements.",
        };
      }

      const resolvedStatus: "published" | "pending" =
        data.type === "matrimonial" && !isModeratorOrAdmin(actor.role)
          ? "pending"
          : "published";

      const [inserted] = await tx
        .insert(posts)
        .values({
          authorId: session.user.id,
          type: data.type,
          status: resolvedStatus,
          title: data.title,
          body: data.body,
          externalUrl: data.externalUrl,
        })
        .returning({ id: posts.id });

      if (verifiedAttachments.length > 0) {
        await tx.insert(postAttachments).values(
          verifiedAttachments.map((att, index) => ({
            postId: inserted.id,
            uploaderId: session.user.id,
            kind: att.kind,
            storageKey: att.key,
            originalName: att.originalName,
            mimeType: att.mimeType,
            byteSize: att.byteSize,
            width: att.width,
            height: att.height,
            sortOrder: index,
          }))
        );
      }

      if (data.type === "job") {
        await tx.insert(jobPosts).values({
          postId: inserted.id,
          intent: data.intent,
          companyOrPerson: data.companyOrPerson,
          location: data.location,
          workMode: data.workMode,
          employmentType: data.employmentType,
          compensation: data.compensation,
          contactNote: data.contactNote,
        });
      } else if (data.type === "event") {
        await tx.insert(eventNewsPosts).values({
          postId: inserted.id,
          startsAt: new Date(data.startsAt),
          endsAt: data.endsAt ? new Date(data.endsAt) : null,
          venue: data.venue,
          externalUrl: data.externalUrl,
          isPinned: data.isPinned,
        });
      } else if (data.type === "news") {
        await tx.insert(eventNewsPosts).values({
          postId: inserted.id,
          externalUrl: data.externalUrl,
          isPinned: data.isPinned,
        });
      } else if (data.type === "matrimonial") {
        await tx.insert(matrimonialPosts).values({
          postId: inserted.id,
          lookingFor: data.lookingFor,
          postedFor: data.postedFor,
          age: data.age,
          maritalStatus: data.maritalStatus,
          city: data.city,
          education: data.education,
          occupation: data.occupation,
          preferences: data.preferences,
          adultConsentConfirmed: data.adultConsentConfirmed,
        });
      } else if (data.type === "newborn" || data.type === "obituary") {
        await tx.insert(lifeEvents).values({
          postId: inserted.id,
          honoreeName: data.honoreeName,
          familyName: data.familyName,
          eventDate: data.eventDate,
          location: data.location,
          memorialDetails:
            data.type === "obituary" ? data.memorialDetails : null,
        });
      }

      return {
        ok: true as const,
        postId: inserted.id,
        status: resolvedStatus,
      };
    });

    if (!outcome.ok) {
      return outcome;
    }

    revalidatePath("/");
    revalidatePath("/moderation");
    revalidatePath("/", "layout");
    return { ok: true, postId: outcome.postId, status: outcome.status };
  } catch {
    return {
      ok: false,
      error: "Could not publish your post. Please try again.",
    };
  }
}

export async function togglePostLikeAction(
  postId: string
): Promise<ToggleLikeResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { ok: false, error: "Sign in to like posts." };
  }

  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const limit = await consumeRateLimit(
    `post:like:${session.user.id}`,
    60,
    60 * 1000
  );
  if (!limit.allowed) {
    return { ok: false, error: "Too many requests. Please slow down." };
  }

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      postId
    );
  if (!isUuid) {
    return { ok: false, error: "Post not found." };
  }

  const activeAuthorCondition = or(
    eq(user.banned, false),
    and(
      eq(user.banned, true),
      sql`${user.banExpires} IS NOT NULL AND ${user.banExpires} < NOW()`
    )
  );

  const result = await db.transaction(async (tx) => {
    const target = await tx
      .select({ id: posts.id })
      .from(posts)
      .innerJoin(user, eq(posts.authorId, user.id))
      .where(
        and(
          eq(posts.id, postId),
          eq(posts.status, "published"),
          isNull(posts.deletedAt),
          activeAuthorCondition
        )
      )
      .for("update", { of: posts })
      .limit(1);

    if (target.length === 0) {
      return null;
    }

    const deleted = await tx
      .delete(postLikes)
      .where(
        and(eq(postLikes.postId, postId), eq(postLikes.userId, session.user.id))
      )
      .returning({ postId: postLikes.postId });

    let liked = false;
    if (deleted.length === 0) {
      await tx
        .insert(postLikes)
        .values({ postId, userId: session.user.id })
        .onConflictDoNothing();
      liked = true;
    }

    const [countRow] = await tx
      .select({ value: count() })
      .from(postLikes)
      .where(eq(postLikes.postId, postId));

    return {
      liked,
      likeCount: Number(countRow?.value ?? 0),
    };
  });

  if (!result) {
    return { ok: false, error: "Post not found." };
  }

  revalidatePath(`/posts/${postId}`);
  return { ok: true, liked: result.liked, likeCount: result.likeCount };
}

export async function createCommentAction(
  input: CreateCommentFormInput
): Promise<CreateCommentResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { ok: false, error: "You must be signed in to comment." };
  }

  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const limit = await consumeRateLimit(
    `comment:create:${session.user.id}`,
    20,
    5 * 60 * 1000
  );
  if (!limit.allowed) {
    return {
      ok: false,
      error: "You are commenting too fast. Please wait a moment.",
    };
  }

  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error: "Please check your comment.",
      fieldErrors,
    };
  }

  const data = parsed.data;

  const target = await db
    .select({ id: posts.id })
    .from(posts)
    .innerJoin(user, eq(posts.authorId, user.id))
    .where(
      and(
        eq(posts.id, data.postId),
        eq(posts.status, "published"),
        isNull(posts.deletedAt),
        or(
          eq(user.banned, false),
          and(
            eq(user.banned, true),
            sql`${user.banExpires} IS NOT NULL AND ${user.banExpires} < NOW()`
          )
        )
      )
    )
    .limit(1);

  if (target.length === 0) {
    return { ok: false, error: "Post not found." };
  }

  let verifiedImage: MediaUploadReceiptPayload | null = null;
  if (data.imageReceipt) {
    verifiedImage = verifyMediaReceipt(data.imageReceipt, {
      uploaderId: session.user.id,
      scope: "comment",
    });
    if (!verifiedImage || verifiedImage.kind !== "image") {
      return {
        ok: false,
        error: "Uploaded image expired or is invalid. Please re-upload.",
      };
    }
  }

  try {
    const [inserted] = await db
      .insert(comments)
      .values({
        postId: data.postId,
        authorId: session.user.id,
        body: data.body,
        externalUrl: data.externalUrl,
        imageStorageKey: verifiedImage?.key ?? null,
        imageMimeType: verifiedImage?.mimeType ?? null,
        imageByteSize: verifiedImage?.byteSize ?? null,
        imageWidth: verifiedImage?.width ?? null,
        imageHeight: verifiedImage?.height ?? null,
        status: "published",
      })
      .returning({ id: comments.id });

    revalidatePath(`/posts/${data.postId}`);
    revalidatePath("/");

    return { ok: true, commentId: inserted.id };
  } catch {
    return { ok: false, error: "Could not post your comment. Please try again." };
  }
}

export async function deleteCommentAction(
  commentId: string
): Promise<DeleteCommentResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { ok: false, error: "Unauthorized" };
  }

  if (isActivelyBanned(session.user)) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      commentId
    );
  if (!isUuid) {
    return { ok: false, error: "Comment not found." };
  }

  const rows = await db
    .select({
      id: comments.id,
      postId: comments.postId,
      authorId: comments.authorId,
    })
    .from(comments)
    .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)))
    .limit(1);

  if (rows.length === 0) {
    return { ok: false, error: "Comment not found." };
  }

  const target = rows[0];
  const canDelete =
    target.authorId === session.user.id ||
    canPublishOfficialPost(session.user.role);

  if (!canDelete) {
    return { ok: false, error: "You cannot delete this comment." };
  }

  await db
    .update(comments)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(comments.id, commentId));

  revalidatePath(`/posts/${target.postId}`);
  revalidatePath("/");

  return { ok: true };
}

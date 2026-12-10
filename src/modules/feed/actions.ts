"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  eventNewsPosts,
  jobPosts,
  lifeEvents,
  matrimonialPosts,
  posts,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { canPublishOfficialPost } from "@/lib/permissions";
import { type CreatePostInput, createPostSchema } from "./schemas";

export type CreatePostResult =
  | { ok: true; postId: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const officialOnlyTypes = new Set(["event", "news", "newborn", "obituary"]);

export async function createPostAction(
  input: CreatePostInput
): Promise<CreatePostResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { ok: false, error: "You must be signed in to publish a post." };
  }

  if (session.user.banned) {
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
      error: "Only admins and moderators can publish events, news, or life event announcements.",
    };
  }

  const postId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(posts)
      .values({
        authorId: session.user.id,
        type: data.type,
        status: "published",
        title: data.title,
        body: data.body,
      })
      .returning({ id: posts.id });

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
    } else {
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

    return inserted.id;
  });

  revalidatePath("/");
  return { ok: true, postId };
}

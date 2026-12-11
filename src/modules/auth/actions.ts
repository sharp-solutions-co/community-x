"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { buildAvatarStorageKey, buildAvatarUrl, parseAvatarStorageKey, parseAvatarUrl } from "@/lib/avatar-utils";
import { verifyMediaReceipt } from "@/lib/media-receipt";
import { isActivelyBanned } from "@/lib/permissions";
import { phoneToPlaceholderEmail } from "@/lib/phone";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";
import { deleteMediaObject } from "@/lib/storage";
import { getSafeReturnPath } from "@/lib/url";
import { registerSchema, updateAccountSchema } from "./schemas";

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  success?: string;
  savedAt?: number;
  savedPhoneVisibility?: "public" | "private";
  redirectTo?: string;
};

export async function registerWithPhoneAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const raw = {
    name: formData.get("name"),
    phoneNumber: formData.get("phoneNumber"),
    password: formData.get("password"),
    phoneVisibility: formData.get("phoneVisibility") === "public" ? "public" : "private",
  };

  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      error: "Please check the highlighted fields.",
      fieldErrors,
    };
  }

  const { name, phoneNumber, password, phoneVisibility } = parsed.data;
  const requestHeaders = await headers();
  const clientIp = extractClientIp(requestHeaders);

  const windowMs = 10 * 60 * 1000;
  try {
    const ipKey = clientIp ? `register:ip:${clientIp}` : "register:ip:unknown";
    const ipMax = clientIp ? 10 : 20;
    const ipLimit = await consumeRateLimit(ipKey, ipMax, windowMs);
    if (!ipLimit.allowed) {
      return {
        error: `Too many registration attempts. Please try again in ${ipLimit.retryAfterSeconds} seconds.`,
      };
    }

    const phoneLimit = await consumeRateLimit(`register:phone:${phoneNumber}`, 5, windowMs);
    if (!phoneLimit.allowed) {
      return {
        error: `Too many registration attempts for this number. Please try again in ${phoneLimit.retryAfterSeconds} seconds.`,
      };
    }
  } catch {
    return { error: "Could not verify rate limit. Please try again." };
  }

  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.phoneNumber, phoneNumber))
    .limit(1)
    .catch(() => null);

  if (existing === null) {
    return { error: "Could not verify phone number availability. Please try again." };
  }

  if (existing.length > 0) {
    return {
      error: "An account with this phone number already exists.",
      fieldErrors: {
        phoneNumber: "This phone number is already registered.",
      },
    };
  }

  try {
    await auth.api.signUpEmail({
      body: {
        name,
        email: phoneToPlaceholderEmail(phoneNumber),
        password,
        phoneVisibility,
      },
      headers: requestHeaders,
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : "";
    const cause = err instanceof Error && "cause" in err ? err.cause : null;
    const causeCode =
      cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
    const causeMessage = cause instanceof Error ? cause.message : "";
    const combined = `${rawMessage} ${causeMessage}`.toLowerCase();
    if (
      causeCode === "23505" ||
      combined.includes("unique") ||
      combined.includes("duplicate") ||
      combined.includes("already exists")
    ) {
      return {
        error: "An account with this phone number already exists.",
        fieldErrors: {
          phoneNumber: "This phone number is already registered.",
        },
      };
    }
    return { error: "Could not create your account. Please try again." };
  }

  const nextPath = getSafeReturnPath(
    typeof formData.get("next") === "string"
      ? (formData.get("next") as string)
      : null
  );
  return { redirectTo: nextPath ?? "/account" };
}

export async function updateAccountAction(
  prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    return {
      error: "Could not verify your session. Please try again.",
      savedPhoneVisibility: prevState.savedPhoneVisibility,
    };
  }

  if (!session) {
    return {
      error: "You must be signed in to update your account.",
      savedPhoneVisibility: prevState.savedPhoneVisibility,
    };
  }

  const raw = {
    name: formData.get("name"),
    phoneVisibility: formData.get("phoneVisibility") === "public" ? "public" : "private",
  };

  const parsed = updateAccountSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      error: "Please check the highlighted fields.",
      fieldErrors,
      savedPhoneVisibility: prevState.savedPhoneVisibility,
    };
  }

  const visibilityChanged = formData.get("visibilityChanged") === "true";

  try {
    const [updated] = await db
      .update(user)
      .set({
        name: parsed.data.name,
        ...(visibilityChanged ? { phoneVisibility: parsed.data.phoneVisibility } : {}),
        updatedAt: new Date(),
      })
      .where(eq(user.id, session.user.id))
      .returning({ id: user.id, phoneVisibility: user.phoneVisibility });

    if (!updated) {
      return {
        error: "Account record could not be found.",
        savedPhoneVisibility: prevState.savedPhoneVisibility,
      };
    }

    revalidatePath("/account");
    revalidatePath("/", "layout");

    return {
      success: "Account preferences saved.",
      savedAt: Date.now(),
      savedPhoneVisibility: updated.phoneVisibility,
    };
  } catch {
    return {
      error: "Could not save your account preferences. Please try again.",
      savedPhoneVisibility: prevState.savedPhoneVisibility,
    };
  }
}

export async function updateAvatarAction(receiptToken: string): Promise<{
  error?: string;
  image?: string;
}> {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    return { error: "Could not verify your session. Please try again." };
  }

  if (!session) {
    return { error: "You must be signed in to update your profile photo." };
  }

  if (isActivelyBanned(session.user)) {
    return { error: "Suspended accounts cannot update their profile photo." };
  }

  const verified = verifyMediaReceipt(receiptToken, {
    uploaderId: session.user.id,
    scope: "avatar",
  });
  if (!verified) {
    return { error: "Invalid or expired upload receipt. Please upload again." };
  }

  const parsedKey = parseAvatarStorageKey(verified.key);
  if (!parsedKey || parsedKey.userId !== session.user.id) {
    return { error: "Invalid avatar upload key." };
  }

  const nextImage = buildAvatarUrl(session.user.id, parsedKey.versionUuid);

  try {
    const [existing] = await db
      .select({ image: user.image })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);

    await db
      .update(user)
      .set({
        image: nextImage,
        updatedAt: new Date(),
      })
      .where(eq(user.id, session.user.id));

    const prevParsed = parseAvatarUrl(existing?.image);
    if (
      prevParsed &&
      prevParsed.userId === session.user.id &&
      prevParsed.versionUuid !== parsedKey.versionUuid
    ) {
      await deleteMediaObject(
        buildAvatarStorageKey(prevParsed.userId, prevParsed.versionUuid)
      ).catch(() => undefined);
    }

    revalidatePath("/account");
    revalidatePath("/", "layout");

    return { image: nextImage };
  } catch {
    await deleteMediaObject(verified.key).catch(() => undefined);
    return { error: "Could not save your profile photo. Please try again." };
  }
}

export async function removeAvatarAction(): Promise<{
  error?: string;
  success?: boolean;
}> {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch {
    return { error: "Could not verify your session. Please try again." };
  }

  if (!session) {
    return { error: "You must be signed in to remove your profile photo." };
  }

  if (isActivelyBanned(session.user)) {
    return { error: "Suspended accounts cannot modify their profile photo." };
  }

  try {
    const [existing] = await db
      .select({ image: user.image })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);

    await db
      .update(user)
      .set({
        image: null,
        updatedAt: new Date(),
      })
      .where(eq(user.id, session.user.id));

    const prevParsed = parseAvatarUrl(existing?.image);
    if (prevParsed && prevParsed.userId === session.user.id) {
      await deleteMediaObject(
        buildAvatarStorageKey(prevParsed.userId, prevParsed.versionUuid)
      ).catch(() => undefined);
    }

    revalidatePath("/account");
    revalidatePath("/", "layout");

    return { success: true };
  } catch {
    return { error: "Could not remove your profile photo. Please try again." };
  }
}

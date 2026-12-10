"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { phoneToPlaceholderEmail } from "@/lib/phone";
import { registerSchema, updateAccountSchema } from "./schemas";

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  success?: string;
  savedAt?: number;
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

  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.phoneNumber, phoneNumber))
    .limit(1);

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
      headers: await headers(),
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : "";
    const lower = rawMessage.toLowerCase();
    if (
      lower.includes("unique") ||
      lower.includes("duplicate") ||
      lower.includes("already exists")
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

  redirect("/account");
}

export async function updateAccountAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return { error: "You must be signed in to update your account." };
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
    };
  }

  await db
    .update(user)
    .set({
      name: parsed.data.name,
      phoneVisibility: parsed.data.phoneVisibility,
      updatedAt: new Date(),
    })
    .where(eq(user.id, session.user.id));

  revalidatePath("/account");
  revalidatePath("/");

  return { success: "Account preferences saved.", savedAt: Date.now() };
}

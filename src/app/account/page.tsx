import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountSettingsForm } from "@/components/auth/account-settings-form";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getPendingTrustedContactRequestCount,
  getTrustedContactsList,
} from "@/modules/contacts/queries";

export const metadata: Metadata = {
  title: "Account",
};

async function AccountContent() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      phoneNumber: user.phoneNumber,
      phoneNumberVerified: user.phoneNumberVerified,
      phoneVisibility: user.phoneVisibility,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (rows.length === 0) {
    redirect("/login");
  }

  const profile = rows[0];
  const isBanned = isActivelyBanned(session.user);
  const initialImage = !isBanned ? profile.image : null;

  const [contacts, pendingContactsCount] = !isBanned
    ? await Promise.all([
        getTrustedContactsList(profile.id),
        getPendingTrustedContactRequestCount(profile.id),
      ])
    : [[], 0];

  return (
    <AccountSettingsForm
      key={profile.id}
      userId={profile.id}
      initialName={profile.name}
      initialImage={initialImage}
      phoneNumber={profile.phoneNumber}
      phoneNumberVerified={profile.phoneNumberVerified}
      initialPhoneVisibility={profile.phoneVisibility}
      role={profile.role}
      contactsCount={contacts.length}
      pendingContactsCount={pendingContactsCount}
    />
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-4 pb-24 sm:gap-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Account"
        description="Manage your profile photo, display name, phone privacy, and appearance."
      />
      <Suspense fallback={<Skeleton className="h-120 w-full rounded-2xl" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

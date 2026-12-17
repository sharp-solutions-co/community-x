import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountSettingsForm } from "@/components/auth/account-settings-form";
import { ContactsWorkspace } from "@/components/contacts/contacts-workspace";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getTrustedContactRequests,
  getTrustedContactsList,
} from "@/modules/contacts/queries";

export const metadata: Metadata = {
  title: "Account",
};

async function AccountContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tab?: string }>;
}) {
  const [searchParams, session] = await Promise.all([
    searchParamsPromise,
    auth.api.getSession({
      headers: await headers(),
    }),
  ]);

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
  const initialContactsTab =
    searchParams.tab === "requests" ? "requests" : "contacts";

  const [contacts, requests] = !isBanned
    ? await Promise.all([
        getTrustedContactsList(profile.id),
        getTrustedContactRequests(profile.id),
      ])
    : [[], { incoming: [], outgoing: [] }];

  return (
    <div className="flex flex-col gap-8">
      <AccountSettingsForm
        key={profile.id}
        userId={profile.id}
        initialName={profile.name}
        initialImage={initialImage}
        phoneNumber={profile.phoneNumber}
        phoneNumberVerified={profile.phoneNumberVerified}
        initialPhoneVisibility={profile.phoneVisibility}
        role={profile.role}
      />

      {!isBanned && (
        <section
          id="trusted-contacts"
          aria-labelledby="trusted-contacts-heading"
          className="flex flex-col gap-4 border-t border-border/60 pt-6"
        >
          <div className="flex flex-col gap-1">
            <h2
              id="trusted-contacts-heading"
              className="font-heading text-lg font-semibold tracking-tight text-foreground"
            >
              Trusted contacts
            </h2>
            <p className="text-sm text-muted-foreground">
              Optional connections who can see your private phone number and
              message you directly.
            </p>
          </div>
          <ContactsWorkspace
            key={`${profile.id}:contacts`}
            contacts={contacts}
            requests={requests}
            initialTab={initialContactsTab}
            isBanned={isBanned}
          />
        </section>
      )}
    </div>
  );
}

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-4 pb-24 sm:gap-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Account"
        description="Manage your profile photo, display name, phone privacy, and trusted contacts."
      />
      <Suspense fallback={<Skeleton className="h-120 w-full rounded-2xl" />}>
        <AccountContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

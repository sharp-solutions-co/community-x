import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ContactsWorkspace } from "@/components/contacts/contacts-workspace";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getTrustedContactRequests,
  getTrustedContactsList,
} from "@/modules/contacts/queries";

export const metadata: Metadata = {
  title: "Trusted Contacts",
};

async function ContactsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tab?: string }>;
}) {
  const [searchParams, session] = await Promise.all([
    searchParamsPromise,
    auth.api.getSession({ headers: await headers() }),
  ]);

  if (!session) {
    redirect("/login");
  }

  const isBanned = isActivelyBanned(session.user);
  const initialTab =
    searchParams.tab === "requests" ? "requests" : "contacts";

  const [contacts, requests] = await Promise.all([
    getTrustedContactsList(session.user.id),
    getTrustedContactRequests(session.user.id),
  ]);

  return (
    <ContactsWorkspace
      key={session.user.id}
      contacts={contacts}
      requests={requests}
      initialTab={initialTab}
      isBanned={isBanned}
    />
  );
}

export default function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-4 pb-24 sm:px-6 sm:py-8">
      <PageHeader
        title="Trusted Contacts"
        description="Optional connections who can see your private phone number and message you directly."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        }
      >
        <ContactsContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

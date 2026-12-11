import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountSettingsForm } from "@/components/auth/account-settings-form";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";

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
  const initialImage = !isActivelyBanned(session.user) ? profile.image : null;

  return (
    <AccountSettingsForm
      userId={profile.id}
      initialName={profile.name}
      initialImage={initialImage}
      phoneNumber={profile.phoneNumber}
      phoneNumberVerified={profile.phoneNumberVerified}
      initialPhoneVisibility={profile.phoneVisibility}
      role={profile.role}
    />
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6 sm:py-8">
      <Suspense fallback={<Skeleton className="h-120 w-full rounded-xl" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountSettingsForm } from "@/components/auth/account-settings-form";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";

async function AccountContent() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const rows = await db
    .select({
      name: user.name,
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

  return (
    <AccountSettingsForm
      initialName={profile.name}
      phoneNumber={profile.phoneNumber}
      phoneNumberVerified={profile.phoneNumberVerified}
      initialPhoneVisibility={profile.phoneVisibility}
      role={profile.role}
    />
  );
}

export default function AccountPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-lg rounded-xl" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}

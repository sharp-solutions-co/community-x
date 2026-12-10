import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

async function RegisterContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ next?: string }>;
}) {
  const [session, sp] = await Promise.all([
    auth.api.getSession({
      headers: await headers(),
    }),
    searchParamsPromise,
  ]);
  const nextPath = getSafeReturnPath(sp.next);
  if (session) {
    redirect(nextPath ?? "/account");
  }
  return <RegisterForm nextPath={nextPath} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={<RegisterForm nextPath={null} />}>
        <RegisterContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

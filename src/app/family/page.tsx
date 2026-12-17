import { redirect } from "next/navigation";
import { Suspense } from "react";

async function FamilyRedirectContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tab?: string }>;
}) {
  const sp = await searchParamsPromise;
  if (sp.tab === "requests") {
    return redirect("/account?tab=requests#trusted-contacts");
  }
  return redirect("/account#trusted-contacts");
}

export default function FamilyRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <FamilyRedirectContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}

import { redirect } from "next/navigation";
import { Suspense } from "react";

async function ContactsRedirectContent({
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

export default function ContactsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <ContactsRedirectContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}

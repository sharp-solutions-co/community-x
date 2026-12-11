import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FamilyTreeWorkspace } from "@/components/family/family-tree-workspace";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import {
  getFamilyDirectoryPage,
  getFamilyRequests,
  getFamilyTreeGraph,
  TREE_MAX_DEPTH,
} from "@/modules/family/queries";

export const metadata: Metadata = {
  title: "Family Tree",
};

async function FamilyContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ focus?: string; depth?: string; tab?: string }>;
}) {
  const [searchParams, session] = await Promise.all([
    searchParamsPromise,
    auth.api.getSession({ headers: await headers() }),
  ]);

  if (!session) {
    redirect("/login");
  }

  const rawDepth = Number(searchParams.depth ?? "3");
  const maxDepth = Number.isFinite(rawDepth)
    ? Math.min(Math.max(Math.trunc(rawDepth), 1), TREE_MAX_DEPTH)
    : 3;

  const initialTab =
    searchParams.tab === "requests"
      ? "requests"
      : searchParams.tab === "directory"
        ? "directory"
        : "tree";

  const [graph, directory, requests] = await Promise.all([
    getFamilyTreeGraph({
      viewerId: session.user.id,
      viewerName: session.user.name,
      focalNodeId: searchParams.focus ?? null,
      maxDepth,
    }),
    getFamilyDirectoryPage({
      viewerId: session.user.id,
      viewerName: session.user.name,
    }),
    getFamilyRequests(session.user.id),
  ]);

  return (
    <FamilyTreeWorkspace
      key={session.user.id}
      graph={graph}
      initialDirectory={directory}
      requests={requests}
      currentUserId={session.user.id}
      initialTab={initialTab}
      maxTreeDepth={TREE_MAX_DEPTH}
    />
  );
}

export default function FamilyPage({
  searchParams,
}: {
  searchParams: Promise<{ focus?: string; depth?: string; tab?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Family Tree"
        description="Connect relatives across generations. Private phone numbers are shared within your approved family graph."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        }
      >
        <FamilyContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

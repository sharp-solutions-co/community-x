import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FamilyTreeWorkspace } from "@/components/family/family-tree-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import {
  getFamilyDirectoryPage,
  getFamilyRequests,
  getFamilyTreeGraph,
  TREE_MAX_DEPTH,
} from "@/modules/family/queries";

async function FamilyContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ focus?: string; depth?: string }>;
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
      graph={graph}
      initialDirectory={directory}
      requests={requests}
      currentUserId={session.user.id}
    />
  );
}

export default function FamilyPage({
  searchParams,
}: {
  searchParams: Promise<{ focus?: string; depth?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        }
      >
        <FamilyContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ModerationWorkspace } from "@/components/moderation/moderation-workspace";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import {
  MAX_MODERATION_PAGE,
  getModerationAuditLogs,
  getModerationQueues,
  getModerationUsers,
  getOpenReportsQueue,
} from "@/modules/moderation/queries";

const validTabs = new Set(["pending", "reports", "users", "audit"]);

async function ModerationContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    tab?: string;
    q?: string;
    hq?: string;
    hp?: string;
    rp?: string;
    ap?: string;
  }>;
}) {
  const [session, sp] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    searchParamsPromise,
  ]);

  if (!session) {
    redirect("/login");
  }

  if (isActivelyBanned(session.user) || !isModeratorOrAdmin(session.user.role)) {
    redirect("/");
  }

  const initialTab = sp.tab && validTabs.has(sp.tab) ? sp.tab : "pending";
  const initialSearch =
    typeof sp.q === "string" ? sp.q.replace(/\0/g, "").trim() : "";
  const initialHiddenQuery =
    typeof sp.hq === "string" ? sp.hq.replace(/\0/g, "").trim() : "";
  const parsedHp = Number(sp.hp ?? "1");
  const initialHiddenPage =
    Number.isFinite(parsedHp) && parsedHp >= 1
      ? Math.min(Math.trunc(parsedHp), MAX_MODERATION_PAGE)
      : 1;
  const parsedRp = Number(sp.rp ?? "1");
  const initialReportsPage =
    Number.isFinite(parsedRp) && parsedRp >= 1
      ? Math.min(Math.trunc(parsedRp), MAX_MODERATION_PAGE)
      : 1;
  const parsedAp = Number(sp.ap ?? "1");
  const initialAuditPage =
    Number.isFinite(parsedAp) && parsedAp >= 1
      ? Math.min(Math.trunc(parsedAp), MAX_MODERATION_PAGE)
      : 1;

  const [queues, reportsQueue, usersResult, auditQueue] = await Promise.all([
    getModerationQueues({
      hiddenQuery: initialHiddenQuery,
      hiddenPage: initialHiddenPage,
    }),
    getOpenReportsQueue({ page: initialReportsPage }),
    getModerationUsers(initialSearch, {
      id: session.user.id,
      role: session.user.role,
    }).catch((err: unknown) => {
      console.error("Failed to search moderation users:", err);
      return null;
    }),
    getModerationAuditLogs({ page: initialAuditPage }),
  ]);

  return (
    <ModerationWorkspace
      currentUserId={session.user.id}
      currentUserRole={session.user.role ?? "MODERATOR"}
      initialTab={initialTab}
      initialSearch={initialSearch}
      initialHiddenQuery={initialHiddenQuery}
      initialHiddenPage={initialHiddenPage}
      initialReportsPage={initialReportsPage}
      initialAuditPage={initialAuditPage}
      pendingPosts={queues.pendingPosts}
      pendingComments={queues.pendingComments}
      hiddenPosts={queues.hiddenPosts}
      hiddenComments={queues.hiddenComments}
      hiddenPostsTotal={queues.hiddenPostsTotal}
      hiddenCommentsTotal={queues.hiddenCommentsTotal}
      openReports={reportsQueue.items}
      openReportsTotal={reportsQueue.total}
      users={usersResult ?? []}
      userSearchError={usersResult === null}
      auditLogs={auditQueue.items}
      auditLogsTotal={auditQueue.total}
    />
  );
}

export const metadata: Metadata = {
  title: "Moderation",
};

export default function ModerationPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    hq?: string;
    hp?: string;
    rp?: string;
    ap?: string;
  }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Moderation Console"
        description="Review pending submissions, resolve community reports, manage suspensions, and inspect audit logs."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Skeleton className="h-22 rounded-2xl" />
              <Skeleton className="h-22 rounded-2xl" />
              <Skeleton className="h-22 rounded-2xl" />
              <Skeleton className="h-22 rounded-2xl" />
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        }
      >
        <ModerationContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

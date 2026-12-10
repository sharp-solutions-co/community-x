import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ModerationWorkspace } from "@/components/moderation/moderation-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import {
  getModerationAuditLogs,
  getModerationQueues,
  getModerationUsers,
  getOpenReportsQueue,
} from "@/modules/moderation/queries";

const validTabs = new Set(["pending", "reports", "users", "audit"]);

async function ModerationContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tab?: string; q?: string }>;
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
  const initialSearch = typeof sp.q === "string" ? sp.q.trim() : "";

  const [queues, openReports, users, auditLogs] = await Promise.all([
    getModerationQueues(),
    getOpenReportsQueue(),
    getModerationUsers(initialSearch),
    getModerationAuditLogs(),
  ]);

  return (
    <ModerationWorkspace
      currentUserId={session.user.id}
      currentUserRole={session.user.role ?? "MODERATOR"}
      initialTab={initialTab}
      initialSearch={initialSearch}
      pendingPosts={queues.pendingPosts}
      pendingComments={queues.pendingComments}
      hiddenPosts={queues.hiddenPosts}
      hiddenComments={queues.hiddenComments}
      openReports={openReports}
      users={users}
      auditLogs={auditLogs}
    />
  );
}

export default function ModerationPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        }
      >
        <ModerationContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}

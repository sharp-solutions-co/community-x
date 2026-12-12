import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import {
  LifeEventsSheetTrigger,
  LifeEventsSidebar,
} from "@/components/feed/life-events-sidebar";
import { LeftProfileRail } from "@/components/left-profile-rail";
import { NewMembersSheetTrigger } from "@/components/new-members";
import { Skeleton } from "@/components/ui/skeleton";
import { getShellData } from "@/lib/shell-data";
import { feedSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import {
  getFeedPage,
  getLifeEventsSidebar,
  getNewCommunityMembers,
} from "@/modules/feed/queries";

async function FeedWorkspace() {
  const shell = await getShellData();

  const [initialPage, sidebar, newMembers] = await Promise.all([
    getFeedPage({
      filter: "all",
      limit: 12,
      viewerId: shell.user?.id ?? null,
    }),
    getLifeEventsSidebar(),
    getNewCommunityMembers({
      viewerId: shell.user?.id ?? null,
      limit: 5,
    }),
  ]);

  const hasPulse =
    sidebar.newborns.length > 0 || sidebar.obituaries.length > 0;
  const hasNewMembers = newMembers.length > 0;

  const mobileQuickBar =
    hasPulse || hasNewMembers ? (
      <div
        className={cn(
          "grid divide-x divide-border overflow-hidden border-b border-border bg-card sm:rounded-lg sm:border",
          hasPulse && hasNewMembers ? "grid-cols-2 lg:grid-cols-1" : "grid-cols-1",
          hasPulse ? "xl:hidden" : "lg:hidden"
        )}
      >
        <LifeEventsSheetTrigger
          newborns={sidebar.newborns}
          obituaries={sidebar.obituaries}
        />
        <NewMembersSheetTrigger
          members={newMembers}
          viewerId={shell.user?.id ?? null}
          isBanned={shell.isBanned}
        />
      </div>
    ) : null;

  return (
    <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-start gap-0 py-0 sm:gap-5 sm:px-4 sm:py-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:px-5 lg:py-6 xl:grid-cols-[232px_minmax(0,1fr)_300px]">
      <LeftProfileRail data={shell} newMembers={newMembers} />

      <div className="flex min-w-0 flex-col gap-0 sm:gap-3">
        {shell.isBanned && (
          <div
            className={cn(
              feedSurface,
              "border-t-0 border-destructive/30 px-4 py-3 text-sm text-muted-foreground sm:border-t lg:hidden"
            )}
          >
            Your account is currently suspended from posting or messaging.
          </div>
        )}

        <FeedList
          initialPage={initialPage}
          initialFilter="all"
          viewerId={shell.user?.id ?? null}
          mobileAfterPostSlot={mobileQuickBar}
        />
      </div>

      <LifeEventsSidebar
        newborns={sidebar.newborns}
        obituaries={sidebar.obituaries}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-start gap-0 py-0 sm:gap-5 sm:px-4 sm:py-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:px-5 lg:py-6 xl:grid-cols-[232px_minmax(0,1fr)_300px]">
          <Skeleton className="hidden h-64 rounded-lg lg:block" />
          <div className="flex flex-col gap-0 sm:gap-3">
            <Skeleton className="h-11 w-full rounded-none sm:rounded-lg" />
            <Skeleton className="h-44 w-full rounded-none sm:rounded-lg" />
            <Skeleton className="h-44 w-full rounded-none sm:rounded-lg" />
          </div>
          <Skeleton className="hidden h-72 rounded-lg xl:block" />
        </div>
      }
    >
      <FeedWorkspace />
    </Suspense>
  );
}

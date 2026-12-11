import { Suspense } from "react";
import {
  FeedComposerCard,
  FeedSearchInput,
} from "@/components/feed/feed-controls";
import { FeedList } from "@/components/feed/feed-list";
import {
  LifeEventsSidebar,
  LifeEventsStrip,
} from "@/components/feed/life-events-sidebar";
import { LeftProfileRail } from "@/components/left-profile-rail";
import { Skeleton } from "@/components/ui/skeleton";
import { getShellData } from "@/lib/shell-data";
import { getFeedPage, getLifeEventsSidebar } from "@/modules/feed/queries";

async function FeedWorkspace() {
  const shell = await getShellData();

  const [initialPage, sidebar] = await Promise.all([
    getFeedPage({
      filter: "all",
      limit: 12,
      viewerId: shell.user?.id ?? null,
    }),
    getLifeEventsSidebar(),
  ]);

  return (
    <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-start gap-3 py-2 sm:gap-5 sm:px-4 sm:py-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:px-5 lg:py-6 xl:grid-cols-[232px_minmax(0,1fr)_300px]">
      <LeftProfileRail data={shell} />

      <div className="flex min-w-0 flex-col gap-2.5 sm:gap-3">
        <div className="scroll-mt-20 px-4 sm:px-0 lg:hidden">
          <FeedSearchInput id="feed-search" />
        </div>

        <FeedComposerCard
          user={shell.user}
          canPublishOfficial={shell.canPublishOfficial}
          isBanned={shell.isBanned}
          className="lg:hidden"
        />

        <LifeEventsStrip
          newborns={sidebar.newborns}
          obituaries={sidebar.obituaries}
        />

        <FeedList
          initialPage={initialPage}
          initialFilter="all"
          viewerId={shell.user?.id ?? null}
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
        <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-start gap-3 py-2 sm:gap-5 sm:px-4 sm:py-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:px-5 lg:py-6 xl:grid-cols-[232px_minmax(0,1fr)_300px]">
          <Skeleton className="hidden h-64 rounded-lg lg:block" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-28 w-full sm:rounded-lg lg:hidden" />
            <Skeleton className="h-11 w-full sm:rounded-lg" />
            <Skeleton className="h-44 w-full sm:rounded-lg" />
            <Skeleton className="h-44 w-full sm:rounded-lg" />
          </div>
          <Skeleton className="hidden h-72 rounded-lg xl:block" />
        </div>
      }
    >
      <FeedWorkspace />
    </Suspense>
  );
}

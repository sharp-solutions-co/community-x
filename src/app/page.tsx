import { Suspense } from "react";
import {
  FeedComposerCard,
  FeedSearchInput,
  FeedSearchProvider,
} from "@/components/feed/feed-controls";
import { FeedList } from "@/components/feed/feed-list";
import {
  LifeEventsDisclosure,
  LifeEventsSidebar,
} from "@/components/feed/life-events-sidebar";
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
    <FeedSearchProvider>
      <div className="mx-auto flex w-full max-w-[620px] flex-col gap-4 xl:max-w-none xl:grid xl:grid-cols-[minmax(0,620px)_300px] xl:items-start xl:justify-center xl:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <header className="flex items-center justify-between gap-3">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              Home
            </h1>
            <span className="text-xs font-medium text-muted-foreground">
              Community feed
            </span>
          </header>

          <div className="scroll-mt-20 xl:hidden">
            <FeedSearchInput id="feed-search" />
          </div>

          <LifeEventsDisclosure
            newborns={sidebar.newborns}
            obituaries={sidebar.obituaries}
          />

          <FeedComposerCard
            user={shell.user}
            canPublishOfficial={shell.canPublishOfficial}
            isBanned={shell.isBanned}
          />

          <FeedList
            initialPage={initialPage}
            initialFilter="all"
            viewerId={shell.user?.id ?? null}
          />
        </div>

        <div className="hidden xl:sticky xl:top-6 xl:flex xl:flex-col xl:gap-4">
          <FeedSearchInput id="feed-search-desktop" />
          <LifeEventsSidebar
            newborns={sidebar.newborns}
            obituaries={sidebar.obituaries}
          />
        </div>
      </div>
    </FeedSearchProvider>
  );
}

export default function HomePage() {
  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-0 lg:py-6">
      <Suspense
        fallback={
          <div className="mx-auto flex w-full max-w-[620px] flex-col gap-4 xl:max-w-none xl:grid xl:grid-cols-[minmax(0,620px)_300px] xl:items-start xl:justify-center xl:gap-6">
            <div className="flex flex-col gap-4">
              <Skeleton className="h-8 w-32 rounded-md" />
              <Skeleton className="h-11 w-full rounded-full" />
              <Skeleton className="h-28 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
            <div className="hidden xl:flex xl:flex-col xl:gap-4">
              <Skeleton className="h-11 w-full rounded-md" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          </div>
        }
      >
        <FeedWorkspace />
      </Suspense>
    </div>
  );
}

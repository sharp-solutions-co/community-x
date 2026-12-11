import { cn } from "cn";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import { LifeEventsSidebar } from "@/components/feed/life-events-sidebar";
import { PostComposerDialog } from "@/components/feed/post-composer-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { canPublishOfficialPost } from "@/lib/permissions";
import { getFeedPage, getLifeEventsSidebar } from "@/modules/feed/queries";

async function FeedWorkspace() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const viewerId = session?.user.id ?? null;
  const canPublishOfficial = canPublishOfficialPost(session?.user.role);

  const [initialPage, sidebar] = await Promise.all([
    getFeedPage({ filter: "all", limit: 15, viewerId }),
    getLifeEventsSidebar(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-2xl border bg-gradient-to-br from-card via-card to-secondary/60 p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Community Feed
          </h1>
          <p className="text-sm text-muted-foreground">
            Jobs, events, news, matrimonial listings, and family announcements.
          </p>
        </div>

        {session ? (
          <PostComposerDialog canPublishOfficial={canPublishOfficial} />
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-11 w-full sm:w-auto"
              )}
            >
              Sign in to post
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "default" }),
                "min-h-11 w-full sm:w-auto"
              )}
            >
              Join community
            </Link>
          </div>
        )}
      </div>

      <div className="lg:hidden">
        <LifeEventsSidebar
          newborns={sidebar.newborns}
          obituaries={sidebar.obituaries}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <FeedList
            initialPage={initialPage}
            initialFilter="all"
            viewerId={session?.user.id ?? null}
          />
        </div>

        <div className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-20">
            <LifeEventsSidebar
              newborns={sidebar.newborns}
              obituaries={sidebar.obituaries}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        }
      >
        <FeedWorkspace />
      </Suspense>
    </div>
  );
}

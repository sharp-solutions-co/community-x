import { Ban } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import { LifeEventsSidebar } from "@/components/feed/life-events-sidebar";
import { PostComposerDialog } from "@/components/feed/post-composer-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { auth } from "@/lib/auth";
import { canPublishOfficialPost, isActivelyBanned } from "@/lib/permissions";
import { getFeedPage, getLifeEventsSidebar } from "@/modules/feed/queries";

async function FeedWorkspace() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const isBanned = Boolean(session && isActivelyBanned(session.user));
  const viewerId = session?.user.id ?? null;
  const canPublishOfficial = canPublishOfficialPost(session?.user.role);

  const [initialPage, sidebar] = await Promise.all([
    getFeedPage({ filter: "all", limit: 15, viewerId }),
    getLifeEventsSidebar(),
  ]);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        {isBanned ? (
          <Alert variant="destructive">
            <Ban className="size-4" />
            <AlertTitle>Account suspended</AlertTitle>
            <AlertDescription>
              Your account is currently suspended. You can browse public posts, but posting, commenting, and messaging are disabled.
            </AlertDescription>
          </Alert>
        ) : session ? (
          <div className="flex items-center gap-3 border-b border-border/75 pb-4">
            <UserAvatar
              userId={session.user.id}
              name={session.user.name}
              image={session.user.image}
              size="md"
            />
            <PostComposerDialog
              canPublishOfficial={canPublishOfficial}
              trigger={
                <button
                  type="button"
                  className="flex h-11 flex-1 items-center rounded-full bg-muted px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  What&apos;s happening in the community?
                </button>
              }
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 border-b border-border/75 pb-3 text-sm text-muted-foreground">
            <span>Sign in to post, comment, and message.</span>
            <Link
              href="/login"
              className="inline-flex min-h-11 shrink-0 items-center px-2 font-medium text-primary hover:underline"
            >
              Sign in
            </Link>
          </div>
        )}

        {(sidebar.newborns.length > 0 || sidebar.obituaries.length > 0) && (
          <details className="border-b border-border/75 py-2 lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-foreground">
              <span>
                Life events ({sidebar.newborns.length + sidebar.obituaries.length})
              </span>
              <span className="text-xs text-muted-foreground">View</span>
            </summary>
            <div className="pt-2 pb-2">
              <LifeEventsSidebar
                newborns={sidebar.newborns}
                obituaries={sidebar.obituaries}
              />
            </div>
          </details>
        )}

        <FeedList
          initialPage={initialPage}
          initialFilter="all"
          viewerId={session?.user.id ?? null}
        />
      </div>

      <div className="hidden lg:block">
        <div className="sticky top-20">
          <LifeEventsSidebar
            newborns={sidebar.newborns}
            obituaries={sidebar.obituaries}
          />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="sr-only">Feed</h1>
      <Suspense
        fallback={
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
            <Skeleton className="h-12 w-full rounded-full" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <div className="flex flex-col gap-4 pt-2">
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          </div>
        }
      >
        <FeedWorkspace />
      </Suspense>
    </div>
  );
}

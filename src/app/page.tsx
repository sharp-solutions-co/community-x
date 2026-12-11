import { Ban } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import { LifeEventsSidebar } from "@/components/feed/life-events-sidebar";
import { PostComposerDialog } from "@/components/feed/post-composer-dialog";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import { auth } from "@/lib/auth";
import { canPublishOfficialPost, isActivelyBanned } from "@/lib/permissions";
import { cn } from "@/lib/utils";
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
    <div className="flex flex-col gap-6">
      {isBanned ? (
        <Alert variant="destructive">
          <Ban className="size-4" />
          <AlertTitle>Account suspended</AlertTitle>
          <AlertDescription>
            Your account is currently suspended. You can browse public posts, but posting, commenting, and messaging are disabled.
          </AlertDescription>
        </Alert>
      ) : session ? (
        <Card className="flex-row items-center gap-3 p-3.5 sm:p-4">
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
                className="flex h-11 flex-1 items-center rounded-full border border-border/70 bg-muted/60 px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Share a job, event, or community update...
              </button>
            }
          />
        </Card>
      ) : (
        <Card className="flex-col gap-3 bg-gradient-to-br from-card to-accent/35 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="font-heading text-base font-semibold text-foreground">
              Welcome to Community X
            </p>
            <p className="text-sm text-muted-foreground">
              Sign in or register to post updates, connect your family tree, and message members.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "w-full sm:w-auto"
              )}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "default" }),
                "w-full sm:w-auto"
              )}
            >
              Join community
            </Link>
          </div>
        </Card>
      )}

      <div className="lg:hidden">
        <LifeEventsSidebar
          mode="mobile"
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
              mode="desktop"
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
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Community Feed"
        description="Jobs, events, news, matrimonial listings, and family milestones."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-5">
            <Skeleton className="h-18 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-8">
                <Skeleton className="h-11 w-full rounded-xl" />
                <Skeleton className="h-56 w-full rounded-2xl" />
                <Skeleton className="h-56 w-full rounded-2xl" />
              </div>
              <div className="hidden lg:col-span-4 lg:block">
                <Skeleton className="h-80 w-full rounded-2xl" />
              </div>
            </div>
          </div>
        }
      >
        <FeedWorkspace />
      </Suspense>
    </div>
  );
}

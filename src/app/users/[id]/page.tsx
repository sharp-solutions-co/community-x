import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import { Skeleton } from "@/components/ui/skeleton";
import { UserProfileHeader } from "@/components/users/user-profile-header";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { getFeedPage } from "@/modules/feed/queries";
import { getPublicUserProfile } from "@/modules/users/queries";

export const metadata: Metadata = {
  title: "Member Profile",
};

async function UserProfileContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([
    paramsPromise,
    auth.api.getSession({ headers: await headers() }),
  ]);

  const viewerBanned = session ? isActivelyBanned(session.user) : false;
  const viewerId = session?.user.id ?? null;
  const viewerRole = session && !viewerBanned ? session.user.role : null;

  const [profile, initialPage] = await Promise.all([
    getPublicUserProfile(id, viewerId, { viewerRole }),
    getFeedPage({
      filter: "all",
      limit: 12,
      viewerId,
      authorId: id,
    }),
  ]);

  if (!profile) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-5">
      {!profile.isActive && (
        <div
          role="status"
          className="rounded-lg border bg-muted/60 px-4 py-3 text-sm text-foreground"
        >
          Moderation view: this member is currently suspended, so their profile
          and posts are hidden from the public feed.
        </div>
      )}

      {profile.isBlocked && (
        <div
          role="status"
          className="rounded-lg border bg-muted/60 px-4 py-3 text-sm text-muted-foreground"
        >
          Direct messaging and trusted contact actions are unavailable because
          one of you has blocked the other.
        </div>
      )}

      <UserProfileHeader
        profile={profile}
        viewerId={viewerId}
        viewerIsBanned={viewerBanned}
      />

      <section aria-label={`Posts by ${profile.name}`} className="flex flex-col gap-3">
        <h2 className="px-4 font-heading text-base font-semibold text-foreground sm:px-0">
          Posts
        </h2>
        <FeedList
          key={`${profile.id}:${viewerId ?? "anon"}`}
          initialPage={initialPage}
          initialFilter="all"
          viewerId={viewerId}
          viewerIsBanned={viewerBanned}
          authorId={profile.id}
          authorName={profile.name}
        />
      </section>
    </div>
  );
}

export default function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 py-4 pb-24 sm:px-6 sm:py-6">
      <div className="px-4 sm:px-0">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to feed
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="flex flex-col gap-4 px-4 sm:px-0">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
        }
      >
        <UserProfileContent paramsPromise={params} />
      </Suspense>
    </div>
  );
}

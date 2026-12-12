import { ArrowLeft } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CommentsSection } from "@/components/feed/comments-section";
import { PostCard } from "@/components/feed/post-card";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import {
  canPublishOfficialPost,
  isActivelyBanned,
} from "@/lib/permissions";
import { getPostById, getPostComments } from "@/modules/feed/queries";

async function PostDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([
    paramsPromise,
    auth.api.getSession({ headers: await headers() }),
  ]);

  const viewerBanned = session ? isActivelyBanned(session.user) : false;
  const viewerId = session && !viewerBanned ? session.user.id : null;
  const viewerRole = session && !viewerBanned ? session.user.role : null;
  const [post, initialComments] = await Promise.all([
    getPostById(id, viewerId, { viewerRole }),
    getPostComments({ postId: id, limit: 20, viewerId, viewerRole }),
  ]);

  if (!post || !initialComments) {
    notFound();
  }

  const isPublished = post.status === "published";
  const isPubliclyVisible = isPublished && post.author.isActive;
  const canInteract = isPubliclyVisible && !viewerBanned;

  return (
    <div className="flex flex-col gap-6">
      {!isPubliclyVisible && (
        <div
          role="status"
          className="rounded-lg border bg-muted/60 px-4 py-3 text-sm text-foreground"
        >
          {!isPublished ? (
            <>
              Preview mode: this post is currently{" "}
              <strong>{post.status}</strong> and is not visible in the public
              feed. Likes, comments, and reports are disabled.
            </>
          ) : (
            <>
              Moderation view: this post&apos;s author is currently suspended,
              so the post is hidden from the public feed. Likes, comments, and
              reports are disabled.
            </>
          )}
        </div>
      )}
      <PostCard
        post={post}
        currentUserId={canInteract ? viewerId : null}
      />
      <CommentsSection
        postId={post.id}
        initialPage={initialComments}
        initialTotalCount={post.commentCount}
        currentUserId={viewerId}
        canModerate={canPublishOfficialPost(viewerRole)}
        canComment={canInteract}
        disabledReason={
          viewerBanned
            ? "Your account is currently suspended from commenting."
            : !isPublished
              ? "Comments are disabled while this post is not published."
              : !post.author.isActive
                ? "Comments are disabled while this post's author is suspended."
                : undefined
        }
      />
    </div>
  );
}

export default function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6">
      <Link
        href="/"
        className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="size-4" />
        Back to feed
      </Link>

      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <PostDetailContent paramsPromise={params} />
      </Suspense>
    </div>
  );
}

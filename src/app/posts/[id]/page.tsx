import { ArrowLeft } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PostCard } from "@/components/feed/post-card";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getPostById } from "@/modules/feed/queries";

async function PostDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([
    paramsPromise,
    auth.api.getSession({ headers: await headers() }),
  ]);

  const post = await getPostById(id, session?.user.id ?? null);
  if (!post) {
    notFound();
  }

  return <PostCard post={post} />;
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

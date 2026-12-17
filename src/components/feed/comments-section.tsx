"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  MediaPreviewDialog,
  type MediaPreviewItem,
} from "@/components/media/media-preview-dialog";
import { formatUrlDisplay, isSafeHttpUrl } from "@/lib/url";
import {
  createCommentAction,
  deleteCommentAction,
} from "@/modules/feed/actions";
import type { CommentsPageResult } from "@/modules/feed/queries";
import { LinkifiedText } from "./linkified-text";

type UploadedImage = {
  receipt: string;
  previewUrl: string;
  originalName: string;
  width: number | null;
  height: number | null;
};

const emptySubscribe = () => () => {};

function formatCommentDate(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

export function CommentsSection({
  postId,
  initialPage,
  initialTotalCount,
  currentUserId,
  canModerate,
  canComment = true,
  disabledReason,
  embedded = false,
}: {
  postId: string;
  initialPage: CommentsPageResult;
  initialTotalCount?: number;
  currentUserId: string | null;
  canModerate: boolean;
  canComment?: boolean;
  disabledReason?: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sectionRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingRef = useRef(false);
  const mountedRef = useRef(true);
  const previewUrlRef = useRef<string | null>(null);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const timeZone = mounted ? undefined : "UTC";

  const [body, setBody] = useState("");
  const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<MediaPreviewItem | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (window.location.hash !== "#comments") return;
    const frameId = requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(frameId);
  }, []);

  const query = useInfiniteQuery<CommentsPageResult>({
    queryKey: ["comments", postId, currentUserId ?? "anon"],
    initialPageParam: null as string | null,
    initialData: { pages: [initialPage], pageParams: [null] },
    staleTime: 0,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (typeof pageParam === "string" && pageParam.length > 0) {
        params.set("cursor", pageParam);
      }
      const res = await fetch(
        `/api/posts/${postId}/comments?${params.toString()}`
      );
      if (!res.ok) {
        throw new Error("Could not load comments.");
      }
      return res.json() as Promise<CommentsPageResult>;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const comments = query.data?.pages.flatMap((page) => page.items) ?? [];

  async function handleImagePick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingRef.current || uploading || submitting) return;

    uploadingRef.current = true;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("scope", "comment");

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        receipt?: string;
        originalName?: string;
        width?: number | null;
        height?: number | null;
        error?: string;
      };

      if (!mountedRef.current) return;

      if (!res.ok || !json.receipt) {
        toast.error(json.error ?? "Image upload failed.");
        return;
      }

      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }

      const nextPreviewUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextPreviewUrl;

      setUploadedImage({
        receipt: json.receipt,
        previewUrl: nextPreviewUrl,
        originalName: json.originalName ?? file.name,
        width: json.width ?? null,
        height: json.height ?? null,
      });
    } catch {
      if (mountedRef.current) {
        toast.error("Could not upload image.");
      }
    } finally {
      uploadingRef.current = false;
      if (mountedRef.current) {
        setUploading(false);
      }
    }
  }

  function removeImage() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setUploadedImage(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canComment || submitting || uploading) return;

    const submittedBody = body;
    const submittedReceipt = uploadedImage?.receipt ?? null;

    setBodyError(null);
    setSubmitting(true);
    try {
      const result = await createCommentAction({
        postId,
        body: submittedBody,
        imageReceipt: submittedReceipt,
      });

      if (!result.ok) {
        const fieldMessage =
          result.fieldErrors?.body ??
          Object.values(result.fieldErrors ?? {})[0];
        if (result.fieldErrors?.body) {
          setBodyError(result.fieldErrors.body);
        }
        toast.error(fieldMessage ?? result.error);
        return;
      }

      setBody((prev) => (prev === submittedBody ? "" : prev));
      setUploadedImage((prev) => {
        if (prev?.receipt === submittedReceipt) {
          if (prev?.previewUrl) {
            URL.revokeObjectURL(prev.previewUrl);
            if (previewUrlRef.current === prev.previewUrl) {
              previewUrlRef.current = null;
            }
          }
          return null;
        }
        return prev;
      });
      toast.success("Comment posted.");
      await queryClient.invalidateQueries({ queryKey: ["comments", postId] });
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      router.refresh();
    } catch {
      toast.error("Could not post comment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(commentId: string) {
    setDeletingId(commentId);
    try {
      const result = await deleteCommentAction(commentId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Comment deleted.");
      setConfirmDeleteId(null);
      await queryClient.invalidateQueries({ queryKey: ["comments", postId] });
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      router.refresh();
    } catch {
      toast.error("Could not delete comment.");
    } finally {
      setDeletingId(null);
    }
  }

  const displayCount = Math.max(initialTotalCount ?? 0, comments.length);

  return (
    <section
      ref={sectionRef}
      id="comments"
      aria-labelledby="comments-heading"
      className={cn(
        "scroll-mt-4 flex flex-col border-t border-border/75",
        embedded ? "gap-2.5 px-3.5 py-3 sm:px-5 sm:py-4" : "gap-3.5 pt-4"
      )}
    >
      <h2
        id="comments-heading"
        className={
          embedded
            ? "sr-only"
            : "text-sm font-semibold tabular-nums text-foreground"
        }
      >
        Comments ({displayCount})
      </h2>

      <div className="flex flex-col gap-3">
        {!canComment ? (
          <p className="text-sm text-muted-foreground">
            {disabledReason ??
              "Comments are disabled while this post is not published."}
          </p>
        ) : currentUserId ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-1">
            <div
              className={cn(
                "flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-1 transition-colors focus-within:border-ring focus-within:bg-background focus-within:ring-2 focus-within:ring-ring/30 dark:bg-input/30",
                bodyError
                  ? "border-destructive focus-within:border-destructive focus-within:ring-destructive/20"
                  : "border-border/80"
              )}
            >
              {uploadedImage && (
                <div className="relative w-fit rounded-lg border border-border/75 bg-muted/30 p-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewItem({
                        id: uploadedImage.receipt,
                        kind: "image",
                        url: uploadedImage.previewUrl,
                        name: uploadedImage.originalName,
                        width: uploadedImage.width,
                        height: uploadedImage.height,
                      })
                    }
                    aria-label={`Preview ${uploadedImage.originalName}`}
                    className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <img
                      src={uploadedImage.previewUrl}
                      alt={uploadedImage.originalName}
                      className="max-h-36 rounded-md object-contain"
                    />
                  </button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    disabled={submitting}
                    onClick={removeImage}
                    aria-label="Remove attached image"
                    title="Remove attached image"
                    className="absolute -top-1.5 -right-1.5 min-h-9 min-w-9 rounded-full shadow-xs pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                disabled={uploading || submitting}
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImagePick}
                className="sr-only"
              />

              <div className="flex items-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={uploading || submitting}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={uploading ? "Uploading image" : "Attach image"}
                  title={uploading ? "Uploading image" : "Attach image"}
                  className="min-h-9 min-w-9 shrink-0 rounded-md text-muted-foreground hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                >
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="size-4" aria-hidden="true" />
                  )}
                </Button>

                <Textarea
                  value={body}
                  onChange={(e) => {
                    setBody(e.target.value);
                    if (bodyError) setBodyError(null);
                  }}
                  disabled={submitting}
                  rows={1}
                  placeholder={
                    embedded && displayCount > 0
                      ? `Write a comment (${displayCount})...`
                      : "Write a comment..."
                  }
                  aria-label="Comment text"
                  aria-invalid={Boolean(bodyError)}
                  aria-describedby={bodyError ? "comment-body-error" : undefined}
                  className="min-h-9 max-h-32 flex-1 resize-none border-0 bg-transparent px-1.5 py-1.5 text-base leading-6 shadow-none focus-visible:ring-0 sm:text-sm pointer-coarse:min-h-11 pointer-coarse:py-2.5 dark:bg-transparent"
                />

                <Button
                  type="submit"
                  size="icon"
                  disabled={
                    submitting ||
                    uploading ||
                    (!body.trim() && !uploadedImage)
                  }
                  aria-label={submitting ? "Posting comment" : "Post comment"}
                  title={submitting ? "Posting comment" : "Post comment"}
                  className="min-h-9 min-w-9 shrink-0 rounded-md pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>

            {bodyError && (
              <p id="comment-body-error" className="px-1 text-xs text-destructive">
                {bodyError}
              </p>
            )}
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
            <p className="text-sm text-muted-foreground">
              Sign in to leave a comment or attach an image.
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(`/posts/${postId}#comments`)}`}
              className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary hover:underline"
            >
              Sign in
            </Link>
          </div>
        )}

        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No comments yet. Be the first to reply.
          </p>
        ) : (
          <ul className="divide-y divide-border/60" aria-live="polite">
            {comments.map((comment) => {
              const canDelete =
                currentUserId === comment.author.id || canModerate;
              const isConfirmingDelete = confirmDeleteId === comment.id;
              return (
                <li
                  key={comment.id}
                  className="flex flex-col gap-1.5 py-2.5 first:pt-0.5 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Link
                        href={`/users/${comment.author.id}`}
                        aria-label={`View profile of ${comment.author.name}`}
                        className="shrink-0 rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <UserAvatar
                          userId={comment.author.id}
                          name={comment.author.name}
                          image={comment.author.image}
                          size="sm"
                        />
                      </Link>
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <Link
                          href={`/users/${comment.author.id}`}
                          className="truncate text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {comment.author.name}
                        </Link>
                        {comment.author.role !== "USER" && (
                          <span className="text-xs font-medium text-primary">
                            {formatRoleLabel(comment.author.role)}
                          </span>
                        )}
                        <time
                          dateTime={comment.createdAt}
                          className="text-xs text-muted-foreground tabular-nums"
                        >
                          {formatCommentDate(comment.createdAt, timeZone)}
                        </time>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {canComment &&
                        currentUserId &&
                        currentUserId !== comment.author.id && (
                          <ReportDialog
                            targetType="comment"
                            targetId={comment.id}
                            iconOnly
                          />
                        )}
                      {canDelete &&
                        (isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={deletingId === comment.id}
                              onClick={() => void handleDelete(comment.id)}
                              className="min-h-11"
                            >
                              Delete
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={deletingId === comment.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-11"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setConfirmDeleteId(comment.id)}
                            aria-label="Delete comment"
                            title="Delete comment"
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        ))}
                    </div>
                  </div>

                  {comment.body && (
                    <LinkifiedText
                      text={comment.body}
                      className="whitespace-pre-line text-sm leading-relaxed text-foreground"
                    />
                  )}

                  {comment.externalUrl && isSafeHttpUrl(comment.externalUrl) && (
                    <a
                      href={comment.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow ugc"
                      className="inline-flex min-h-11 w-fit items-center break-all text-sm font-medium text-primary underline underline-offset-4"
                    >
                      {formatUrlDisplay(comment.externalUrl)}
                    </a>
                  )}

                  {comment.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewItem({
                          id: comment.id,
                          kind: "image",
                          url: comment.imageUrl!,
                          downloadUrl: `${comment.imageUrl!}?disposition=attachment`,
                          name: `Attachment by ${comment.author.name}`,
                          width: comment.imageWidth,
                          height: comment.imageHeight,
                        })
                      }
                      aria-label={`View image from ${comment.author.name}`}
                      className="w-fit overflow-hidden rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <img
                        src={comment.imageUrl}
                        alt={`Attachment by ${comment.author.name}`}
                        width={comment.imageWidth ?? 800}
                        height={comment.imageHeight ?? 600}
                        loading="lazy"
                        decoding="async"
                        className="max-h-64 w-fit object-contain"
                      />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {query.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
            className="min-h-11 w-full sm:w-auto"
          >
            {query.isFetchingNextPage ? "Loading..." : "Load more comments"}
          </Button>
        )}
      </div>

      <MediaPreviewDialog
        items={previewItem ? [previewItem] : []}
        index={previewItem ? 0 : null}
        onIndexChange={(next) => {
          if (next === null) setPreviewItem(null);
        }}
      />
    </section>
  );
}

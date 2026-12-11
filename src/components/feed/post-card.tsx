"use client";

import {
  ExternalLink,
  Lock,
  MessageCircle,
  MessageSquare,
  Phone,
  Pin,
} from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import {
  formatRelativeTime,
  formatRoleLabel,
  humanizeEnum,
  POST_TYPE_BADGE_CLASSES,
  POST_TYPE_LABELS,
} from "@/lib/post-theme";
import { formatUrlDisplay, isSafeHttpUrl } from "@/lib/url";
import { cn } from "@/lib/utils";
import type { FeedPostDTO } from "@/modules/feed/queries";
import { AttachmentGallery } from "./attachment-gallery";
import { LikeButton } from "./like-button";
import { LinkifiedText } from "./linkified-text";

const emptySubscribe = () => () => {};

function formatShortDate(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

function formatDateTime(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

function getEventLifeFacts(
  post: FeedPostDTO,
  compact: boolean,
  timeZone?: string
): string[] {
  if (post.eventNews) {
    const facts: string[] = [];
    if (post.eventNews.startsAt) {
      const start = formatDateTime(post.eventNews.startsAt, timeZone);
      facts.push(
        !compact && post.eventNews.endsAt
          ? `${start} – ${formatDateTime(post.eventNews.endsAt, timeZone)}`
          : start
      );
    }
    if (post.eventNews.venue) facts.push(post.eventNews.venue);
    return facts;
  }

  if (post.lifeEvent) {
    const facts = [post.lifeEvent.honoreeName, post.lifeEvent.eventDate];
    if (post.lifeEvent.location) facts.push(post.lifeEvent.location);
    if (!compact && post.lifeEvent.familyName) {
      facts.push(post.lifeEvent.familyName);
    }
    return facts;
  }

  return [];
}

export function PostCard({
  post,
  compact = false,
  currentUserId,
  footerSlot,
}: {
  post: FeedPostDTO;
  compact?: boolean;
  currentUserId?: string | null;
  footerSlot?: React.ReactNode;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const timeZone = mounted ? undefined : "UTC";
  const isPinned = Boolean(post.eventNews?.isPinned);
  const canInteract = post.status === "published" && post.author.isActive;
  const eventLifeFacts = getEventLifeFacts(post, compact, timeZone);

  const titleNode = compact ? (
    <h2
      id={`post-title-${post.id}`}
      className="font-heading text-[17px] leading-snug font-semibold text-balance text-foreground"
    >
      <Link
        href={`/posts/${post.id}`}
        className="rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {post.title}
      </Link>
    </h2>
  ) : (
    <h1
      id={`post-title-${post.id}`}
      className="font-heading text-xl leading-snug font-bold text-balance text-foreground sm:text-2xl"
    >
      {post.title}
    </h1>
  );

  return (
    <article
      aria-labelledby={`post-title-${post.id}`}
      className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar
            userId={post.author.id}
            name={post.author.name}
            image={post.author.image}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="truncate text-[15px] font-semibold text-foreground">
                {post.author.name}
              </span>
              {post.author.role !== "USER" && (
                <span className="text-xs font-medium text-primary">
                  · {formatRoleLabel(post.author.role)}
                </span>
              )}
              {isPinned && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                  <Pin className="size-3" aria-hidden="true" />
                  Pinned
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              <time
                dateTime={post.createdAt}
                title={formatShortDate(post.createdAt, timeZone)}
              >
                {formatRelativeTime(post.createdAt, mounted)}
              </time>
              {post.job?.location ? ` · ${post.job.location}` : ""}
              {post.matrimonial?.city ? ` · ${post.matrimonial.city}` : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            className={cn(
              "inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium",
              POST_TYPE_BADGE_CLASSES[post.type]
            )}
          >
            {POST_TYPE_LABELS[post.type]}
          </span>
          {canInteract &&
            currentUserId &&
            currentUserId !== post.author.id && (
              <ReportDialog
                targetType="post"
                targetId={post.id}
                iconOnly
              />
            )}
        </div>
      </header>

      {post.job ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {titleNode}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {[
                  post.job.companyOrPerson,
                  post.job.intent === "hiring" ? "Hiring" : "Seeking work",
                  humanizeEnum(post.job.employmentType),
                  humanizeEnum(post.job.workMode),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {post.job.compensation && (
              <span className="font-mono text-xs font-medium text-primary tabular-nums">
                {post.job.compensation}
              </span>
            )}
          </div>

          <LinkifiedText
            text={post.body}
            className={cn(
              "whitespace-pre-line text-[15px] leading-relaxed text-foreground",
              compact && "line-clamp-3"
            )}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              {post.job.isClosed ? "Position closed" : post.job.location ?? "Community listing"}
            </span>
            {compact && (
              <Link
                href={`/posts/${post.id}`}
                className={cn(
                  buttonVariants({ variant: post.job.isClosed ? "outline" : "default" }),
                  "min-h-11 rounded-md px-3.5 text-xs font-semibold"
                )}
              >
                {post.job.isClosed ? "View details" : "View & apply"}
              </Link>
            )}
          </div>
        </div>
      ) : post.matrimonial ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {titleNode}
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" />
              Posted for {humanizeEnum(post.matrimonial.postedFor)}
            </span>
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            {[
              `Age ${post.matrimonial.age}`,
              `Seeking ${post.matrimonial.lookingFor}`,
              humanizeEnum(post.matrimonial.maritalStatus),
              post.matrimonial.city,
              post.matrimonial.education,
              post.matrimonial.occupation,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <LinkifiedText
            text={post.body}
            className={cn(
              "whitespace-pre-line text-[15px] leading-relaxed text-foreground",
              compact && "line-clamp-3"
            )}
          />
          {compact && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-muted-foreground">
                Contact via community messaging
              </span>
              <Link
                href={`/posts/${post.id}`}
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "min-h-11 rounded-md px-3.5 text-xs font-semibold"
                )}
              >
                View profile
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {titleNode}
          {eventLifeFacts.length > 0 && (
            <p className="text-xs font-medium text-muted-foreground">
              {eventLifeFacts.join(" · ")}
            </p>
          )}
          <LinkifiedText
            text={post.body}
            className={cn(
              "whitespace-pre-line text-[15px] leading-relaxed text-foreground",
              compact && "line-clamp-3"
            )}
          />
          {compact && post.body.length > 180 && (
            <Link
              href={`/posts/${post.id}`}
              className="inline-flex w-fit items-center text-xs font-semibold text-primary hover:underline pointer-coarse:min-h-11"
            >
              See more
            </Link>
          )}
        </div>
      )}

      <AttachmentGallery attachments={post.attachments} compact={compact} />

      {!compact && post.job?.contactNote && (
        <div className="border-t border-border pt-3 text-sm">
          <h3 className="font-semibold text-foreground">Contact &amp; application</h3>
          <p className="mt-1 text-muted-foreground">{post.job.contactNote}</p>
        </div>
      )}

      {!compact && post.matrimonial?.preferences && (
        <div className="border-t border-border pt-3 text-sm">
          <h3 className="font-semibold text-foreground">Partner preferences</h3>
          <p className="mt-1 text-muted-foreground">{post.matrimonial.preferences}</p>
        </div>
      )}

      {!compact && post.lifeEvent?.memorialDetails && (
        <div className="border-t border-border pt-3 text-sm">
          <h3 className="font-semibold text-foreground">Service details</h3>
          <p className="mt-1 text-muted-foreground">{post.lifeEvent.memorialDetails}</p>
        </div>
      )}

      {!compact && post.externalUrl && isSafeHttpUrl(post.externalUrl) && (
        <a
          href={post.externalUrl}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
          className="inline-flex min-h-11 w-fit items-center gap-1.5 break-all text-sm font-medium text-primary underline underline-offset-4"
        >
          <ExternalLink className="size-4 shrink-0" />
          {formatUrlDisplay(post.externalUrl)}
        </a>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <div className="-ml-2 flex flex-wrap items-center gap-1">
          <LikeButton
            postId={post.id}
            initialLiked={post.likedByMe}
            initialCount={post.likeCount}
            disabled={!canInteract}
          />
          <Link
            href={`/posts/${post.id}#comments`}
            className={buttonVariants({
              variant: "ghost",
              className:
                "min-h-11 gap-1.5 px-3 text-muted-foreground hover:text-foreground",
            })}
            aria-label={`Comments (${post.commentCount})`}
          >
            <MessageSquare className="size-4" />
            <span className="tabular-nums">{post.commentCount}</span>
          </Link>
          {canInteract &&
            currentUserId &&
            currentUserId !== post.author.id && (
              <Link
                href={`/messages?to=${encodeURIComponent(post.author.id)}`}
                aria-label={`Message ${post.author.name}`}
                className={buttonVariants({
                  variant: "ghost",
                  className:
                    "min-h-11 gap-1.5 px-3 text-muted-foreground hover:text-foreground",
                })}
              >
                <MessageCircle className="size-4" />
                <span className="hidden sm:inline">Message</span>
              </Link>
            )}
          {!compact && post.author.phoneNumber && (
            <a
              href={`tel:${post.author.phoneNumber}`}
              className={buttonVariants({
                variant: "ghost",
                className:
                  "min-h-11 gap-1.5 px-3 text-muted-foreground hover:text-foreground",
              })}
            >
              <Phone className="size-4" />
              <span>Call</span>
            </a>
          )}
          {!compact &&
            canInteract &&
            currentUserId &&
            currentUserId !== post.author.id && (
              <ReportDialog
                targetType="user"
                targetId={post.author.id}
                targetLabel="user"
              />
            )}
        </div>
        {footerSlot}
      </footer>
    </article>
  );
}

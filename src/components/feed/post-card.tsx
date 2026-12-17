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
import { feedSurface } from "@/lib/surface";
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

function getKeyFactsLine(
  post: FeedPostDTO,
  compact: boolean,
  timeZone?: string
): string {
  if (post.job) {
    return [
      post.job.location,
      humanizeEnum(post.job.workMode),
      humanizeEnum(post.job.employmentType),
      post.job.compensation,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (post.eventNews) {
    const parts: string[] = [];
    if (post.eventNews.startsAt) {
      const start = formatDateTime(post.eventNews.startsAt, timeZone);
      parts.push(
        !compact && post.eventNews.endsAt
          ? `${start} – ${formatDateTime(post.eventNews.endsAt, timeZone)}`
          : start
      );
    }
    if (post.eventNews.venue) parts.push(post.eventNews.venue);
    return parts.join(" · ");
  }

  if (post.matrimonial) {
    return [
      `Age ${post.matrimonial.age}`,
      `Seeking ${post.matrimonial.lookingFor}`,
      humanizeEnum(post.matrimonial.maritalStatus),
      post.matrimonial.city,
      post.matrimonial.education,
      post.matrimonial.occupation,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (post.lifeEvent) {
    return [
      post.lifeEvent.honoreeName,
      post.lifeEvent.eventDate,
      post.lifeEvent.location,
      !compact ? post.lifeEvent.familyName : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return "";
}

export function PostCard({
  post,
  compact = false,
  embedded = false,
  currentUserId,
  footerSlot,
}: {
  post: FeedPostDTO;
  compact?: boolean;
  embedded?: boolean;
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
  const keyFacts = getKeyFactsLine(post, compact, timeZone);

  const badgeLabel = post.job
    ? post.job.intent === "hiring"
      ? "Hiring"
      : "Open to Work"
    : POST_TYPE_LABELS[post.type];

  return (
    <article
      aria-labelledby={`post-title-${post.id}`}
      className={cn(
        !embedded && feedSurface,
        embedded
          ? "flex flex-col gap-2.5 p-3.5 sm:p-5"
          : "flex flex-col gap-3 p-4 sm:p-5"
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {post.author.isActive ? (
            <Link
              href={`/users/${post.author.id}`}
              aria-label={`View profile of ${post.author.name}`}
              className="shrink-0 rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserAvatar
                userId={post.author.id}
                name={post.author.name}
                image={post.author.image}
                size="md"
              />
            </Link>
          ) : (
            <UserAvatar
              userId={post.author.id}
              name={post.author.name}
              image={post.author.image}
              size="md"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {post.author.isActive ? (
                <Link
                  href={`/users/${post.author.id}`}
                  className="truncate text-[15px] font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {post.author.name}
                </Link>
              ) : (
                <span className="truncate text-[15px] font-semibold text-foreground">
                  {post.author.name}
                </span>
              )}
              {post.type !== "general" && (
                <span
                  className={cn(
                    "inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] font-medium",
                    POST_TYPE_BADGE_CLASSES[post.type]
                  )}
                >
                  {badgeLabel}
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
              {post.job?.companyOrPerson ? `${post.job.companyOrPerson} · ` : ""}
              <time
                dateTime={post.createdAt}
                title={formatShortDate(post.createdAt, timeZone)}
              >
                {formatRelativeTime(post.createdAt, mounted)}
              </time>
              {post.author.role !== "USER"
                ? ` · ${formatRoleLabel(post.author.role)}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {compact && post.job && (
            post.job.isClosed ? (
              <span className="inline-flex min-h-9 items-center rounded-full border border-border bg-muted px-3 text-xs font-medium text-muted-foreground pointer-coarse:min-h-11">
                Closed
              </span>
            ) : (
              <Link
                href={`/posts/${post.id}`}
                className="inline-flex min-h-9 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover pointer-coarse:min-h-11"
              >
                Apply
              </Link>
            )
          )}
          {compact && post.matrimonial && (
            <Link
              href={`/posts/${post.id}`}
              className="inline-flex min-h-9 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover pointer-coarse:min-h-11"
            >
              View
            </Link>
          )}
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

      {(post.title.trim().length > 0 || keyFacts || post.matrimonial) && (
        <div className="flex flex-col gap-1">
          {post.title.trim().length > 0 &&
            (compact ? (
              <h2
                id={`post-title-${post.id}`}
                className="font-heading text-lg leading-snug font-semibold text-balance text-foreground"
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
            ))}

          {keyFacts && (
            <p className="text-xs font-semibold text-primary">{keyFacts}</p>
          )}

          {post.matrimonial && (
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" />
              <span>
                Posted for {humanizeEnum(post.matrimonial.postedFor)} · Privacy protected
              </span>
            </p>
          )}
        </div>
      )}

      {post.body.trim().length > 0 && (
        <LinkifiedText
          text={post.body}
          className={cn(
            "whitespace-pre-line text-[15px] leading-relaxed text-foreground",
            compact && "line-clamp-3"
          )}
        />
      )}

      {compact && post.body.length > 180 && (
        <Link
          href={`/posts/${post.id}`}
          className="inline-flex w-fit items-center text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
        >
          See more
        </Link>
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
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
          {formatUrlDisplay(post.externalUrl)}
        </a>
      )}

      <footer
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 border-t border-border/70",
          embedded ? "pt-1.5" : "pt-2"
        )}
      >
        <div className="-ml-2 flex flex-wrap items-center gap-0.5">
          <LikeButton
            postId={post.id}
            initialLiked={post.likedByMe}
            initialCount={post.likeCount}
            disabled={!canInteract}
          />
          <Link
            href={compact ? `/posts/${post.id}#comments` : "#comments"}
            className={buttonVariants({
              variant: "ghost",
              className:
                "min-h-9 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground pointer-coarse:min-h-11",
            })}
            aria-label={`Comments (${post.commentCount})`}
          >
            <MessageSquare className="size-4" aria-hidden="true" />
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
                    "min-h-9 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground pointer-coarse:min-h-11",
                })}
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Message</span>
              </Link>
            )}
          {!compact && post.author.phoneNumber && (
            <a
              href={`tel:${post.author.phoneNumber}`}
              className={buttonVariants({
                variant: "ghost",
                className:
                  "min-h-9 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground pointer-coarse:min-h-11",
              })}
            >
              <Phone className="size-4" aria-hidden="true" />
              <span>Call</span>
            </a>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!compact &&
            canInteract &&
            currentUserId &&
            currentUserId !== post.author.id && (
              <ReportDialog
                targetType="user"
                targetId={post.author.id}
                iconOnly
              />
            )}
          {footerSlot}
        </div>
      </footer>
    </article>
  );
}

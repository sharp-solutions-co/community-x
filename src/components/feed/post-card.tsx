"use client";

import {
  ExternalLink,
  MessageCircle,
  MessageSquare,
  Phone,
  Pin,
} from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import {
  formatRelativeTime,
  formatRoleLabel,
  humanizeEnum,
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

function getCategoryText(post: FeedPostDTO): string {
  const base = POST_TYPE_LABELS[post.type];
  if (post.job) {
    return `${base} · ${post.job.intent === "hiring" ? "Hiring" : "Seeking work"}`;
  }
  if (post.matrimonial) {
    return `${base} · ${post.matrimonial.lookingFor === "bride" ? "Seeking bride" : "Seeking groom"}`;
  }
  return base;
}

function getMetaFacts(
  post: FeedPostDTO,
  compact: boolean,
  timeZone?: string
): string[] {
  if (post.job) {
    const facts = [
      post.job.companyOrPerson,
      post.job.location,
      post.job.compensation,
    ];
    if (!compact) {
      facts.push(
        `${humanizeEnum(post.job.workMode)} · ${humanizeEnum(post.job.employmentType)}`
      );
    }
    return facts.filter((v): v is string => Boolean(v)).slice(0, compact ? 3 : 4);
  }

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

  if (post.matrimonial) {
    const facts = [
      `Age ${post.matrimonial.age}`,
      humanizeEnum(post.matrimonial.maritalStatus),
      post.matrimonial.city,
    ];
    if (!compact) {
      if (post.matrimonial.education) facts.push(post.matrimonial.education);
      if (post.matrimonial.occupation) facts.push(post.matrimonial.occupation);
      facts.push(`Posted for ${humanizeEnum(post.matrimonial.postedFor)}`);
    }
    return facts.filter((v): v is string => Boolean(v));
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
  const metaFacts = getMetaFacts(post, compact, timeZone);
  const categoryText = getCategoryText(post);

  const innerContent = (
    <div className="flex gap-3">
      <UserAvatar
        userId={post.author.id}
        name={post.author.name}
        image={post.author.image}
        size="md"
        className="mt-0.5"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
            <span className="truncate font-semibold text-foreground">
              {post.author.name}
            </span>
            {post.author.role !== "USER" && (
              <span className="text-xs font-medium text-primary">
                {formatRoleLabel(post.author.role)}
              </span>
            )}
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <time
              dateTime={post.createdAt}
              title={formatShortDate(post.createdAt, timeZone)}
              className="text-xs text-muted-foreground"
            >
              {formatRelativeTime(post.createdAt, mounted)}
            </time>
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {categoryText}
            </span>
            {isPinned && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                <Pin className="size-3" aria-hidden="true" />
                Pinned
              </span>
            )}
          </div>

          {canInteract &&
            currentUserId &&
            currentUserId !== post.author.id && (
              <div className="-mr-2 -mt-1 flex shrink-0 items-center">
                <ReportDialog
                  targetType="post"
                  targetId={post.id}
                  iconOnly
                />
              </div>
            )}
        </div>

        {compact ? (
          <h2 id={`post-title-${post.id}`} className="text-base leading-snug font-semibold text-balance sm:text-lg">
            <Link
              href={`/posts/${post.id}`}
              className="rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {post.title}
            </Link>
          </h2>
        ) : (
          <h1 id={`post-title-${post.id}`} className="text-xl leading-snug font-semibold text-balance sm:text-2xl">
            {post.title}
          </h1>
        )}

        {metaFacts.length > 0 && (
          <p className="text-xs font-medium text-muted-foreground">
            {metaFacts.join(" · ")}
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
            className="inline-flex w-fit items-center text-xs font-medium text-primary hover:underline pointer-coarse:min-h-11"
          >
            See more
          </Link>
        )}

        <AttachmentGallery attachments={post.attachments} compact={compact} />

        {!compact && post.job?.contactNote && (
          <div className="border-t border-border/60 pt-3 text-sm">
            <h3 className="font-semibold text-foreground">Contact &amp; application</h3>
            <p className="mt-1 text-muted-foreground">{post.job.contactNote}</p>
          </div>
        )}

        {!compact && post.matrimonial?.preferences && (
          <div className="border-t border-border/60 pt-3 text-sm">
            <h3 className="font-semibold text-foreground">Partner preferences</h3>
            <p className="mt-1 text-muted-foreground">{post.matrimonial.preferences}</p>
          </div>
        )}

        {!compact && post.lifeEvent?.memorialDetails && (
          <div className="border-t border-border/60 pt-3 text-sm">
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

        <div className="-ml-2 flex flex-wrap items-center gap-1 pt-1">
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
          {footerSlot}
        </div>
      </div>
    </div>
  );

  if (compact) {
    return (
      <article aria-labelledby={`post-title-${post.id}`} className="py-5">
        {innerContent}
      </article>
    );
  }

  return (
    <article aria-labelledby={`post-title-${post.id}`}>
      <Card>
        <CardContent className="pt-1">{innerContent}</CardContent>
      </Card>
    </article>
  );
}

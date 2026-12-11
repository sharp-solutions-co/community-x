"use client";

import {
  Baby,
  Briefcase,
  Calendar,
  Clock,
  ExternalLink,
  Flower2,
  GraduationCap,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquare,
  Newspaper,
  Phone,
  Pin,
} from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import {
  formatRelativeTime,
  formatRoleLabel,
  humanizeEnum,
  POST_TYPE_STYLES,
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

function getEventTileParts(iso: string, timeZone?: string) {
  const date = new Date(iso);
  const month = new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone,
  }).format(date);
  const day = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    timeZone,
  }).format(date);
  return { month, day };
}

const typeMeta: Record<
  FeedPostDTO["type"],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  job: { label: "Job", icon: Briefcase },
  event: { label: "Event", icon: Calendar },
  news: { label: "News", icon: Newspaper },
  matrimonial: { label: "Matrimonial", icon: Heart },
  newborn: { label: "Newborn", icon: Baby },
  obituary: { label: "In Memory", icon: Flower2 },
};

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
  const meta = typeMeta[post.type];
  const Icon = meta.icon;
  const typeStyle = POST_TYPE_STYLES[post.type];
  const isPinned = Boolean(post.eventNews?.isPinned);
  const canInteract = post.status === "published" && post.author.isActive;
  const eventTile = post.eventNews?.startsAt
    ? getEventTileParts(post.eventNews.startsAt, timeZone)
    : null;

  return (
    <article aria-labelledby={`post-title-${post.id}`}>
      <Card
        className={cn(
          "relative pt-0 transition-shadow hover:shadow-(--shadow-raised)",
          isPinned && "bg-gradient-to-br from-card to-accent/25"
        )}
      >
        <div
          className={cn("h-1 w-full shrink-0", typeStyle.barClass)}
          aria-hidden="true"
        />

        <CardHeader className="gap-3 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider",
                typeStyle.textClass
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {meta.label}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {isPinned && (
                <Badge variant="default" className="gap-1">
                  <Pin className="size-3" aria-hidden="true" />
                  Pinned
                </Badge>
              )}
              {post.job && (
                <Badge variant="secondary">
                  {post.job.intent === "hiring" ? "Hiring" : "Seeking work"}
                </Badge>
              )}
              {post.matrimonial && (
                <Badge variant="secondary">
                  {post.matrimonial.lookingFor === "bride"
                    ? "Seeking Bride"
                    : "Seeking Groom"}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            {eventTile && (
              <div
                aria-hidden="true"
                className="flex size-13 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50/70 text-center dark:border-amber-900/60 dark:bg-amber-950/40"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  {eventTile.month}
                </span>
                <span className="font-heading text-lg font-bold leading-none text-foreground tabular-nums">
                  {eventTile.day}
                </span>
              </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <CardTitle
                className={
                  compact
                    ? "text-lg leading-snug text-balance sm:text-xl"
                    : "text-2xl leading-snug text-balance sm:text-3xl"
                }
              >
                {compact ? (
                  <h2 id={`post-title-${post.id}`}>
                    <Link
                      href={`/posts/${post.id}`}
                      className="inline-block rounded-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {post.title}
                    </Link>
                  </h2>
                ) : (
                  <h1 id={`post-title-${post.id}`}>{post.title}</h1>
                )}
              </CardTitle>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <UserAvatar
                  userId={post.author.id}
                  name={post.author.name}
                  image={post.author.image}
                  size="xs"
                />
                <span className="font-medium text-foreground">
                  {post.author.name}
                </span>
                {post.author.role !== "USER" && (
                  <Badge variant="outline" className="text-[10px]">
                    {formatRoleLabel(post.author.role)}
                  </Badge>
                )}
                <span aria-hidden="true">·</span>
                <time
                  dateTime={post.createdAt}
                  title={formatShortDate(post.createdAt, timeZone)}
                >
                  {formatRelativeTime(post.createdAt, mounted)}
                </time>
                {!compact && post.author.phoneNumber && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={`tel:${post.author.phoneNumber}`}
                      className="inline-flex items-center gap-1 font-mono text-foreground hover:text-primary hover:underline"
                    >
                      <Phone className="size-3" />
                      {post.author.phoneNumber}
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3.5">
          {post.job && (
            <div className="flex flex-wrap items-center gap-1.5">
              {post.job.companyOrPerson && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <Briefcase className="size-3 text-muted-foreground" />
                  {post.job.companyOrPerson}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                <Clock className="size-3 text-muted-foreground" />
                {humanizeEnum(post.job.workMode)} ·{" "}
                {humanizeEnum(post.job.employmentType)}
              </span>
              {post.job.location && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <MapPin className="size-3 text-muted-foreground" />
                  {post.job.location}
                </span>
              )}
              {post.job.compensation && (
                <span className="inline-flex items-center rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                  {post.job.compensation}
                </span>
              )}
            </div>
          )}

          {post.eventNews && (post.eventNews.startsAt || post.eventNews.venue) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {post.eventNews.startsAt && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <Calendar className="size-3 text-primary" />
                  {formatDateTime(post.eventNews.startsAt, timeZone)}
                  {post.eventNews.endsAt
                    ? ` – ${formatDateTime(post.eventNews.endsAt, timeZone)}`
                    : ""}
                </span>
              )}
              {post.eventNews.venue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <MapPin className="size-3 text-muted-foreground" />
                  {post.eventNews.venue}
                </span>
              )}
            </div>
          )}

          {post.matrimonial && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                Age {post.matrimonial.age} ·{" "}
                {humanizeEnum(post.matrimonial.maritalStatus)}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                Posted for {humanizeEnum(post.matrimonial.postedFor)}
              </span>
              {post.matrimonial.city && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <MapPin className="size-3 text-muted-foreground" />
                  {post.matrimonial.city}
                </span>
              )}
              {post.matrimonial.education && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <GraduationCap className="size-3 text-muted-foreground" />
                  {post.matrimonial.education}
                </span>
              )}
              {post.matrimonial.occupation && (
                <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  {post.matrimonial.occupation}
                </span>
              )}
            </div>
          )}

          {post.lifeEvent && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
                {post.lifeEvent.honoreeName}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                {post.lifeEvent.eventDate}
              </span>
              {post.lifeEvent.familyName && (
                <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  {post.lifeEvent.familyName}
                </span>
              )}
              {post.lifeEvent.location && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                  <MapPin className="size-3 text-muted-foreground" />
                  {post.lifeEvent.location}
                </span>
              )}
            </div>
          )}

          <LinkifiedText
            text={post.body}
            className={cn(
              "whitespace-pre-line text-[15px] leading-relaxed",
              compact
                ? "line-clamp-4 text-foreground/85"
                : "text-foreground"
            )}
          />

          <AttachmentGallery attachments={post.attachments} compact={compact} />

          {!compact && post.job?.contactNote && (
            <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Contact &amp; Application
              </p>
              <p className="mt-1 text-foreground">{post.job.contactNote}</p>
            </div>
          )}

          {!compact && post.matrimonial?.preferences && (
            <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Partner Preferences
              </p>
              <p className="mt-1 text-foreground">{post.matrimonial.preferences}</p>
            </div>
          )}

          {!compact && post.lifeEvent?.memorialDetails && (
            <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Service Details
              </p>
              <p className="mt-1 text-foreground">{post.lifeEvent.memorialDetails}</p>
            </div>
          )}

          {post.externalUrl && isSafeHttpUrl(post.externalUrl) && (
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
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t-0 pt-0">
          <div className="flex items-center gap-1">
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
                className: "min-h-11 gap-1.5 px-3 text-muted-foreground hover:text-foreground",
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
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!compact && (
              <span className="text-xs text-muted-foreground">
                {formatDateTime(post.createdAt, timeZone)}
              </span>
            )}
            {canInteract &&
              currentUserId &&
              currentUserId !== post.author.id && (
                <>
                  <ReportDialog
                    targetType="post"
                    targetId={post.id}
                    iconOnly
                  />
                  {!compact && (
                    <ReportDialog
                      targetType="user"
                      targetId={post.author.id}
                      targetLabel="user"
                    />
                  )}
                </>
              )}
            {footerSlot}
          </div>
        </CardFooter>
      </Card>
    </article>
  );
}

"use client";

import {
  Baby,
  Briefcase,
  Calendar,
  ExternalLink,
  Heart,
  MapPin,
  MessageSquare,
  Newspaper,
  Phone,
  Sparkles,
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
import { formatUrlDisplay, isSafeHttpUrl } from "@/lib/url";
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

const typeMeta: Record<
  FeedPostDTO["type"],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  job: { label: "Job", icon: Briefcase },
  event: { label: "Event", icon: Calendar },
  news: { label: "News", icon: Newspaper },
  matrimonial: { label: "Matrimonial", icon: Heart },
  newborn: { label: "Newborn", icon: Baby },
  obituary: { label: "Obituary", icon: Sparkles },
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

  const canInteract = post.status === "published" && post.author.isActive;

  return (
    <article aria-labelledby={`post-title-${post.id}`}>
      <Card>
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1">
                <Icon className="size-3.5" />
                {meta.label}
              </Badge>
              {post.job && (
                <Badge variant="outline">
                  {post.job.intent === "hiring" ? "Hiring" : "Seeking work"}
                </Badge>
              )}
              {post.eventNews?.isPinned && (
                <Badge variant="default">Pinned</Badge>
              )}
              {post.matrimonial && (
                <Badge variant="outline">
                  {post.matrimonial.lookingFor === "bride"
                    ? "Seeking Bride"
                    : "Seeking Groom"}
                </Badge>
              )}
            </div>
            <time
              dateTime={post.createdAt}
              className="text-xs text-muted-foreground"
            >
              {formatShortDate(post.createdAt, timeZone)}
            </time>
          </div>

          <CardTitle className={compact ? "text-lg leading-snug" : "text-2xl leading-snug"}>
            {compact ? (
              <h2 id={`post-title-${post.id}`}>
                <Link
                  href={`/posts/${post.id}`}
                  className="inline-block rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {post.title}
                </Link>
              </h2>
            ) : (
              <h1 id={`post-title-${post.id}`}>{post.title}</h1>
            )}
          </CardTitle>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>By {post.author.name}</span>
            {post.author.role !== "USER" && (
              <Badge variant="outline" className="text-[11px]">
                {post.author.role}
              </Badge>
            )}
            {post.author.phoneNumber && (
              <span className="inline-flex items-center gap-1 font-mono text-foreground">
                <Phone className="size-3" />
                {post.author.phoneNumber}
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {post.job && (
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              {post.job.companyOrPerson && (
                <Badge variant="outline">{post.job.companyOrPerson}</Badge>
              )}
              <Badge variant="outline">{post.job.workMode}</Badge>
              <Badge variant="outline">
                {post.job.employmentType.replace("_", " ")}
              </Badge>
              {post.job.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {post.job.location}
                </span>
              )}
              {post.job.compensation && (
                <span>Pay: {post.job.compensation}</span>
              )}
            </div>
          )}

          {post.eventNews && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {post.eventNews.startsAt && (
                <span className="inline-flex items-center gap-1 text-foreground">
                  <Calendar className="size-3.5" />
                  {formatDateTime(post.eventNews.startsAt, timeZone)}
                  {post.eventNews.endsAt
                    ? ` – ${formatDateTime(post.eventNews.endsAt, timeZone)}`
                    : ""}
                </span>
              )}
              {post.eventNews.venue && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {post.eventNews.venue}
                </span>
              )}
            </div>
          )}

          {post.matrimonial && (
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="outline">Age {post.matrimonial.age}</Badge>
              <Badge variant="outline">
                Posted for {post.matrimonial.postedFor}
              </Badge>
              <Badge variant="outline">
                {post.matrimonial.maritalStatus.replace("_", " ")}
              </Badge>
              {post.matrimonial.city && (
                <Badge variant="outline">{post.matrimonial.city}</Badge>
              )}
              {post.matrimonial.education && (
                <Badge variant="outline">{post.matrimonial.education}</Badge>
              )}
              {post.matrimonial.occupation && (
                <Badge variant="outline">{post.matrimonial.occupation}</Badge>
              )}
            </div>
          )}

          {post.lifeEvent && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {post.lifeEvent.honoreeName}
              </span>
              <span>Date: {post.lifeEvent.eventDate}</span>
              {post.lifeEvent.familyName && (
                <span>Family: {post.lifeEvent.familyName}</span>
              )}
              {post.lifeEvent.location && (
                <span>{post.lifeEvent.location}</span>
              )}
            </div>
          )}

          <LinkifiedText
            text={post.body}
            className={
              compact
                ? "line-clamp-4 whitespace-pre-line text-sm text-muted-foreground"
                : "whitespace-pre-line text-sm leading-relaxed text-foreground"
            }
          />

          <AttachmentGallery attachments={post.attachments} compact={compact} />

          {!compact && post.job?.contactNote && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm">
              Contact / Apply: {post.job.contactNote}
            </p>
          )}

          {!compact && post.matrimonial?.preferences && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm">
              Partner preferences: {post.matrimonial.preferences}
            </p>
          )}

          {!compact && post.lifeEvent?.memorialDetails && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm">
              Service details: {post.lifeEvent.memorialDetails}
            </p>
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

        <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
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
                className: "min-h-11 gap-1.5 px-3",
              })}
              aria-label={`Comments (${post.commentCount})`}
            >
              <MessageSquare className="size-4" />
              <span className="tabular-nums">{post.commentCount}</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compact ? (
              <Link
                href={`/posts/${post.id}`}
                className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Read full post
              </Link>
            ) : (
              <span className="text-xs text-muted-foreground">
                Posted {formatDateTime(post.createdAt, timeZone)}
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

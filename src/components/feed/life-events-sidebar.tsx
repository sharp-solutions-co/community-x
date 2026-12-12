"use client";

import { Baby, Flower2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { railSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function formatEventShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function LifeEventThumbnail({
  item,
  sizeClass = "size-12",
}: {
  item: LifeEventSidebarItem;
  sizeClass?: string;
}) {
  return (
    <Avatar
      className={cn(
        sizeClass,
        "shrink-0 rounded-md border border-border after:rounded-md"
      )}
    >
      {item.thumbnailUrl && (
        <AvatarImage
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="rounded-md object-cover"
        />
      )}
      <AvatarFallback
        className={cn(
          "rounded-md",
          item.type === "newborn"
            ? "bg-secondary text-secondary-foreground"
            : "bg-muted text-muted-foreground"
        )}
      >
        {item.type === "newborn" ? (
          <Baby className="size-5" aria-hidden="true" />
        ) : (
          <Flower2 className="size-5" aria-hidden="true" />
        )}
      </AvatarFallback>
    </Avatar>
  );
}

function PulseSection({
  title,
  accentClass,
  items,
  onNavigate,
}: {
  title: string;
  accentClass: string;
  items: LifeEventSidebarItem[];
  onNavigate?: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <p className={cn("text-xs font-semibold", accentClass)}>{title}</p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const meta = [
            formatEventShortDate(item.eventDate),
            item.type === "newborn" ? item.familyName : item.location,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <li key={item.id}>
              <Link
                href={`/posts/${item.id}`}
                onClick={onNavigate}
                className="-mx-2 flex min-h-14 items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LifeEventThumbnail item={item} sizeClass="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {item.honoreeName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {meta}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LifeEventsSections({
  newborns,
  obituaries,
  onNavigate,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
  onNavigate?: () => void;
}) {
  return (
    <>
      <PulseSection
        title="New arrivals"
        accentClass="text-primary"
        items={newborns}
        onNavigate={onNavigate}
      />

      {newborns.length > 0 && obituaries.length > 0 && (
        <hr className="border-border" />
      )}

      <PulseSection
        title="In memoriam"
        accentClass="text-muted-foreground"
        items={obituaries}
        onNavigate={onNavigate}
      />
    </>
  );
}

export function LifeEventsSidebar({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  if (newborns.length === 0 && obituaries.length === 0) return null;

  return (
    <aside
      aria-label="Community pulse"
      className="hidden xl:sticky xl:top-20 xl:block"
    >
      <section className={cn(railSurface, "flex flex-col gap-3.5 p-4")}>
        <h2 className="font-heading text-[15px] font-semibold text-foreground">
          Community pulse
        </h2>
        <LifeEventsSections newborns={newborns} obituaries={obituaries} />
      </section>
    </aside>
  );
}

export function LifeEventsSheetTrigger({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  const [open, setOpen] = useState(false);
  const totalCount = newborns.length + obituaries.length;
  if (totalCount === 0) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center gap-2 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:hidden"
          >
            <Baby className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">Community pulse</span>
            <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {totalCount}
            </span>
          </button>
        }
      />

      <DialogContent className="max-h-[85dvh] gap-3 overflow-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Community pulse</DialogTitle>
          <DialogDescription>
            Newborns and in memoriam announcements.
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[65dvh] flex-col gap-3.5 overflow-y-auto px-1">
          <LifeEventsSections
            newborns={newborns}
            obituaries={obituaries}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

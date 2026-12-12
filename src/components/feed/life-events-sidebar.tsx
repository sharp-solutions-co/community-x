"use client";

import { Baby, ChevronRight, Flower2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { railSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

type PulseTab = "all" | "newborn" | "obituary";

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
}: {
  item: LifeEventSidebarItem;
}) {
  return (
    <Avatar className="size-10 shrink-0 rounded-lg border border-border/80 after:rounded-lg">
      {item.thumbnailUrl && (
        <AvatarImage
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="rounded-lg object-cover"
        />
      )}
      <AvatarFallback
        className={cn(
          "rounded-lg",
          item.type === "newborn"
            ? "bg-secondary/70 text-secondary-foreground"
            : "bg-muted text-muted-foreground"
        )}
      >
        {item.type === "newborn" ? (
          <Baby className="size-4" aria-hidden="true" />
        ) : (
          <Flower2 className="size-4" aria-hidden="true" />
        )}
      </AvatarFallback>
    </Avatar>
  );
}

function PulseSection({
  title,
  accentClass,
  items,
  maxVisible,
  onShowAll,
}: {
  title: string;
  accentClass: string;
  items: LifeEventSidebarItem[];
  maxVisible?: number;
  onShowAll?: () => void;
}) {
  if (items.length === 0) return null;

  const visibleItems =
    typeof maxVisible === "number" ? items.slice(0, maxVisible) : items;
  const hasMore =
    typeof maxVisible === "number" && items.length > maxVisible && onShowAll;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-xs font-semibold", accentClass)}>{title}</p>
        {hasMore && (
          <button
            type="button"
            onClick={onShowAll}
            className="text-[11px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            View all ({items.length})
          </button>
        )}
      </div>

      <ul className="flex flex-col gap-0.5">
        {visibleItems.map((item) => {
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
                className="group -mx-2 flex min-h-12 items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LifeEventThumbnail item={item} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-foreground group-hover:text-primary">
                    {item.honoreeName}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                    {meta}
                  </p>
                </div>
                <ChevronRight
                  className="size-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function LifeEventsSidebar({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  const [tab, setTab] = useState<PulseTab>("all");

  if (newborns.length === 0 && obituaries.length === 0) return null;

  const hasBoth = newborns.length > 0 && obituaries.length > 0;
  const totalCount = newborns.length + obituaries.length;

  return (
    <aside
      aria-label="Community pulse"
      className="hidden xl:sticky xl:top-20 xl:block xl:max-h-[calc(100dvh-6.5rem)] xl:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <section className={cn(railSurface, "flex flex-col gap-3 p-4")}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-heading text-[15px] font-semibold text-foreground">
              Community pulse
            </h2>
            <p className="text-xs text-muted-foreground">
              Recent births &amp; memorials
            </p>
          </div>
          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
            {totalCount}
          </span>
        </div>

        {hasBoth && (
          <div
            role="group"
            aria-label="Filter community pulse"
            className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-1 dark:bg-background/60"
          >
            {[
              { value: "all" as const, label: "All" },
              { value: "newborn" as const, label: `Births (${newborns.length})` },
              {
                value: "obituary" as const,
                label: `Memorial (${obituaries.length})`,
              },
            ].map((option) => {
              const active = tab === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTab(option.value)}
                  className={cn(
                    "min-h-8 rounded-md px-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}

        {(tab === "all" || tab === "newborn") && (
          <PulseSection
            title="New arrivals"
            accentClass="text-primary"
            items={newborns}
            maxVisible={tab === "all" && hasBoth ? 3 : undefined}
            onShowAll={() => setTab("newborn")}
          />
        )}

        {tab === "all" && hasBoth && <hr className="border-border" />}

        {(tab === "all" || tab === "obituary") && (
          <PulseSection
            title="In memoriam"
            accentClass="text-muted-foreground"
            items={obituaries}
            maxVisible={tab === "all" && hasBoth ? 3 : undefined}
            onShowAll={() => setTab("obituary")}
          />
        )}
      </section>
    </aside>
  );
}

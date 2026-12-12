import { Baby, Flower2 } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { feedSurface, railSurface } from "@/lib/surface";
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
}: {
  title: string;
  accentClass: string;
  items: LifeEventSidebarItem[];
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

        <PulseSection
          title="New arrivals"
          accentClass="text-primary"
          items={newborns}
        />

        {newborns.length > 0 && obituaries.length > 0 && (
          <hr className="border-border" />
        )}

        <PulseSection
          title="In memoriam"
          accentClass="text-muted-foreground"
          items={obituaries}
        />
      </section>
    </aside>
  );
}

export function LifeEventsStrip({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  const combined = [...newborns, ...obituaries];
  if (combined.length === 0) return null;

  return (
    <section
      aria-label="Community pulse"
      className={cn(feedSurface, "flex flex-col gap-2.5 py-3 xl:hidden")}
    >
      <div className="flex items-center justify-between px-4">
        <h2 className="font-heading text-sm font-semibold text-foreground">
          Community pulse
        </h2>
        <span className="text-xs text-muted-foreground">
          Newborns &amp; In memoriam
        </span>
      </div>

      <ul className="flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {combined.map((item) => (
          <li key={item.id} className="w-20 shrink-0 snap-start">
            <Link
              href={`/posts/${item.id}`}
              aria-label={`${item.honoreeName}, ${item.type === "newborn" ? "new arrival" : "in memoriam"}, ${formatEventShortDate(item.eventDate)}`}
              className="flex min-h-11 flex-col items-center gap-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="relative">
                <LifeEventThumbnail item={item} sizeClass="size-16" />
                <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-sm bg-card text-primary ring-1 ring-border">
                  {item.type === "newborn" ? (
                    <Baby className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Flower2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  )}
                </span>
              </div>
              <span className="line-clamp-2 text-center text-xs font-semibold leading-tight text-foreground">
                {item.honoreeName}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { Baby, Flower2 } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
                className="-mx-2 flex min-h-12 items-center gap-2.5 rounded-md px-2 py-1 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LifeEventThumbnail item={item} sizeClass="size-10" />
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
      className="hidden xl:sticky xl:top-20 xl:block xl:max-h-[calc(100dvh-6.5rem)] xl:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <section className={cn(railSurface, "flex flex-col gap-3 p-4")}>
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

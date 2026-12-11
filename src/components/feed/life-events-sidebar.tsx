import { Baby, ChevronDown, HeartHandshake } from "lucide-react";
import Link from "next/link";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function EventCard({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: LifeEventSidebarItem[];
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        <h2 className="font-heading text-sm font-semibold text-foreground">
          {title}
        </h2>
      </div>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={`/posts/${item.id}`}
              className="-mx-2 flex min-h-11 flex-col justify-center rounded-md px-2 py-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-sm font-semibold text-foreground">
                {item.honoreeName}
              </span>
              <span className="text-xs text-muted-foreground">
                {item.eventDate}
                {item.familyName ? ` · ${item.familyName}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
    <aside aria-label="Community life events" className="flex flex-col gap-4">
      <EventCard
        title="Newborns"
        icon={<Baby className="size-4" aria-hidden="true" />}
        items={newborns}
      />
      <EventCard
        title="In memory"
        icon={<HeartHandshake className="size-4" aria-hidden="true" />}
        items={obituaries}
      />
    </aside>
  );
}

export function LifeEventsDisclosure({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  const total = newborns.length + obituaries.length;
  if (total === 0) return null;

  return (
    <details className="group rounded-xl border border-border bg-card xl:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl px-4 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span>Life events ({total})</span>
        <ChevronDown
          className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col gap-3 border-t border-border p-3">
        <EventCard
          title="Newborns"
          icon={<Baby className="size-4" aria-hidden="true" />}
          items={newborns}
        />
        <EventCard
          title="In memory"
          icon={<HeartHandshake className="size-4" aria-hidden="true" />}
          items={obituaries}
        />
      </div>
    </details>
  );
}

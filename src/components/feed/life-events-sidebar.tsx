import Link from "next/link";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function EventSection({
  title,
  items,
}: {
  title: string;
  items: LifeEventSidebarItem[];
}) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold text-muted-foreground">{title}</h3>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={`/posts/${item.id}`}
              className="flex min-h-10 flex-col justify-center rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-sm font-medium text-foreground">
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
    <aside aria-label="Community life events" className="flex flex-col gap-5">
      <h2 className="text-sm font-semibold text-foreground">Life events</h2>
      <EventSection title="Newborns" items={newborns} />
      <EventSection title="In memory" items={obituaries} />
    </aside>
  );
}

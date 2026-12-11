import { Baby, Flower2 } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function DesktopSection({
  title,
  icon: Icon,
  accentClass,
  items,
  emptyText,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  items: LifeEventSidebarItem[];
  emptyText: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <span
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-lg border",
            accentClass
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h3 className="font-heading text-sm font-semibold text-foreground">
          {title}
        </h3>
      </div>

      {items.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/posts/${item.id}`}
                className="flex min-h-11 flex-col justify-center rounded-lg px-2 py-2 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      )}
    </div>
  );
}

export function LifeEventsSidebar({
  mode = "desktop",
  newborns,
  obituaries,
}: {
  mode?: "mobile" | "desktop";
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  if (mode === "mobile") {
    const hasAny = newborns.length > 0 || obituaries.length > 0;
    if (!hasAny) return null;

    return (
      <aside aria-label="Community life events" className="flex flex-col gap-3">
        {newborns.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-pink-700 dark:text-pink-300">
              <Baby className="size-3.5" aria-hidden="true" />
              Welcome, little ones
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {newborns.map((item) => (
                <Link
                  key={item.id}
                  href={`/posts/${item.id}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-pink-200 bg-pink-50/70 px-3.5 py-1.5 text-xs font-medium text-pink-950 transition-colors hover:bg-pink-100/80 dark:border-pink-900/60 dark:bg-pink-950/40 dark:text-pink-100"
                >
                  <span className="font-semibold">{item.honoreeName}</span>
                  <span className="text-pink-700/80 dark:text-pink-300/80">
                    {item.eventDate}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {obituaries.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Flower2 className="size-3.5" aria-hidden="true" />
              In loving memory
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {obituaries.map((item) => (
                <Link
                  key={item.id}
                  href={`/posts/${item.id}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <span className="font-semibold">{item.honoreeName}</span>
                  <span className="text-muted-foreground">{item.eventDate}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </aside>
    );
  }

  return (
    <aside aria-label="Community life events">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Life Events</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <DesktopSection
            title="Newborn Babies"
            icon={Baby}
            accentClass="border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-900/70 dark:bg-pink-950/50 dark:text-pink-300"
            items={newborns}
            emptyText="No newborn announcements yet."
          />
          <DesktopSection
            title="In Loving Memory"
            icon={Flower2}
            accentClass="border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
            items={obituaries}
            emptyText="No obituary notices yet."
          />
        </CardContent>
      </Card>
    </aside>
  );
}

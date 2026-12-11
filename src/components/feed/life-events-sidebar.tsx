import { Baby, ChevronDown, Sparkles } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function SidebarSection({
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
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-lg border",
              accentClass
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {items.map((item, idx) => (
              <li key={item.id} className="flex flex-col gap-1">
                {idx > 0 && <Separator className="my-1" />}
                <Link
                  href={`/posts/${item.id}`}
                  className="inline-flex min-h-11 flex-col justify-center rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      </CardContent>
    </Card>
  );
}

export function LifeEventsSidebar({
  newborns,
  obituaries,
}: {
  newborns: LifeEventSidebarItem[];
  obituaries: LifeEventSidebarItem[];
}) {
  return (
    <aside aria-label="Community life events" className="flex flex-col gap-4">
      <div className="lg:hidden">
        <details className="group rounded-xl border bg-card p-3 shadow-2xs">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
            <span>Newborn Babies & Obituaries</span>
            <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              <span>
                {newborns.length} births · {obituaries.length} memorials
              </span>
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <SidebarSection
              title="Newborn Babies"
              icon={Baby}
              accentClass="border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-900/70 dark:bg-pink-950/50 dark:text-pink-300"
              items={newborns}
              emptyText="No newborn announcements yet."
            />
            <SidebarSection
              title="In Memory"
              icon={Sparkles}
              accentClass="border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
              items={obituaries}
              emptyText="No obituary notices yet."
            />
          </div>
        </details>
      </div>

      <div className="hidden lg:flex lg:flex-col lg:gap-4">
        <SidebarSection
          title="Newborn Babies"
          icon={Baby}
          accentClass="border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-900/70 dark:bg-pink-950/50 dark:text-pink-300"
          items={newborns}
          emptyText="No newborn announcements yet."
        />
        <SidebarSection
          title="In Memory"
          icon={Sparkles}
          accentClass="border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
          items={obituaries}
          emptyText="No obituary notices yet."
        />
      </div>
    </aside>
  );
}

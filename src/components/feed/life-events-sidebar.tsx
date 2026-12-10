import { Baby, Sparkles } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { LifeEventSidebarItem } from "@/modules/feed/queries";

function SidebarSection({
  title,
  icon: Icon,
  items,
  emptyText,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: LifeEventSidebarItem[];
  emptyText: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4 text-primary" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item, idx) => (
              <li key={item.id} className="flex flex-col gap-1">
                {idx > 0 && <Separator className="mb-2" />}
                <Link
                  href={`/posts/${item.id}`}
                  className="inline-flex min-h-11 flex-col justify-center rounded-sm py-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        <details className="rounded-xl border bg-card p-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
            <span>Newborn Babies & Obituaries</span>
            <span className="text-xs font-normal text-muted-foreground">
              {newborns.length} births · {obituaries.length} memorials
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <SidebarSection
              title="Newborn Babies"
              icon={Baby}
              items={newborns}
              emptyText="No newborn announcements yet."
            />
            <SidebarSection
              title="In Memory"
              icon={Sparkles}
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
          items={newborns}
          emptyText="No newborn announcements yet."
        />
        <SidebarSection
          title="In Memory"
          icon={Sparkles}
          items={obituaries}
          emptyText="No obituary notices yet."
        />
      </div>
    </aside>
  );
}

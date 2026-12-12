import { NewMembersRail } from "@/components/new-members";
import type { ShellData } from "@/lib/shell-data";
import { railSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { NewMemberItem } from "@/modules/feed/queries";

export function LeftProfileRail({
  data,
  newMembers = [],
}: {
  data: ShellData;
  newMembers?: NewMemberItem[];
}) {
  return (
    <aside
      aria-label="Community members"
      className="hidden lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:gap-3 lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {data.isBanned && (
        <section
          className={cn(
            railSurface,
            "shrink-0 border-destructive/30 p-3.5 text-xs text-muted-foreground"
          )}
        >
          Your account is currently suspended from posting or messaging.
        </section>
      )}

      {!data.user && (
        <section className={cn(railSurface, "shrink-0 p-4")}>
          <h2 className="font-heading text-[15px] font-semibold text-foreground">
            Community X
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Connect with family, neighbors, jobs, events, and community milestones.
          </p>
        </section>
      )}

      <NewMembersRail
        members={newMembers}
        viewerId={data.user?.id ?? null}
        isBanned={data.isBanned}
      />

      {data.user && !data.isBanned && newMembers.length === 0 && (
        <section className={cn(railSurface, "shrink-0 p-4")}>
          <h2 className="font-heading text-[15px] font-semibold text-foreground">
            New members
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Recent community arrivals will appear here so you can say hello.
          </p>
        </section>
      )}
    </aside>
  );
}

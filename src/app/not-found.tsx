import { Home, SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-16">
      <EmptyState
        icon={<SearchX />}
        title="Page not found"
        description="This page or post may have been removed or the link is no longer valid."
        action={
          <Link
            href="/"
            className={cn(buttonVariants({ variant: "default" }), "gap-2")}
          >
            <Home className="size-4" />
            <span>Back to community feed</span>
          </Link>
        }
        className="w-full"
      />
    </div>
  );
}

"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-16">
      <EmptyState
        icon={<AlertTriangle />}
        title="Something went wrong"
        description="An unexpected error occurred while loading this page. Try again or head back to the feed."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button type="button" onClick={reset} className="gap-2">
              <RotateCcw className="size-4" />
              <span>Try again</span>
            </Button>
            <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
              Go home
            </Link>
          </div>
        }
        className="w-full"
      />
    </div>
  );
}

import type { FeedPostDTO } from "@/modules/feed/queries";

export const POST_TYPE_STYLES: Record<
  FeedPostDTO["type"],
  {
    badgeClass: string;
    accentBorderClass: string;
    surfaceClass: string;
  }
> = {
  job: {
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/70 dark:bg-sky-950/60 dark:text-sky-200",
    accentBorderClass: "border-l-sky-500",
    surfaceClass: "bg-sky-50/50 dark:bg-sky-950/20",
  },
  event: {
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-200",
    accentBorderClass: "border-l-amber-500",
    surfaceClass: "bg-amber-50/50 dark:bg-amber-950/20",
  },
  news: {
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-200",
    accentBorderClass: "border-l-emerald-500",
    surfaceClass: "bg-emerald-50/50 dark:bg-emerald-950/20",
  },
  matrimonial: {
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200",
    accentBorderClass: "border-l-rose-500",
    surfaceClass: "bg-rose-50/50 dark:bg-rose-950/20",
  },
  newborn: {
    badgeClass:
      "border-pink-200 bg-pink-50 text-pink-800 dark:border-pink-900/70 dark:bg-pink-950/60 dark:text-pink-200",
    accentBorderClass: "border-l-pink-500",
    surfaceClass: "bg-pink-50/50 dark:bg-pink-950/20",
  },
  obituary: {
    badgeClass:
      "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200",
    accentBorderClass: "border-l-slate-500",
    surfaceClass: "bg-slate-100/60 dark:bg-slate-900/30",
  },
};

export function formatRelativeTime(iso: string, mounted: boolean): string {
  const date = new Date(iso);
  if (!mounted) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diffSeconds / 86400), "day");

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

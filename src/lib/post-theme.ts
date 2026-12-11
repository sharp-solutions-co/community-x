import type { FeedPostDTO } from "@/modules/feed/queries";

export const POST_TYPE_STYLES: Record<
  FeedPostDTO["type"],
  {
    label: string;
    badgeClass: string;
    textClass: string;
    barClass: string;
    accentBorderClass: string;
    surfaceClass: string;
  }
> = {
  job: {
    label: "Job",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/70 dark:bg-sky-950/60 dark:text-sky-200",
    textClass: "text-sky-700 dark:text-sky-300",
    barClass: "bg-sky-500",
    accentBorderClass: "border-l-4 border-l-sky-500",
    surfaceClass: "bg-sky-50/50 dark:bg-sky-950/20",
  },
  event: {
    label: "Event",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-200",
    textClass: "text-amber-700 dark:text-amber-300",
    barClass: "bg-amber-500",
    accentBorderClass: "border-l-4 border-l-amber-500",
    surfaceClass: "bg-amber-50/50 dark:bg-amber-950/20",
  },
  news: {
    label: "News",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-200",
    textClass: "text-emerald-700 dark:text-emerald-300",
    barClass: "bg-emerald-500",
    accentBorderClass: "border-l-4 border-l-emerald-500",
    surfaceClass: "bg-emerald-50/50 dark:bg-emerald-950/20",
  },
  matrimonial: {
    label: "Matrimonial",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200",
    textClass: "text-rose-700 dark:text-rose-300",
    barClass: "bg-rose-500",
    accentBorderClass: "border-l-4 border-l-rose-500",
    surfaceClass: "bg-rose-50/50 dark:bg-rose-950/20",
  },
  newborn: {
    label: "Newborn",
    badgeClass:
      "border-pink-200 bg-pink-50 text-pink-800 dark:border-pink-900/70 dark:bg-pink-950/60 dark:text-pink-200",
    textClass: "text-pink-700 dark:text-pink-300",
    barClass: "bg-pink-500",
    accentBorderClass: "border-l-4 border-l-pink-500",
    surfaceClass: "bg-pink-50/50 dark:bg-pink-950/20",
  },
  obituary: {
    label: "Obituary",
    badgeClass:
      "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200",
    textClass: "text-slate-600 dark:text-slate-400",
    barClass: "bg-slate-400 dark:bg-slate-600",
    accentBorderClass: "border-l-4 border-l-slate-400 dark:border-l-slate-600",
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

export function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return "Member";
  if (role === "ADMIN") return "Admin";
  if (role === "MODERATOR") return "Moderator";
  if (role === "USER") return "Member";
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

export function humanizeEnum(value: string): string {
  return value
    .split("_")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
}

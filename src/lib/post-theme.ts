import type { FeedPostDTO } from "@/modules/feed/queries";

export const POST_TYPE_LABELS: Record<FeedPostDTO["type"], string> = {
  general: "Post",
  job: "Job",
  event: "Event",
  news: "News",
  matrimonial: "Matrimonial",
  newborn: "Newborn",
  obituary: "In memory",
};

export const POST_TYPE_BADGE_CLASSES: Record<FeedPostDTO["type"], string> = {
  general: "bg-surface-container text-muted-foreground border border-border",
  job: "bg-surface-container text-muted-foreground border border-border",
  news: "bg-surface-container text-muted-foreground border border-border",
  event: "bg-secondary text-secondary-foreground",
  matrimonial: "bg-tertiary-container text-on-tertiary-container",
  newborn: "bg-success-container text-on-success-container",
  obituary: "bg-surface-container text-muted-foreground border border-border",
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

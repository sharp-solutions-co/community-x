const AVATAR_URL_PATTERN =
  /^\/api\/media\/avatars\/([a-zA-Z0-9_-]+)\?v=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const AVATAR_KEY_PATTERN =
  /^media\/avatars\/([a-zA-Z0-9_-]+)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/i;

export function buildAvatarStorageKey(userId: string, versionUuid: string): string {
  return `media/avatars/${userId}/${versionUuid}.webp`;
}

export function buildAvatarUrl(userId: string, versionUuid: string): string {
  return `/api/media/avatars/${userId}?v=${versionUuid}`;
}

export function parseAvatarStorageKey(
  storageKey: string
): { userId: string; versionUuid: string } | null {
  const match = AVATAR_KEY_PATTERN.exec(storageKey);
  if (!match) return null;
  return { userId: match[1], versionUuid: match[2] };
}

export function parseAvatarUrl(
  url: string | null | undefined
): { userId: string; versionUuid: string } | null {
  if (!url) return null;
  const match = AVATAR_URL_PATTERN.exec(url);
  if (!match) return null;
  return { userId: match[1], versionUuid: match[2] };
}

export function isValidAvatarUrl(
  url: string,
  expectedUserId?: string
): boolean {
  const parsed = parseAvatarUrl(url);
  if (!parsed) return false;
  if (expectedUserId && parsed.userId !== expectedUserId) return false;
  return true;
}

export function getAvatarInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-200",
  "bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200",
  "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200",
  "bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200",
] as const;

export function getAvatarToneClass(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % AVATAR_TONES.length;
  return AVATAR_TONES[index];
}

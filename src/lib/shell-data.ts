import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth";
import {
  canPublishOfficialPost,
  isActivelyBanned,
  isModeratorOrAdmin,
} from "@/lib/permissions";
import { getPendingTrustedContactRequestCount } from "@/modules/contacts/queries";
import { getUnreadDmCount } from "@/modules/dm/queries";
import { getModerationBadgeCounts } from "@/modules/moderation/queries";

export type ShellData = {
  user: {
    id: string;
    name: string;
    image: string | null;
    role: string;
  } | null;
  isBanned: boolean;
  canMod: boolean;
  canPublishOfficial: boolean;
  pendingContactsCount: number;
  unreadDmCount: number;
  totalModCount: number;
};

export const getShellData = cache(async (): Promise<ShellData> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return {
      user: null,
      isBanned: false,
      canMod: false,
      canPublishOfficial: false,
      pendingContactsCount: 0,
      unreadDmCount: 0,
      totalModCount: 0,
    };
  }

  const isBanned = isActivelyBanned(session.user);
  const canMod = !isBanned && isModeratorOrAdmin(session.user.role);
  const canPublishOfficial = !isBanned && canPublishOfficialPost(session.user.role);

  const [pendingContactsCount, unreadDmCount, modCounts] = await Promise.all([
    !isBanned
      ? getPendingTrustedContactRequestCount(session.user.id).catch(
          (err: unknown) => {
            console.error("Failed to load pending contacts count:", err);
            return 0;
          }
        )
      : Promise.resolve(0),
    !isBanned
      ? getUnreadDmCount(session.user.id).catch((err: unknown) => {
          console.error("Failed to load unread DM count:", err);
          return 0;
        })
      : Promise.resolve(0),
    canMod
      ? getModerationBadgeCounts().catch((err: unknown) => {
          console.error("Failed to load moderation badge counts:", err);
          return { pendingCount: 0, openReportsCount: 0 };
        })
      : Promise.resolve({ pendingCount: 0, openReportsCount: 0 }),
  ]);

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      image: !isBanned ? (session.user.image ?? null) : null,
      role: session.user.role ?? "USER",
    },
    isBanned,
    canMod,
    canPublishOfficial,
    pendingContactsCount,
    unreadDmCount,
    totalModCount: modCounts.pendingCount + modCounts.openReportsCount,
  };
});

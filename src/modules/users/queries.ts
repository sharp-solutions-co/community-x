import { and, count, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { posts, trustedContacts, user, userBlocks } from "@/db/schema";
import { canonicalPair } from "@/lib/pair";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import { canViewPhone } from "@/modules/auth/privacy";
import type { ContactMemberSearchStatus } from "@/modules/contacts/queries";

export type PublicUserProfileConnectionStatus =
  | "self"
  | ContactMemberSearchStatus;

export type PublicUserProfileDTO = {
  id: string;
  name: string;
  image: string | null;
  role: string;
  isActive: boolean;
  joinedAt: string;
  postCount: number;
  phoneNumber: string | null;
  connectionStatus: PublicUserProfileConnectionStatus;
  connectionId: string | null;
  isBlocked: boolean;
};

export async function getPublicUserProfile(
  profileUserId: string,
  viewerId: string | null,
  options?: { viewerRole?: string | null }
): Promise<PublicUserProfileDTO | null> {
  const trimmedId = profileUserId.trim();
  if (!trimmedId) return null;

  const [target] = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      phoneNumber: user.phoneNumber,
      phoneVisibility: user.phoneVisibility,
      banned: user.banned,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(eq(user.id, trimmedId))
    .limit(1);

  if (!target) return null;

  const isActive = !isActivelyBanned(target);
  const canViewSuspended = isModeratorOrAdmin(options?.viewerRole);

  if (!isActive && !canViewSuspended) {
    return null;
  }

  const isSelf = Boolean(viewerId && viewerId === target.id);

  const [postCountRows, blockRows, contactRows] = await Promise.all([
    db
      .select({ total: count() })
      .from(posts)
      .where(
        and(
          eq(posts.authorId, target.id),
          eq(posts.status, "published"),
          isNull(posts.deletedAt)
        )
      ),
    viewerId && !isSelf
      ? db
          .select({ blockerId: userBlocks.blockerId })
          .from(userBlocks)
          .where(
            or(
              and(
                eq(userBlocks.blockerId, viewerId),
                eq(userBlocks.blockedId, target.id)
              ),
              and(
                eq(userBlocks.blockerId, target.id),
                eq(userBlocks.blockedId, viewerId)
              )
            )
          )
          .limit(1)
      : Promise.resolve([]),
    viewerId && !isSelf
      ? (() => {
          const [lowId, highId] = canonicalPair(viewerId, target.id);
          return db
            .select({
              id: trustedContacts.id,
              status: trustedContacts.status,
              requesterUserId: trustedContacts.requesterUserId,
            })
            .from(trustedContacts)
            .where(
              and(
                eq(trustedContacts.userLowId, lowId),
                eq(trustedContacts.userHighId, highId)
              )
            )
            .limit(1);
        })()
      : Promise.resolve([]),
  ]);

  const isBlocked = blockRows.length > 0;
  const contactRow = contactRows[0];

  let connectionStatus: PublicUserProfileConnectionStatus = isSelf
    ? "self"
    : "none";
  let connectionId: string | null = null;

  if (!isSelf && !isBlocked && contactRow) {
    if (contactRow.status === "accepted") {
      connectionStatus = "accepted";
      connectionId = contactRow.id;
    } else if (contactRow.status === "pending") {
      connectionStatus =
        contactRow.requesterUserId === viewerId
          ? "pending_outgoing"
          : "pending_incoming";
      connectionId = contactRow.id;
    }
  }

  const canSeePhone =
    !isBlocked &&
    isActive &&
    canViewPhone(
      viewerId,
      { id: target.id, phoneVisibility: target.phoneVisibility },
      { isTrustedContact: connectionStatus === "accepted" }
    );

  const postCount = Number(postCountRows[0]?.total ?? 0);

  return {
    id: target.id,
    name: target.name,
    image: isActive ? target.image : null,
    role: target.role,
    isActive,
    joinedAt: target.createdAt.toISOString(),
    postCount,
    phoneNumber: canSeePhone ? target.phoneNumber : null,
    connectionStatus,
    connectionId,
    isBlocked,
  };
}

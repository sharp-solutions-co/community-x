import { and, count, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { trustedContacts, user, userBlocks } from "@/db/schema";
import { normalizePhoneE164 } from "@/lib/phone";
import { canViewPhone } from "@/modules/auth/privacy";

export type TrustedContactDTO = {
  id: string;
  userId: string;
  name: string;
  image: string | null;
  role: string;
  phoneNumber: string | null;
  connectedAt: string;
};

export type TrustedContactRequestDTO = {
  id: string;
  direction: "incoming" | "outgoing";
  counterpartUserId: string;
  counterpartName: string;
  counterpartImage: string | null;
  message: string | null;
  createdAt: string;
};

export type ContactMemberSearchStatus =
  | "none"
  | "accepted"
  | "pending_outgoing"
  | "pending_incoming";

export type ContactMemberSearchResultDTO = {
  id: string;
  name: string;
  image: string | null;
  role: string;
  connectionStatus: ContactMemberSearchStatus;
};

const activeCounterpartSql = sql`NOT (
  ${user.banned} = true
  AND (
    ${user.banExpires} IS NULL
    OR (${user.banExpires} AT TIME ZONE 'UTC') >= NOW()
  )
)`;

function notBlockedBetween(viewerId: string) {
  return sql`NOT EXISTS (
    SELECT 1 FROM ${userBlocks} ub
    WHERE (ub.blocker_id = ${viewerId} AND ub.blocked_id = ${user.id})
       OR (ub.blocker_id = ${user.id} AND ub.blocked_id = ${viewerId})
  )`;
}

export async function getTrustedContactUserIds(
  viewerId: string,
  candidateUserIds?: string[],
  executor: Pick<typeof db, "select"> = db
): Promise<Set<string>> {
  if (candidateUserIds && candidateUserIds.length === 0) {
    return new Set();
  }

  const pairMatch = candidateUserIds
    ? or(
        and(
          eq(trustedContacts.userLowId, viewerId),
          inArray(trustedContacts.userHighId, candidateUserIds)
        ),
        and(
          eq(trustedContacts.userHighId, viewerId),
          inArray(trustedContacts.userLowId, candidateUserIds)
        )
      )
    : or(
        eq(trustedContacts.userLowId, viewerId),
        eq(trustedContacts.userHighId, viewerId)
      );

  const otherIdExpr = sql<string>`CASE
    WHEN ${trustedContacts.userLowId} = ${viewerId} THEN ${trustedContacts.userHighId}
    ELSE ${trustedContacts.userLowId}
  END`;

  const rows = await executor
    .select({
      otherId: otherIdExpr,
    })
    .from(trustedContacts)
    .innerJoin(user, eq(user.id, otherIdExpr))
    .where(
      and(
        eq(trustedContacts.status, "accepted"),
        pairMatch,
        activeCounterpartSql,
        notBlockedBetween(viewerId)
      )
    );

  return new Set(rows.map((r) => r.otherId));
}

export async function getPendingTrustedContactRequestCount(
  userId: string
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(trustedContacts)
    .innerJoin(user, eq(user.id, trustedContacts.requesterUserId))
    .where(
      and(
        eq(trustedContacts.recipientUserId, userId),
        eq(trustedContacts.status, "pending"),
        activeCounterpartSql,
        notBlockedBetween(userId)
      )
    );

  return Number(row?.total ?? 0);
}

export async function getTrustedContactsList(
  viewerId: string
): Promise<TrustedContactDTO[]> {
  const otherIdExpr = sql<string>`CASE
    WHEN ${trustedContacts.userLowId} = ${viewerId} THEN ${trustedContacts.userHighId}
    ELSE ${trustedContacts.userLowId}
  END`;

  const rows = await db
    .select({
      id: trustedContacts.id,
      userId: user.id,
      name: user.name,
      image: user.image,
      role: user.role,
      phoneNumber: user.phoneNumber,
      phoneVisibility: user.phoneVisibility,
      respondedAt: trustedContacts.respondedAt,
      createdAt: trustedContacts.createdAt,
    })
    .from(trustedContacts)
    .innerJoin(user, eq(user.id, otherIdExpr))
    .where(
      and(
        eq(trustedContacts.status, "accepted"),
        or(
          eq(trustedContacts.userLowId, viewerId),
          eq(trustedContacts.userHighId, viewerId)
        ),
        activeCounterpartSql,
        notBlockedBetween(viewerId)
      )
    )
    .orderBy(user.name, trustedContacts.id);

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.name,
    image: row.image,
    role: row.role,
    phoneNumber: canViewPhone(
      viewerId,
      { id: row.userId, phoneVisibility: row.phoneVisibility },
      { isTrustedContact: true }
    )
      ? row.phoneNumber
      : null,
    connectedAt: (row.respondedAt ?? row.createdAt).toISOString(),
  }));
}

export async function getTrustedContactRequests(viewerId: string): Promise<{
  incoming: TrustedContactRequestDTO[];
  outgoing: TrustedContactRequestDTO[];
}> {
  const counterpartExpr = sql<string>`CASE
    WHEN ${trustedContacts.requesterUserId} = ${viewerId} THEN ${trustedContacts.recipientUserId}
    ELSE ${trustedContacts.requesterUserId}
  END`;

  const rows = await db
    .select({
      id: trustedContacts.id,
      requesterUserId: trustedContacts.requesterUserId,
      recipientUserId: trustedContacts.recipientUserId,
      message: trustedContacts.message,
      createdAt: trustedContacts.createdAt,
      counterpartId: user.id,
      counterpartName: user.name,
      counterpartImage: user.image,
    })
    .from(trustedContacts)
    .innerJoin(user, eq(user.id, counterpartExpr))
    .where(
      and(
        eq(trustedContacts.status, "pending"),
        or(
          eq(trustedContacts.recipientUserId, viewerId),
          eq(trustedContacts.requesterUserId, viewerId)
        ),
        activeCounterpartSql,
        notBlockedBetween(viewerId)
      )
    )
    .orderBy(desc(trustedContacts.createdAt), desc(trustedContacts.id))
    .limit(100);

  const incoming: TrustedContactRequestDTO[] = [];
  const outgoing: TrustedContactRequestDTO[] = [];

  for (const row of rows) {
    const item: TrustedContactRequestDTO = {
      id: row.id,
      direction:
        row.recipientUserId === viewerId ? "incoming" : "outgoing",
      counterpartUserId: row.counterpartId,
      counterpartName: row.counterpartName,
      counterpartImage: row.counterpartImage,
      message: row.message,
      createdAt: row.createdAt.toISOString(),
    };
    if (item.direction === "incoming") {
      incoming.push(item);
    } else {
      outgoing.push(item);
    }
  }

  return { incoming, outgoing };
}

export async function searchCommunityMembersForContacts(
  viewerId: string,
  rawQuery: string,
  viewerRole?: string | null
): Promise<ContactMemberSearchResultDTO[]> {
  const trimmed = rawQuery.replace(/\0/g, "").trim().slice(0, 80);
  if (trimmed.length < 2) return [];

  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");
  const normalizedPhone = normalizePhoneE164(trimmed);
  const nameCondition = ilike(user.name, `%${escaped}%`);

  const members = await db.transaction(
    async (tx) => {
      let allowAdminPhoneMatch = false;
      let authorizedPhoneOwnerId: string | null = null;
      let requiresPublicVisibility = false;

      if (normalizedPhone) {
        if (viewerRole === "ADMIN") {
          allowAdminPhoneMatch = true;
        } else {
          const [phoneOwner] = await tx
            .select({
              id: user.id,
              phoneVisibility: user.phoneVisibility,
            })
            .from(user)
            .where(eq(user.phoneNumber, normalizedPhone))
            .limit(1);

          if (phoneOwner) {
            if (phoneOwner.phoneVisibility === "public") {
              authorizedPhoneOwnerId = phoneOwner.id;
              requiresPublicVisibility = true;
            } else {
              const connected = await getTrustedContactUserIds(
                viewerId,
                [phoneOwner.id],
                tx
              );
              if (connected.has(phoneOwner.id)) {
                authorizedPhoneOwnerId = phoneOwner.id;
              }
            }
          }
        }
      }

      const phoneCondition =
        normalizedPhone && allowAdminPhoneMatch
          ? eq(user.phoneNumber, normalizedPhone)
          : normalizedPhone && authorizedPhoneOwnerId
            ? requiresPublicVisibility
              ? and(
                  eq(user.id, authorizedPhoneOwnerId),
                  eq(user.phoneNumber, normalizedPhone),
                  eq(user.phoneVisibility, "public")
                )
              : and(
                  eq(user.id, authorizedPhoneOwnerId),
                  eq(user.phoneNumber, normalizedPhone)
                )
            : null;

      const matchCondition = phoneCondition
        ? or(phoneCondition, nameCondition)
        : nameCondition;

      return tx
        .select({
          id: user.id,
          name: user.name,
          image: user.image,
          role: user.role,
        })
        .from(user)
        .where(
          and(
            ne(user.id, viewerId),
            activeCounterpartSql,
            notBlockedBetween(viewerId),
            matchCondition
          )
        )
        .orderBy(user.name)
        .limit(15);
    },
    { accessMode: "read only" }
  );

  if (members.length === 0) return [];

  const candidateIds = members.map((m) => m.id);
  const existingRows = await db
    .select({
      userLowId: trustedContacts.userLowId,
      userHighId: trustedContacts.userHighId,
      requesterUserId: trustedContacts.requesterUserId,
      status: trustedContacts.status,
    })
    .from(trustedContacts)
    .where(
      or(
        and(
          eq(trustedContacts.userLowId, viewerId),
          inArray(trustedContacts.userHighId, candidateIds)
        ),
        and(
          eq(trustedContacts.userHighId, viewerId),
          inArray(trustedContacts.userLowId, candidateIds)
        )
      )
    );

  const statusByUserId = new Map<string, ContactMemberSearchStatus>();
  for (const row of existingRows) {
    const [lowId, highId] = [row.userLowId, row.userHighId];
    const otherId = lowId === viewerId ? highId : lowId;
    if (row.status === "accepted") {
      statusByUserId.set(otherId, "accepted");
    } else if (row.status === "pending") {
      statusByUserId.set(
        otherId,
        row.requesterUserId === viewerId
          ? "pending_outgoing"
          : "pending_incoming"
      );
    }
  }

  return members.map((m) => ({
    ...m,
    connectionStatus: statusByUserId.get(m.id) ?? "none",
  }));
}

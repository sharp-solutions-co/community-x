import { and, count, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  familyConnectionRequests,
  familyEdges,
  familyNodes,
  user,
} from "@/db/schema";
import { normalizePhoneE164 } from "@/lib/phone";
import { canViewPhone } from "@/modules/auth/privacy";

export const TREE_MAX_DEPTH = 4;
export const FAMILY_PHONE_DEPTH = 3;

export type FamilyTreeNodeDTO = {
  id: string;
  kind: "user" | "placeholder";
  userId: string | null;
  managedByUserId: string | null;
  displayName: string;
  gender: "male" | "female" | "other" | "unknown";
  birthYear: number | null;
  deathYear: number | null;
  isDeceased: boolean;
  notes: string | null;
  phoneNumber: string | null;
  depth: number;
  canFocus: boolean;
};

export type FamilyTreeEdgeDTO = {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationType: "parent_of" | "spouse_of" | "sibling_of";
};

export type FamilyTreeGraphDTO = {
  viewerNodeId: string;
  focalNodeId: string;
  maxDepth: number;
  nodes: FamilyTreeNodeDTO[];
  edges: FamilyTreeEdgeDTO[];
};

export type FamilyRequestDTO = {
  id: string;
  direction: "incoming" | "outgoing";
  relationType: "parent_of" | "spouse_of" | "sibling_of";
  fromNodeId: string;
  toNodeId: string;
  fromNodeName: string;
  toNodeName: string;
  counterpartName: string;
  message: string | null;
  createdAt: string;
};

export type MemberSearchResultDTO = {
  id: string;
  name: string;
  role: string;
};

export async function ensureUserFamilyNode(
  userId: string,
  displayName: string
): Promise<string> {
  await db
    .insert(familyNodes)
    .values({
      kind: "user",
      userId,
      managedByUserId: userId,
      displayName,
    })
    .onConflictDoNothing({ target: familyNodes.userId });

  const [row] = await db
    .select({ id: familyNodes.id })
    .from(familyNodes)
    .where(eq(familyNodes.userId, userId))
    .limit(1);

  if (!row) {
    throw new Error("Could not resolve family node.");
  }

  return row.id;
}

export async function getConnectedFamilyUserIds(
  viewerId: string,
  candidateUserIds?: string[],
  maxDepth = FAMILY_PHONE_DEPTH
): Promise<Set<string>> {
  if (candidateUserIds && candidateUserIds.length === 0) {
    return new Set();
  }

  const [viewerNode] = await db
    .select({ id: familyNodes.id })
    .from(familyNodes)
    .where(eq(familyNodes.userId, viewerId))
    .limit(1);

  if (!viewerNode) {
    return new Set();
  }

  const safeDepth = Math.min(Math.max(Math.trunc(maxDepth), 1), TREE_MAX_DEPTH);

  const result = await db.execute<{ user_id: string }>(sql`
    WITH RECURSIVE
    bidir_edges AS (
      SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
      UNION ALL
      SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
    ),
    tree AS (
      SELECT ${viewerNode.id}::uuid AS node_id, 0 AS depth
      UNION
      SELECT e.dst_id AS node_id, t.depth + 1 AS depth
      FROM tree t
      JOIN bidir_edges e ON e.src_id = t.node_id
      WHERE t.depth < ${safeDepth}
    )
    SELECT DISTINCT fn.user_id
    FROM tree t
    JOIN family_nodes fn ON fn.id = t.node_id
    JOIN "user" u ON u.id = fn.user_id
    WHERE fn.user_id IS NOT NULL
      AND fn.user_id <> ${viewerId}
      AND (u.banned = false OR (u.ban_expires IS NOT NULL AND u.ban_expires < NOW()))
  `);

  const allConnected = new Set(result.rows.map((r) => r.user_id));
  if (!candidateUserIds || candidateUserIds.length === 0) {
    return allConnected;
  }

  const filtered = new Set<string>();
  for (const id of candidateUserIds) {
    if (allConnected.has(id)) {
      filtered.add(id);
    }
  }
  return filtered;
}

async function isNodeWithinReach(
  rootNodeId: string,
  targetNodeId: string,
  maxDepth = TREE_MAX_DEPTH
): Promise<boolean> {
  if (rootNodeId === targetNodeId) return true;
  const result = await db.execute<{ node_id: string }>(sql`
    WITH RECURSIVE
    bidir_edges AS (
      SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
      UNION ALL
      SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
    ),
    tree AS (
      SELECT ${rootNodeId}::uuid AS node_id, 0 AS depth
      UNION
      SELECT e.dst_id AS node_id, t.depth + 1 AS depth
      FROM tree t
      JOIN bidir_edges e ON e.src_id = t.node_id
      WHERE t.depth < ${maxDepth}
    )
    SELECT node_id FROM tree WHERE node_id = ${targetNodeId}::uuid LIMIT 1
  `);
  return result.rows.length > 0;
}

export async function getFamilyTreeGraph({
  viewerId,
  viewerName,
  focalNodeId,
  maxDepth = 3,
}: {
  viewerId: string;
  viewerName: string;
  focalNodeId?: string | null;
  maxDepth?: number;
}): Promise<FamilyTreeGraphDTO> {
  const viewerNodeId = await ensureUserFamilyNode(viewerId, viewerName);
  const safeDepth = Math.min(Math.max(Math.trunc(maxDepth), 1), TREE_MAX_DEPTH);

  let resolvedFocalId = viewerNodeId;
  if (
    focalNodeId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      focalNodeId
    )
  ) {
    const normalizedFocalId = focalNodeId.toLowerCase();
    const allowed = await isNodeWithinReach(
      viewerNodeId,
      normalizedFocalId,
      TREE_MAX_DEPTH
    );
    if (allowed) {
      resolvedFocalId = normalizedFocalId;
    }
  }

  const reachableResult = await db.execute<{
    id: string;
    kind: "user" | "placeholder";
    user_id: string | null;
    managed_by_user_id: string | null;
    display_name: string;
    user_name: string | null;
    phone_number: string | null;
    phone_visibility: "public" | "private" | null;
    gender: "male" | "female" | "other" | "unknown";
    birth_year: number | null;
    death_year: number | null;
    is_deceased: boolean;
    notes: string | null;
    depth: number;
  }>(sql`
    WITH RECURSIVE
    bidir_edges AS (
      SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
      UNION ALL
      SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
    ),
    tree AS (
      SELECT
        ${resolvedFocalId}::uuid AS node_id,
        0 AS depth
      UNION
      SELECT
        e.dst_id AS node_id,
        t.depth + 1 AS depth
      FROM tree t
      JOIN bidir_edges e ON e.src_id = t.node_id
      WHERE t.depth < ${safeDepth}
    ),
    bounded AS (
      SELECT node_id, MIN(depth)::int AS depth
      FROM tree
      GROUP BY node_id
      ORDER BY depth ASC, node_id ASC
      LIMIT 150
    )
    SELECT
      fn.id,
      fn.kind,
      fn.user_id,
      fn.managed_by_user_id,
      fn.display_name,
      u.name AS user_name,
      u.phone_number,
      u.phone_visibility,
      fn.gender,
      fn.birth_year,
      fn.death_year,
      fn.is_deceased,
      fn.notes,
      b.depth
    FROM bounded b
    JOIN family_nodes fn ON fn.id = b.node_id
    LEFT JOIN "user" u ON u.id = fn.user_id
    ORDER BY b.depth ASC, fn.display_name ASC
  `);

  const nodeRows = reachableResult.rows;
  const nodeIds = nodeRows.map((r) => r.id);

  const privateCandidateIds = nodeRows
    .filter(
      (r) =>
        r.user_id !== null &&
        r.user_id !== viewerId &&
        r.phone_visibility === "private"
    )
    .map((r) => r.user_id!);

  const [edgeRows, approvedFamilyIds, focusableRes] = await Promise.all([
    nodeIds.length > 0
      ? db
          .select({
            id: familyEdges.id,
            fromNodeId: familyEdges.fromNodeId,
            toNodeId: familyEdges.toNodeId,
            relationType: familyEdges.relationType,
          })
          .from(familyEdges)
          .where(
            and(
              inArray(familyEdges.fromNodeId, nodeIds),
              inArray(familyEdges.toNodeId, nodeIds)
            )
          )
      : Promise.resolve([]),
    privateCandidateIds.length > 0
      ? getConnectedFamilyUserIds(viewerId, privateCandidateIds)
      : Promise.resolve(new Set<string>()),
    db.execute<{ node_id: string }>(sql`
      WITH RECURSIVE
      bidir_edges AS (
        SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
        UNION ALL
        SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
      ),
      tree AS (
        SELECT ${viewerNodeId}::uuid AS node_id, 0 AS depth
        UNION
        SELECT e.dst_id AS node_id, t.depth + 1 AS depth
        FROM tree t
        JOIN bidir_edges e ON e.src_id = t.node_id
        WHERE t.depth < ${TREE_MAX_DEPTH}
      )
      SELECT DISTINCT node_id FROM tree
    `),
  ]);

  const focusableNodeIds = new Set(focusableRes.rows.map((r) => r.node_id));

  const nodes: FamilyTreeNodeDTO[] = nodeRows.map((r) => {
    const visiblePhone =
      r.user_id && r.phone_number && r.phone_visibility
        ? canViewPhone(
            viewerId,
            {
              id: r.user_id,
              phoneVisibility: r.phone_visibility,
            },
            { isFamilyConnected: approvedFamilyIds.has(r.user_id) }
          )
          ? r.phone_number
          : null
        : null;

    return {
      id: r.id,
      kind: r.kind,
      userId: r.user_id,
      managedByUserId: r.managed_by_user_id,
      displayName: r.user_name ?? r.display_name,
      gender: r.gender,
      birthYear: r.birth_year,
      deathYear: r.death_year,
      isDeceased: r.is_deceased,
      notes: r.notes,
      phoneNumber: visiblePhone,
      depth: r.depth,
      canFocus: focusableNodeIds.has(r.id),
    };
  });

  return {
    viewerNodeId,
    focalNodeId: resolvedFocalId,
    maxDepth: safeDepth,
    nodes,
    edges: edgeRows,
  };
}

export async function getFamilyRequests(userId: string): Promise<{
  incoming: FamilyRequestDTO[];
  outgoing: FamilyRequestDTO[];
}> {
  const rows = await db
    .select({
      id: familyConnectionRequests.id,
      requesterUserId: familyConnectionRequests.requesterUserId,
      recipientUserId: familyConnectionRequests.recipientUserId,
      fromNodeId: familyConnectionRequests.fromNodeId,
      toNodeId: familyConnectionRequests.toNodeId,
      relationType: familyConnectionRequests.relationType,
      message: familyConnectionRequests.message,
      createdAt: familyConnectionRequests.createdAt,
    })
    .from(familyConnectionRequests)
    .where(
      and(
        eq(familyConnectionRequests.status, "pending"),
        or(
          eq(familyConnectionRequests.recipientUserId, userId),
          eq(familyConnectionRequests.requesterUserId, userId)
        )
      )
    )
    .orderBy(desc(familyConnectionRequests.createdAt));

  if (rows.length === 0) {
    return { incoming: [], outgoing: [] };
  }

  const nodeIds = Array.from(
    new Set(rows.flatMap((r) => [r.fromNodeId, r.toNodeId]))
  );
  const userIds = Array.from(
    new Set(rows.flatMap((r) => [r.requesterUserId, r.recipientUserId]))
  );

  const [nodeRows, userRows] = await Promise.all([
    db
      .select({
        id: familyNodes.id,
        displayName: familyNodes.displayName,
        userName: user.name,
      })
      .from(familyNodes)
      .leftJoin(user, eq(familyNodes.userId, user.id))
      .where(inArray(familyNodes.id, nodeIds)),
    db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, userIds)),
  ]);

  const nodeNameMap = new Map(
    nodeRows.map((n) => [n.id, n.userName ?? n.displayName])
  );
  const userNameMap = new Map(userRows.map((u) => [u.id, u.name]));

  const incoming: FamilyRequestDTO[] = [];
  const outgoing: FamilyRequestDTO[] = [];

  for (const row of rows) {
    const isIncoming = row.recipientUserId === userId;
    const dto: FamilyRequestDTO = {
      id: row.id,
      direction: isIncoming ? "incoming" : "outgoing",
      relationType: row.relationType,
      fromNodeId: row.fromNodeId,
      toNodeId: row.toNodeId,
      fromNodeName: nodeNameMap.get(row.fromNodeId) ?? "Family member",
      toNodeName: nodeNameMap.get(row.toNodeId) ?? "Family member",
      counterpartName:
        userNameMap.get(
          isIncoming ? row.requesterUserId : row.recipientUserId
        ) ?? "Member",
      message: row.message,
      createdAt: row.createdAt.toISOString(),
    };

    if (isIncoming) {
      incoming.push(dto);
    } else {
      outgoing.push(dto);
    }
  }

  return { incoming, outgoing };
}

export async function getPendingFamilyRequestCount(
  userId: string
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(familyConnectionRequests)
    .where(
      and(
        eq(familyConnectionRequests.recipientUserId, userId),
        eq(familyConnectionRequests.status, "pending")
      )
    );
  return Number(row?.value ?? 0);
}

export async function searchCommunityMembersForFamily(
  viewerId: string,
  rawQuery: string,
  viewerRole?: string | null
): Promise<MemberSearchResultDTO[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const normalizedPhone = normalizePhoneE164(trimmed);
  let allowPhoneMatch = false;

  if (normalizedPhone) {
    if (viewerRole === "ADMIN") {
      allowPhoneMatch = true;
    } else {
      const [phoneOwner] = await db
        .select({
          id: user.id,
          phoneVisibility: user.phoneVisibility,
        })
        .from(user)
        .where(eq(user.phoneNumber, normalizedPhone))
        .limit(1);

      if (phoneOwner) {
        if (phoneOwner.phoneVisibility === "public") {
          allowPhoneMatch = true;
        } else {
          const connected = await getConnectedFamilyUserIds(viewerId, [
            phoneOwner.id,
          ]);
          allowPhoneMatch = connected.has(phoneOwner.id);
        }
      }
    }
  }

  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");
  const matchCondition =
    normalizedPhone && allowPhoneMatch
      ? or(
          eq(user.phoneNumber, normalizedPhone),
          ilike(user.name, `%${escaped}%`)
        )
      : ilike(user.name, `%${escaped}%`);

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      role: user.role,
    })
    .from(user)
    .where(
      and(
        ne(user.id, viewerId),
        or(
          eq(user.banned, false),
          and(
            eq(user.banned, true),
            sql`${user.banExpires} IS NOT NULL AND ${user.banExpires} < NOW()`
          )
        ),
        matchCondition
      )
    )
    .limit(10);

  return rows;
}

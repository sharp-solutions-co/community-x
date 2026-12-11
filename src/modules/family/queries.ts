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
const DIRECTORY_MAX_CURSOR_DEPTH = TREE_MAX_DEPTH + 1;

export type FamilyTreeNodeDTO = {
  id: string;
  kind: "user" | "placeholder";
  userId: string | null;
  managedByUserId: string | null;
  displayName: string;
  image: string | null;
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
  isTruncated: boolean;
  nodes: FamilyTreeNodeDTO[];
  edges: FamilyTreeEdgeDTO[];
};

export type FamilyDirectoryEdgeDTO = {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationType: "parent_of" | "spouse_of" | "sibling_of";
  otherNodeName: string;
  canRemove: boolean;
};

export type FamilyDirectoryItemDTO = FamilyTreeNodeDTO & {
  directEdges: FamilyDirectoryEdgeDTO[];
};

export type FamilyDirectoryPageDTO = {
  items: FamilyDirectoryItemDTO[];
  nextCursor: string | null;
  totalCount: number;
};

export type FamilyRequestDTO = {
  id: string;
  direction: "incoming" | "outgoing";
  relationType: "parent_of" | "spouse_of" | "sibling_of";
  fromNodeId: string;
  toNodeId: string;
  fromNodeName: string;
  toNodeName: string;
  counterpartUserId: string;
  counterpartName: string;
  counterpartImage: string | null;
  message: string | null;
  createdAt: string;
};

export type MemberSearchResultDTO = {
  id: string;
  name: string;
  image: string | null;
  role: string;
};

function isUndefinedTableError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  if ("code" in err && String((err as { code?: unknown }).code) === "42P01") {
    return true;
  }
  if ("cause" in err) {
    const cause = (err as { cause?: unknown }).cause;
    if (
      typeof cause === "object" &&
      cause !== null &&
      "code" in cause &&
      String((cause as { code?: unknown }).code) === "42P01"
    ) {
      return true;
    }
  }
  return false;
}

export async function ensureUserFamilyNode(
  userId: string,
  displayName: string
): Promise<string> {
  const [existing] = await db
    .select({ id: familyNodes.id })
    .from(familyNodes)
    .where(eq(familyNodes.userId, userId))
    .limit(1);

  if (existing) {
    return existing.id;
  }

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
  maxDepth = FAMILY_PHONE_DEPTH,
  executor: Pick<typeof db, "select" | "execute"> = db,
  rethrowUndefinedTable = false
): Promise<Set<string>> {
  if (candidateUserIds && candidateUserIds.length === 0) {
    return new Set();
  }

  try {
    const [viewerNode] = await executor
      .select({ id: familyNodes.id })
      .from(familyNodes)
      .where(eq(familyNodes.userId, viewerId))
      .limit(1);

    if (!viewerNode) {
      return new Set();
    }

    const safeDepth = Math.min(Math.max(Math.trunc(maxDepth), 1), TREE_MAX_DEPTH);

    const result = await executor.execute<{ user_id: string }>(sql`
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
        AND (u.banned = false OR (u.ban_expires IS NOT NULL AND (u.ban_expires AT TIME ZONE 'UTC') < NOW()))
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
  } catch (err) {
    if (isUndefinedTableError(err)) {
      if (rethrowUndefinedTable) {
        throw err;
      }
      return new Set();
    }
    throw err;
  }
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

  const normalizedCandidateFocalId =
    focalNodeId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      focalNodeId
    )
      ? focalNodeId.toLowerCase()
      : null;

  return db.transaction(
    async (tx) => {
      const reachableResult = await tx.execute<{
        resolved_focal_id: string;
        id: string;
        kind: "user" | "placeholder";
        user_id: string | null;
        managed_by_user_id: string | null;
        display_name: string;
        user_name: string | null;
        user_image: string | null;
        phone_number: string | null;
        phone_visibility: "public" | "private" | null;
        user_banned: boolean | null;
        user_ban_expires: Date | null;
        gender: "male" | "female" | "other" | "unknown";
        birth_year: number | null;
        death_year: number | null;
        is_deceased: boolean;
        notes: string | null;
        depth: number;
        can_focus: boolean;
      }>(sql`
        WITH RECURSIVE
        bidir_edges AS (
          SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
          UNION ALL
          SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
        ),
        viewer_reach AS (
          SELECT
            ${viewerNodeId}::uuid AS node_id,
            0 AS depth
          UNION
          SELECT
            e.dst_id AS node_id,
            vr.depth + 1 AS depth
          FROM viewer_reach vr
          JOIN bidir_edges e ON e.src_id = vr.node_id
          WHERE vr.depth < ${TREE_MAX_DEPTH}
        ),
        viewer_nodes AS (
          SELECT DISTINCT node_id FROM viewer_reach
        ),
        resolved_focal AS (
          SELECT COALESCE(
            CASE
              WHEN ${normalizedCandidateFocalId}::uuid IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM viewer_nodes vn
                  WHERE vn.node_id = ${normalizedCandidateFocalId}::uuid
                )
              THEN ${normalizedCandidateFocalId}::uuid
              ELSE NULL
            END,
            ${viewerNodeId}::uuid
          ) AS focal_id
        ),
        tree AS (
          SELECT
            rf.focal_id AS node_id,
            0 AS depth
          FROM resolved_focal rf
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
          LIMIT 151
        )
        SELECT
          rf.focal_id AS resolved_focal_id,
          fn.id,
          fn.kind,
          fn.user_id,
          fn.managed_by_user_id,
          fn.display_name,
          u.name AS user_name,
          u.image AS user_image,
          u.phone_number,
          u.phone_visibility,
          u.banned AS user_banned,
          u.ban_expires AT TIME ZONE 'UTC' AS user_ban_expires,
          fn.gender,
          fn.birth_year,
          fn.death_year,
          fn.is_deceased,
          fn.notes,
          b.depth,
          EXISTS (
            SELECT 1 FROM viewer_nodes vn WHERE vn.node_id = fn.id
          ) AS can_focus
        FROM bounded b
        CROSS JOIN resolved_focal rf
        JOIN family_nodes fn ON fn.id = b.node_id
        LEFT JOIN "user" u ON u.id = fn.user_id
        ORDER BY b.depth ASC, fn.display_name ASC, fn.id ASC
      `);

      const allRows = reachableResult.rows;
      const isTruncated = allRows.length > 150;
      const nodeRows = isTruncated ? allRows.slice(0, 150) : allRows;
      const resolvedFocalId = nodeRows[0]?.resolved_focal_id ?? viewerNodeId;
      const nodeIds = nodeRows.map((r) => r.id);

      const now = new Date();
      const privateCandidateIds = nodeRows
        .filter((r) => {
          if (!r.user_id || r.user_id === viewerId) return false;
          const isActivelyBanned =
            Boolean(r.user_banned) &&
            (!r.user_ban_expires || new Date(r.user_ban_expires) > now);
          return !isActivelyBanned && r.phone_visibility === "private";
        })
        .map((r) => r.user_id!);

      const [edgeRows, approvedFamilyIds] = await Promise.all([
        nodeIds.length > 0
          ? tx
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
          ? getConnectedFamilyUserIds(
              viewerId,
              privateCandidateIds,
              FAMILY_PHONE_DEPTH,
              tx
            )
          : Promise.resolve(new Set<string>()),
      ]);

      const nodes: FamilyTreeNodeDTO[] = nodeRows.map((r) => {
        const isActivelyBanned =
          Boolean(r.user_banned) &&
          (!r.user_ban_expires || new Date(r.user_ban_expires) > now);
        const visiblePhone =
          !isActivelyBanned &&
          r.user_id &&
          r.phone_number &&
          r.phone_visibility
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
          image: !isActivelyBanned && r.kind === "user" ? r.user_image : null,
          gender: r.gender,
          birthYear: r.birth_year,
          deathYear: r.death_year,
          isDeceased: r.is_deceased,
          notes: r.notes,
          phoneNumber: visiblePhone,
          depth: r.depth,
          canFocus: Boolean(r.can_focus),
        };
      });

      return {
        viewerNodeId,
        focalNodeId: resolvedFocalId,
        maxDepth: safeDepth,
        isTruncated,
        nodes,
        edges: edgeRows,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

type DirectoryCursor = {
  depth: number;
  sortName: string;
  id: string;
};

function encodeDirectoryCursor(cursor: DirectoryCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function decodeDirectoryCursor(
  raw: string | null | undefined
): DirectoryCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as Partial<DirectoryCursor>;
    if (
      typeof parsed.depth === "number" &&
      Number.isInteger(parsed.depth) &&
      parsed.depth >= 0 &&
      parsed.depth <= DIRECTORY_MAX_CURSOR_DEPTH &&
      typeof parsed.sortName === "string" &&
      typeof parsed.id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        parsed.id
      )
    ) {
      return {
        depth: parsed.depth,
        sortName: parsed.sortName,
        id: parsed.id.toLowerCase(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getFamilyDirectoryPage({
  viewerId,
  viewerName,
  query = "",
  cursor,
  limit = 30,
}: {
  viewerId: string;
  viewerName: string;
  query?: string;
  cursor?: string | null;
  limit?: number;
}): Promise<FamilyDirectoryPageDTO> {
  const viewerNodeId = await ensureUserFamilyNode(viewerId, viewerName);
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 50);
  const trimmedQuery = query.trim();
  const escapedQuery = trimmedQuery.replace(/[%_\\]/g, "\\$&");
  const decodedCursor = decodeDirectoryCursor(cursor);

  return db.transaction(
    async (tx) => {
      const searchFilter =
        trimmedQuery.length > 0
          ? sql`AND COALESCE(u.name, fn.display_name) ILIKE ${`%${escapedQuery}%`} ESCAPE '\\'`
          : sql``;

      const cursorFilter = decodedCursor
        ? sql`AND (f.depth, f.sort_name, f.id) > (${decodedCursor.depth}::int, ${decodedCursor.sortName}, ${decodedCursor.id}::uuid)`
        : sql``;

      type DirectoryRow = {
        id: string;
        kind: "user" | "placeholder";
        user_id: string | null;
        managed_by_user_id: string | null;
        display_name: string;
        user_name: string | null;
        user_image: string | null;
        sort_name: string;
        phone_number: string | null;
        phone_visibility: "public" | "private" | null;
        user_banned: boolean | null;
        user_ban_expires: Date | null;
        gender: "male" | "female" | "other" | "unknown";
        birth_year: number | null;
        death_year: number | null;
        is_deceased: boolean;
        notes: string | null;
        depth: number;
        in_viewer_reach: boolean;
        total_count: number;
      };

      const result = await tx.execute<
        { [K in keyof DirectoryRow]: K extends "total_count" ? number : DirectoryRow[K] | null }
      >(sql`
        WITH RECURSIVE
        bidir_edges AS (
          SELECT from_node_id AS src_id, to_node_id AS dst_id FROM family_edges
          UNION ALL
          SELECT to_node_id AS src_id, from_node_id AS dst_id FROM family_edges
        ),
        viewer_reach AS (
          SELECT ${viewerNodeId}::uuid AS node_id, 0 AS depth
          UNION
          SELECT e.dst_id AS node_id, vr.depth + 1 AS depth
          FROM viewer_reach vr
          JOIN bidir_edges e ON e.src_id = vr.node_id
          WHERE vr.depth < ${TREE_MAX_DEPTH}
        ),
        min_reach AS (
          SELECT node_id, MIN(depth)::int AS depth
          FROM viewer_reach
          GROUP BY node_id
        ),
        filtered AS (
          SELECT
            fn.id,
            fn.kind,
            fn.user_id,
            fn.managed_by_user_id,
            fn.display_name,
            u.name AS user_name,
            u.image AS user_image,
            LOWER(COALESCE(u.name, fn.display_name)) AS sort_name,
            u.phone_number,
            u.phone_visibility,
            u.banned AS user_banned,
            u.ban_expires AT TIME ZONE 'UTC' AS user_ban_expires,
            fn.gender,
            fn.birth_year,
            fn.death_year,
            fn.is_deceased,
            fn.notes,
            COALESCE(b.depth, ${DIRECTORY_MAX_CURSOR_DEPTH})::int AS depth,
            (b.node_id IS NOT NULL) AS in_viewer_reach
          FROM family_nodes fn
          LEFT JOIN min_reach b ON b.node_id = fn.id
          LEFT JOIN "user" u ON u.id = fn.user_id
          WHERE (
            b.node_id IS NOT NULL
            OR (fn.kind = 'placeholder' AND fn.managed_by_user_id = ${viewerId})
          )
            ${searchFilter}
        ),
        counted AS (
          SELECT COUNT(*)::int AS total_count FROM filtered
        ),
        page_rows AS (
          SELECT f.*
          FROM filtered f
          WHERE 1 = 1
            ${
              cursorFilter
                ? sql`${cursorFilter}`
                : sql``
            }
          ORDER BY f.depth ASC, f.sort_name ASC, f.id ASC
          LIMIT ${safeLimit + 1}
        )
        SELECT p.*, c.total_count
        FROM page_rows p
        RIGHT JOIN counted c ON true
        ORDER BY p.depth ASC NULLS LAST, p.sort_name ASC NULLS LAST, p.id ASC NULLS LAST
      `);

      const totalCount = result.rows[0]?.total_count ?? 0;
      const allRows = result.rows.filter(
        (r): r is DirectoryRow => r.id !== null
      );
      const hasMore = allRows.length > safeLimit;
      const rows = hasMore ? allRows.slice(0, safeLimit) : allRows;
      const nodeIds = rows.map((r) => r.id);

      const now = new Date();
      const privateCandidateIds = rows
        .filter((r) => {
          if (!r.user_id || r.user_id === viewerId) return false;
          const isActivelyBanned =
            Boolean(r.user_banned) &&
            (!r.user_ban_expires || new Date(r.user_ban_expires) > now);
          return !isActivelyBanned && r.phone_visibility === "private";
        })
        .map((r) => r.user_id!);

      const [approvedFamilyIds, connectedEdgesRes] = await Promise.all([
        privateCandidateIds.length > 0
          ? getConnectedFamilyUserIds(
              viewerId,
              privateCandidateIds,
              FAMILY_PHONE_DEPTH,
              tx
            )
          : Promise.resolve(new Set<string>()),
        nodeIds.length > 0
          ? tx.execute<{
              id: string;
              from_node_id: string;
              to_node_id: string;
              relation_type: "parent_of" | "spouse_of" | "sibling_of";
              from_user_id: string | null;
              from_managed_by: string | null;
              from_name: string;
              to_user_id: string | null;
              to_managed_by: string | null;
              to_name: string;
            }>(sql`
              SELECT
                fe.id,
                fe.from_node_id,
                fe.to_node_id,
                fe.relation_type,
                fn1.user_id AS from_user_id,
                fn1.managed_by_user_id AS from_managed_by,
                COALESCE(u1.name, fn1.display_name) AS from_name,
                fn2.user_id AS to_user_id,
                fn2.managed_by_user_id AS to_managed_by,
                COALESCE(u2.name, fn2.display_name) AS to_name
              FROM family_edges fe
              JOIN family_nodes fn1 ON fn1.id = fe.from_node_id
              LEFT JOIN "user" u1 ON u1.id = fn1.user_id
              JOIN family_nodes fn2 ON fn2.id = fe.to_node_id
              LEFT JOIN "user" u2 ON u2.id = fn2.user_id
              WHERE fe.from_node_id IN (${sql.join(
                nodeIds.map((id) => sql`${id}::uuid`),
                sql`, `
              )})
                 OR fe.to_node_id IN (${sql.join(
                   nodeIds.map((id) => sql`${id}::uuid`),
                   sql`, `
                 )})
            `)
          : Promise.resolve({ rows: [] }),
      ]);

      const edgesByNode = new Map<string, FamilyDirectoryEdgeDTO[]>();
      for (const e of connectedEdgesRes.rows) {
        const canRemove =
          e.from_user_id === viewerId ||
          e.from_managed_by === viewerId ||
          e.to_user_id === viewerId ||
          e.to_managed_by === viewerId;
        if (!canRemove) continue;

        const addToNode = (nodeId: string, otherName: string) => {
          const list = edgesByNode.get(nodeId) ?? [];
          list.push({
            id: e.id,
            fromNodeId: e.from_node_id,
            toNodeId: e.to_node_id,
            relationType: e.relation_type,
            otherNodeName: otherName,
            canRemove: true,
          });
          edgesByNode.set(nodeId, list);
        };

        addToNode(e.from_node_id, e.to_name);
        addToNode(e.to_node_id, e.from_name);
      }

      const items: FamilyDirectoryItemDTO[] = rows.map((r) => {
        const isActivelyBanned =
          Boolean(r.user_banned) &&
          (!r.user_ban_expires || new Date(r.user_ban_expires) > now);
        const visiblePhone =
          !isActivelyBanned &&
          r.user_id &&
          r.phone_number &&
          r.phone_visibility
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
          image: !isActivelyBanned && r.kind === "user" ? r.user_image : null,
          gender: r.gender,
          birthYear: r.birth_year,
          deathYear: r.death_year,
          isDeceased: r.is_deceased,
          notes: r.notes,
          phoneNumber: visiblePhone,
          depth: r.depth,
          canFocus: Boolean(r.in_viewer_reach),
          directEdges: edgesByNode.get(r.id) ?? [],
        };
      });

      const last = rows[rows.length - 1];
      const nextCursor =
        hasMore && last
          ? encodeDirectoryCursor({
              depth: last.depth,
              sortName: last.sort_name,
              id: last.id,
            })
          : null;

      return { items, nextCursor, totalCount };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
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
      .select({
        id: user.id,
        name: user.name,
        image: user.image,
        banned: user.banned,
        banExpires: user.banExpires,
      })
      .from(user)
      .where(inArray(user.id, userIds)),
  ]);

  const nodeNameMap = new Map(
    nodeRows.map((n) => [n.id, n.userName ?? n.displayName])
  );
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const now = new Date();

  const incoming: FamilyRequestDTO[] = [];
  const outgoing: FamilyRequestDTO[] = [];

  for (const row of rows) {
    const isIncoming = row.recipientUserId === userId;
    const counterpartId = isIncoming ? row.requesterUserId : row.recipientUserId;
    const counterpart = userMap.get(counterpartId);
    const counterpartBanned = Boolean(
      counterpart &&
        counterpart.banned &&
        (!counterpart.banExpires || counterpart.banExpires > now)
    );
    const dto: FamilyRequestDTO = {
      id: row.id,
      direction: isIncoming ? "incoming" : "outgoing",
      relationType: row.relationType,
      fromNodeId: row.fromNodeId,
      toNodeId: row.toNodeId,
      fromNodeName: nodeNameMap.get(row.fromNodeId) ?? "Family member",
      toNodeName: nodeNameMap.get(row.toNodeId) ?? "Family member",
      counterpartUserId: counterpartId,
      counterpartName: counterpart?.name ?? "Member",
      counterpartImage:
        counterpart && !counterpartBanned ? counterpart.image : null,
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
  try {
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
  } catch (err) {
    if (isUndefinedTableError(err)) {
      return 0;
    }
    throw err;
  }
}

export async function searchCommunityMembersForFamily(
  viewerId: string,
  rawQuery: string,
  viewerRole?: string | null
): Promise<MemberSearchResultDTO[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const normalizedPhone = normalizePhoneE164(trimmed);
  const escaped = trimmed.replace(/[%_\\]/g, "\\$&");
  const nameCondition = ilike(user.name, `%${escaped}%`);

  return db.transaction(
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
              await tx.execute(sql`SAVEPOINT family_connectivity_check`);
              let connected = new Set<string>();
              try {
                connected = await getConnectedFamilyUserIds(
                  viewerId,
                  [phoneOwner.id],
                  FAMILY_PHONE_DEPTH,
                  tx,
                  true
                );
                await tx.execute(
                  sql`RELEASE SAVEPOINT family_connectivity_check`
                );
              } catch (err) {
                await tx.execute(
                  sql`ROLLBACK TO SAVEPOINT family_connectivity_check`
                );
                await tx.execute(
                  sql`RELEASE SAVEPOINT family_connectivity_check`
                );
                if (!isUndefinedTableError(err)) {
                  throw err;
                }
              }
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
            or(
              eq(user.banned, false),
              and(
                eq(user.banned, true),
                sql`${user.banExpires} IS NOT NULL AND (${user.banExpires} AT TIME ZONE 'UTC') < NOW()`
              )
            ),
            matchCondition
          )
        )
        .limit(10);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" }
  );
}

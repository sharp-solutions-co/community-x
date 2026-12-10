"use server";

import { and, eq, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import {
  familyConnectionRequests,
  familyEdges,
  familyNodes,
  user,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ensureUserFamilyNode } from "./queries";
import {
  type AddPlaceholderRelativeInput,
  addPlaceholderRelativeSchema,
  type RelativeRole,
  type RequestMemberConnectionInput,
  requestMemberConnectionSchema,
  type UpdatePlaceholderInput,
  updatePlaceholderSchema,
} from "./schemas";

export type FamilyActionResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function resolveEdgePair(
  anchorNodeId: string,
  targetNodeId: string,
  relationship: RelativeRole
): {
  fromNodeId: string;
  toNodeId: string;
  relationType: "parent_of" | "spouse_of" | "sibling_of";
} {
  if (relationship === "parent") {
    return {
      fromNodeId: targetNodeId,
      toNodeId: anchorNodeId,
      relationType: "parent_of",
    };
  }
  if (relationship === "child") {
    return {
      fromNodeId: anchorNodeId,
      toNodeId: targetNodeId,
      relationType: "parent_of",
    };
  }
  const relationType = relationship === "spouse" ? "spouse_of" : "sibling_of";
  return anchorNodeId.toLowerCase() < targetNodeId.toLowerCase()
    ? { fromNodeId: anchorNodeId, toNodeId: targetNodeId, relationType }
    : { fromNodeId: targetNodeId, toNodeId: anchorNodeId, relationType };
}

async function acquireRelationshipLock(
  executor: Pick<typeof db, "execute">,
  fromNodeId: string,
  toNodeId: string,
  relationType: string
): Promise<void> {
  const key = `${fromNodeId.toLowerCase()}:${toNodeId.toLowerCase()}:${relationType}`;
  await executor.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('family_rel:' || ${key}))`
  );
}

async function wouldCreateParentCycle(
  parentNodeId: string,
  childNodeId: string,
  executor: Pick<typeof db, "execute"> = db
): Promise<boolean> {
  if (parentNodeId === childNodeId) return true;
  const result = await executor.execute<{ node_id: string }>(sql`
    WITH RECURSIVE ancestors AS (
      SELECT from_node_id AS node_id
      FROM family_edges
      WHERE to_node_id = ${parentNodeId}::uuid
        AND relation_type = 'parent_of'
      UNION
      SELECT fe.from_node_id AS node_id
      FROM family_edges fe
      JOIN ancestors a ON fe.to_node_id = a.node_id
      WHERE fe.relation_type = 'parent_of'
    )
    SELECT node_id FROM ancestors WHERE node_id = ${childNodeId}::uuid LIMIT 1
  `);
  return result.rows.length > 0;
}

async function canManageNode(nodeId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({
      userId: familyNodes.userId,
      managedByUserId: familyNodes.managedByUserId,
    })
    .from(familyNodes)
    .where(eq(familyNodes.id, nodeId))
    .limit(1);

  if (!row) return false;
  return row.userId === userId || row.managedByUserId === userId;
}

export async function addPlaceholderRelativeAction(
  input: AddPlaceholderRelativeInput
): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (session.user.banned) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = addPlaceholderRelativeSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  const allowed = await canManageNode(data.anchorNodeId, session.user.id);
  if (!allowed) {
    return {
      ok: false,
      error: "You can only attach placeholders to yourself or relatives you manage.",
    };
  }

  await db.transaction(async (tx) => {
    const [createdNode] = await tx
      .insert(familyNodes)
      .values({
        kind: "placeholder",
        userId: null,
        managedByUserId: session.user.id,
        displayName: data.displayName,
        gender: data.gender,
        birthYear: data.birthYear,
        isDeceased: data.isDeceased,
        deathYear: data.isDeceased ? data.deathYear : null,
        notes: data.notes,
      })
      .returning({ id: familyNodes.id });

    const edge = resolveEdgePair(
      data.anchorNodeId,
      createdNode.id,
      data.relationship
    );

    await tx.insert(familyEdges).values({
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      relationType: edge.relationType,
      createdByUserId: session.user.id,
    });
  });

  revalidatePath("/family");
  return { ok: true };
}

export async function updatePlaceholderAction(
  input: UpdatePlaceholderInput
): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (session.user.banned) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = updatePlaceholderSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  const updated = await db
    .update(familyNodes)
    .set({
      displayName: data.displayName,
      gender: data.gender,
      birthYear: data.birthYear,
      isDeceased: data.isDeceased,
      deathYear: data.isDeceased ? data.deathYear : null,
      notes: data.notes,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(familyNodes.id, data.nodeId),
        eq(familyNodes.kind, "placeholder"),
        eq(familyNodes.managedByUserId, session.user.id)
      )
    )
    .returning({ id: familyNodes.id });

  if (updated.length === 0) {
    return { ok: false, error: "Placeholder relative not found or not editable." };
  }

  revalidatePath("/family");
  return { ok: true };
}

export async function requestMemberConnectionAction(
  input: RequestMemberConnectionInput
): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (session.user.banned) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const limit = await consumeRateLimit(
    `family:request:${session.user.id}`,
    20,
    10 * 60 * 1000
  );
  if (!limit.allowed) {
    return { ok: false, error: "Too many connection requests. Please wait." };
  }

  const parsed = requestMemberConnectionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please select a valid member and relationship." };
  }

  const data = parsed.data;
  if (data.targetUserId === session.user.id) {
    return { ok: false, error: "You cannot connect to yourself." };
  }

  const allowedAnchor = await canManageNode(data.anchorNodeId, session.user.id);
  if (!allowedAnchor) {
    return {
      ok: false,
      error: "You can only send requests from your own node or placeholders you manage.",
    };
  }

  const [targetUser] = await db
    .select({
      id: user.id,
      name: user.name,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, data.targetUserId))
    .limit(1);

  if (
    !targetUser ||
    (targetUser.banned &&
      (!targetUser.banExpires || targetUser.banExpires > new Date()))
  ) {
    return { ok: false, error: "Member not found." };
  }

  const targetNodeId = await ensureUserFamilyNode(targetUser.id, targetUser.name);
  const edge = resolveEdgePair(
    data.anchorNodeId,
    targetNodeId,
    data.relationship
  );

  try {
    const outcome = await db.transaction(async (tx) => {
      if (edge.relationType === "parent_of") {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext('family_parent_graph'))`
        );
      }
      await acquireRelationshipLock(
        tx,
        edge.fromNodeId,
        edge.toNodeId,
        edge.relationType
      );

      if (
        edge.relationType === "parent_of" &&
        (await wouldCreateParentCycle(edge.fromNodeId, edge.toNodeId, tx))
      ) {
        return {
          ok: false as const,
          error:
            "This parent-child link would create a cycle in the family tree.",
        };
      }

      const existingEdge = await tx
        .select({ id: familyEdges.id })
        .from(familyEdges)
        .where(
          and(
            eq(familyEdges.fromNodeId, edge.fromNodeId),
            eq(familyEdges.toNodeId, edge.toNodeId),
            eq(familyEdges.relationType, edge.relationType)
          )
        )
        .limit(1);

      if (existingEdge.length > 0) {
        return {
          ok: false as const,
          error: "This family connection already exists.",
        };
      }

      await tx.insert(familyConnectionRequests).values({
        requesterUserId: session.user.id,
        recipientUserId: targetUser.id,
        fromNodeId: edge.fromNodeId,
        toNodeId: edge.toNodeId,
        relationType: edge.relationType,
        status: "pending",
        message: data.message,
      });

      return { ok: true as const };
    });

    if (!outcome.ok) return outcome;
  } catch (err: unknown) {
    const topCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    const topConstraint =
      typeof err === "object" && err !== null && "constraint" in err
        ? String((err as { constraint?: unknown }).constraint)
        : "";
    const cause =
      typeof err === "object" && err !== null && "cause" in err
        ? (err as { cause?: unknown }).cause
        : null;
    const causeCode =
      typeof cause === "object" && cause !== null && "code" in cause
        ? String((cause as { code?: unknown }).code)
        : "";
    const causeConstraint =
      typeof cause === "object" && cause !== null && "constraint" in cause
        ? String((cause as { constraint?: unknown }).constraint)
        : "";

    if (
      (topCode === "23505" || causeCode === "23505") &&
      (topConstraint === "family_req_pending_unique_idx" ||
        causeConstraint === "family_req_pending_unique_idx")
    ) {
      return {
        ok: false,
        error: "A pending request for this relationship already exists.",
      };
    }

    return {
      ok: false,
      error: "Could not create connection request. Please try again.",
    };
  }

  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true };
}

const respondRequestSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["accepted", "declined"]),
});

const uuidSchema = z.string().uuid();

export async function respondToFamilyRequestAction(input: {
  requestId: string;
  decision: "accepted" | "declined";
}): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (session.user.banned) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = respondRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid request parameters." };
  }
  const { requestId, decision } = parsed.data;

  const outcome = await db.transaction(async (tx) => {
    const [pendingReq] = await tx
      .select({
        id: familyConnectionRequests.id,
        fromNodeId: familyConnectionRequests.fromNodeId,
        toNodeId: familyConnectionRequests.toNodeId,
        relationType: familyConnectionRequests.relationType,
      })
      .from(familyConnectionRequests)
      .where(
        and(
          eq(familyConnectionRequests.id, requestId),
          eq(familyConnectionRequests.recipientUserId, session.user.id),
          eq(familyConnectionRequests.status, "pending")
        )
      )
      .limit(1);

    if (!pendingReq) {
      return { ok: false as const, error: "Connection request not found." };
    }

    if (decision === "accepted" && pendingReq.relationType === "parent_of") {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('family_parent_graph'))`
      );
    }
    await acquireRelationshipLock(
      tx,
      pendingReq.fromNodeId,
      pendingReq.toNodeId,
      pendingReq.relationType
    );

    const [updated] = await tx
      .update(familyConnectionRequests)
      .set({ status: decision, respondedAt: new Date() })
      .where(
        and(
          eq(familyConnectionRequests.id, requestId),
          eq(familyConnectionRequests.recipientUserId, session.user.id),
          eq(familyConnectionRequests.status, "pending")
        )
      )
      .returning();

    if (!updated) {
      return { ok: false as const, error: "Connection request not found." };
    }

    if (decision === "accepted") {
      if (
        updated.relationType === "parent_of" &&
        (await wouldCreateParentCycle(updated.fromNodeId, updated.toNodeId, tx))
      ) {
        throw new Error("CYCLE_DETECTED");
      }

      await tx
        .insert(familyEdges)
        .values({
          fromNodeId: updated.fromNodeId,
          toNodeId: updated.toNodeId,
          relationType: updated.relationType,
          createdByUserId: updated.requesterUserId,
        })
        .onConflictDoNothing();
    }

    return { ok: true as const };
  }).catch((err: unknown) => {
    if (err instanceof Error && err.message === "CYCLE_DETECTED") {
      return {
        ok: false as const,
        error: "Cannot accept because this parent-child link would create a cycle.",
      };
    }
    throw err;
  });

  if (!outcome.ok) {
    return outcome;
  }

  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function cancelFamilyRequestAction(
  requestId: string
): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };

  const parsed = uuidSchema.safeParse(requestId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid request ID." };
  }

  const updated = await db
    .update(familyConnectionRequests)
    .set({ status: "cancelled", respondedAt: new Date() })
    .where(
      and(
        eq(familyConnectionRequests.id, parsed.data),
        eq(familyConnectionRequests.requesterUserId, session.user.id),
        eq(familyConnectionRequests.status, "pending")
      )
    )
    .returning({ id: familyConnectionRequests.id });

  if (updated.length === 0) {
    return {
      ok: false,
      error: "Pending request not found or already handled.",
    };
  }

  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeFamilyEdgeAction(
  edgeId: string
): Promise<FamilyActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, error: "You must be signed in." };
  if (session.user.banned) {
    return { ok: false, error: "Your account is currently suspended." };
  }

  const parsed = uuidSchema.safeParse(edgeId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid connection ID." };
  }

  const [edge] = await db
    .select()
    .from(familyEdges)
    .where(eq(familyEdges.id, parsed.data))
    .limit(1);

  if (!edge) {
    return { ok: false, error: "Connection not found." };
  }

  const ownedNodes = await db
    .select({ id: familyNodes.id })
    .from(familyNodes)
    .where(
      and(
        or(
          eq(familyNodes.id, edge.fromNodeId),
          eq(familyNodes.id, edge.toNodeId)
        ),
        or(
          eq(familyNodes.userId, session.user.id),
          eq(familyNodes.managedByUserId, session.user.id)
        )
      )
    )
    .limit(1);

  if (ownedNodes.length === 0) {
    return { ok: false, error: "You cannot remove this connection." };
  }

  await db.delete(familyEdges).where(eq(familyEdges.id, edge.id));

  revalidatePath("/family");
  revalidatePath("/", "layout");
  return { ok: true };
}

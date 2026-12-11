import { rm } from "node:fs/promises";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import {
  account,
  actionRateLimit,
  comments,
  conversationParticipants,
  conversations,
  eventNewsPosts,
  familyConnectionRequests,
  familyEdges,
  familyNodes,
  jobPosts,
  lifeEvents,
  matrimonialPosts,
  messages,
  moderationLogs,
  postAttachments,
  postLikes,
  posts,
  rateLimit,
  reports,
  session,
  user,
  userBlocks,
  verification,
} from "@/db/schema";
import { auth } from "@/lib/auth";
import { buildAvatarUrl } from "@/lib/avatar-utils";
import { normalizePhoneE164, phoneToPlaceholderEmail } from "@/lib/phone";
import { getLocalUploadRoot } from "@/lib/storage";
import { buildSeedDataset, getSeedPersonas, seedUuid, type SeedPersona } from "./seed-data";
import { generateAndStoreSeedMedia, renderAndStoreSeedAvatar } from "./seed-media";
import { resolveSeedOptions } from "./seed-options";

async function resetSeedDatabase() {
  await db.transaction(async (tx) => {
    await tx.delete(moderationLogs);
    await tx.delete(reports);
    await tx.delete(userBlocks);
    await tx.delete(messages);
    await tx.delete(conversationParticipants);
    await tx.delete(conversations);
    await tx.delete(familyConnectionRequests);
    await tx.delete(familyEdges);
    await tx.delete(familyNodes);
    await tx.delete(postLikes);
    await tx.delete(comments);
    await tx.delete(postAttachments);
    await tx.delete(lifeEvents);
    await tx.delete(matrimonialPosts);
    await tx.delete(eventNewsPosts);
    await tx.delete(jobPosts);
    await tx.delete(posts);
    await tx.delete(actionRateLimit);
    await tx.delete(rateLimit);
    await tx.delete(verification);
    await tx.delete(session);
    await tx.delete(account);
    await tx.delete(user);
  });

  const uploadRoot = getLocalUploadRoot();
  await rm(path.join(uploadRoot, "media", "seed"), {
    recursive: true,
    force: true,
  });
  await rm(path.join(uploadRoot, "media", "avatars"), {
    recursive: true,
    force: true,
  });
}

async function ensurePersonaAccount(
  persona: SeedPersona,
  password: string
): Promise<{ userId: string; created: boolean; hasImage: boolean }> {
  const phone = normalizePhoneE164(persona.phone);
  if (!phone) {
    throw new Error(`Invalid seed phone number for ${persona.key}: ${persona.phone}`);
  }

  const existing = await db
    .select({ id: user.id, role: user.role, image: user.image })
    .from(user)
    .where(eq(user.phoneNumber, phone))
    .limit(1);

  if (existing.length > 0) {
    if (persona.role === "ADMIN" && existing[0].role !== "ADMIN") {
      await db
        .update(user)
        .set({ role: "ADMIN" })
        .where(eq(user.id, existing[0].id));
    }
    return {
      userId: existing[0].id,
      created: false,
      hasImage: Boolean(existing[0].image),
    };
  }

  const created = await auth.api.signUpEmail({
    body: {
      name: persona.name,
      email: phoneToPlaceholderEmail(phone),
      password,
      phoneVisibility: persona.phoneVisibility,
    },
  });

  await db
    .update(user)
    .set({
      role: persona.role,
      phoneNumberVerified: true,
      phoneVisibility: persona.phoneVisibility,
      banned: persona.banned,
      banReason: persona.banReason,
      banExpires: persona.banExpires,
    })
    .where(eq(user.id, created.user.id));

  return { userId: created.user.id, created: true, hasImage: false };
}

async function ensureUserFamilyNodes(
  personas: SeedPersona[],
  userIdByKey: Map<string, string>
): Promise<Map<string, string>> {
  const userIds = personas.map((p) => userIdByKey.get(p.key)!);
  const existingNodes = await db
    .select({ id: familyNodes.id, userId: familyNodes.userId })
    .from(familyNodes)
    .where(inArray(familyNodes.userId, userIds));

  const nodeIdByUserId = new Map<string, string>();
  for (const row of existingNodes) {
    if (row.userId) {
      nodeIdByUserId.set(row.userId, row.id);
    }
  }

  const missingNodes = personas
    .filter((p) => !nodeIdByUserId.has(userIdByKey.get(p.key)!))
    .map((p) => {
      const userId = userIdByKey.get(p.key)!;
      const nodeId = seedUuid(`node:${p.key}`);
      nodeIdByUserId.set(userId, nodeId);
      return {
        id: nodeId,
        kind: "user" as const,
        userId,
        managedByUserId: null,
        displayName: p.name,
        gender: p.gender,
        birthYear: p.birthYear,
        deathYear: null,
        isDeceased: false,
        notes: null,
      };
    });

  if (missingNodes.length > 0) {
    await db.insert(familyNodes).values(missingNodes).onConflictDoNothing();
  }

  const refreshed = await db
    .select({ id: familyNodes.id, userId: familyNodes.userId })
    .from(familyNodes)
    .where(inArray(familyNodes.userId, userIds));

  const nodeIdByKey = new Map<string, string>();
  for (const persona of personas) {
    const uid = userIdByKey.get(persona.key)!;
    const match = refreshed.find((row) => row.userId === uid);
    if (!match) {
      throw new Error(`Failed to resolve family node for ${persona.key}`);
    }
    nodeIdByKey.set(persona.key, match.id);
  }

  return nodeIdByKey;
}

async function seed() {
  const options = resolveSeedOptions(process.argv.slice(2), process.env);

  if (options.reset) {
    await resetSeedDatabase();
    console.log("Reset existing database records and seed media.");
  }

  const personas = getSeedPersonas(process.env);
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123456";
  const userPassword = process.env.SEED_USER_PASSWORD ?? "Community@123";

  if (!options.demo) {
    const adminPersona = personas[0];
    const result = await ensurePersonaAccount(adminPersona, adminPassword);
    console.log(
      result.created
        ? `Seeded ADMIN user: ${adminPersona.name} (${adminPersona.phone})`
        : `Admin user already exists (${adminPersona.phone}). Demo seeding skipped.`
    );
    return;
  }

  const userIdByKey = new Map<string, string>();
  const credentialRows: Array<{
    role: string;
    name: string;
    phone: string;
    password: string;
    status: string;
  }> = [];

  for (let idx = 0; idx < personas.length; idx++) {
    const persona = personas[idx];
    const password = persona.role === "ADMIN" ? adminPassword : userPassword;
    const result = await ensurePersonaAccount(persona, password);
    userIdByKey.set(persona.key, result.userId);

    if (!result.hasImage && persona.key !== "unconnected_private") {
      const versionUuid = seedUuid(`avatar:${persona.key}`);
      await renderAndStoreSeedAvatar({
        userId: result.userId,
        name: persona.name,
        versionUuid,
        paletteIndex: idx,
      });
      await db
        .update(user)
        .set({ image: buildAvatarUrl(result.userId, versionUuid) })
        .where(eq(user.id, result.userId));
    }

    const statusLabel = persona.banned
      ? persona.banExpires
        ? "expired-ban"
        : "BANNED"
      : result.created
        ? "created"
        : "existing";
    credentialRows.push({
      role: persona.role,
      name: persona.name,
      phone: persona.phone,
      password,
      status: statusLabel,
    });
  }

  const userNodeIdByKey = await ensureUserFamilyNodes(personas, userIdByKey);
  const mediaByKey = await generateAndStoreSeedMedia();
  const dataset = buildSeedDataset({
    userIdByKey,
    userNodeIdByKey,
    mediaByKey,
  });

  await db.transaction(async (tx) => {
    if (dataset.posts.length > 0) {
      await tx.insert(posts).values(dataset.posts).onConflictDoNothing();
    }
    if (dataset.jobPosts.length > 0) {
      await tx.insert(jobPosts).values(dataset.jobPosts).onConflictDoNothing();
    }
    if (dataset.eventNewsPosts.length > 0) {
      await tx
        .insert(eventNewsPosts)
        .values(dataset.eventNewsPosts)
        .onConflictDoNothing();
    }
    if (dataset.matrimonialPosts.length > 0) {
      await tx
        .insert(matrimonialPosts)
        .values(dataset.matrimonialPosts)
        .onConflictDoNothing();
    }
    if (dataset.lifeEvents.length > 0) {
      await tx
        .insert(lifeEvents)
        .values(dataset.lifeEvents)
        .onConflictDoNothing();
    }
    if (dataset.postAttachments.length > 0) {
      await tx
        .insert(postAttachments)
        .values(dataset.postAttachments)
        .onConflictDoNothing();
    }
    if (dataset.comments.length > 0) {
      await tx.insert(comments).values(dataset.comments).onConflictDoNothing();
    }
    if (dataset.postLikes.length > 0) {
      await tx.insert(postLikes).values(dataset.postLikes).onConflictDoNothing();
    }
    if (dataset.placeholderFamilyNodes.length > 0) {
      await tx
        .insert(familyNodes)
        .values(dataset.placeholderFamilyNodes)
        .onConflictDoNothing();
    }
    if (dataset.familyEdges.length > 0) {
      await tx
        .insert(familyEdges)
        .values(dataset.familyEdges)
        .onConflictDoNothing();
    }
    if (dataset.familyConnectionRequests.length > 0) {
      await tx
        .insert(familyConnectionRequests)
        .values(dataset.familyConnectionRequests)
        .onConflictDoNothing();
    }
    if (dataset.conversations.length > 0) {
      await tx
        .insert(conversations)
        .values(dataset.conversations)
        .onConflictDoNothing();
    }
    if (dataset.conversationParticipants.length > 0) {
      await tx
        .insert(conversationParticipants)
        .values(dataset.conversationParticipants)
        .onConflictDoNothing();
    }
    if (dataset.messages.length > 0) {
      await tx.insert(messages).values(dataset.messages).onConflictDoNothing();
    }
    if (dataset.userBlocks.length > 0) {
      await tx
        .insert(userBlocks)
        .values(dataset.userBlocks)
        .onConflictDoNothing();
    }
    if (dataset.reports.length > 0) {
      await tx.insert(reports).values(dataset.reports).onConflictDoNothing();
    }
    if (dataset.moderationLogs.length > 0) {
      await tx
        .insert(moderationLogs)
        .values(dataset.moderationLogs)
        .onConflictDoNothing();
    }
  });

  console.log("\nSeeded accounts:");
  console.table(credentialRows);
  console.log(
    `Seed summary: ${dataset.posts.length} posts, ${dataset.postAttachments.length} attachments, ${dataset.comments.length} comments, ${dataset.postLikes.length} likes, ${dataset.familyEdges.length} family edges, ${dataset.conversations.length} conversations (${dataset.messages.length} messages), ${dataset.reports.length} reports, ${dataset.moderationLogs.length} moderation logs.`
  );
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

import assert from "node:assert/strict";
import test from "node:test";
import { normalizePhoneE164 } from "../../lib/phone";
import { buildSeedDataset, getSeedPersonas, seedUuid } from "../seed-data";
import {
  getSeedAssetCatalog,
  renderSeedImage,
  renderSeedPdf,
  type GeneratedSeedAsset,
} from "../seed-media";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function makeMockMediaMap(): Promise<Map<string, GeneratedSeedAsset>> {
  const catalog = getSeedAssetCatalog();
  const map = new Map<string, GeneratedSeedAsset>();
  for (const img of catalog.images) {
    map.set(img.key, await renderSeedImage(img));
  }
  for (const pdf of catalog.pdfs) {
    map.set(pdf.key, renderSeedPdf(pdf));
  }
  return map;
}

test("seedUuid is deterministic and valid UUIDv4 format", () => {
  const a = seedUuid("post:job-1");
  const b = seedUuid("post:job-1");
  const c = seedUuid("post:job-2");
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, UUID_REGEX);
});

test("personas cover all required roles, ban states, and valid E.164 phones", () => {
  const personas = getSeedPersonas({});
  assert.equal(personas.length, 10);
  assert.equal(personas[0].phone, "+14155550100");
  assert.equal(personas[0].role, "ADMIN");
  assert.ok(personas.some((p) => p.role === "MODERATOR"));
  assert.ok(personas.some((p) => p.banned && p.banExpires === null));
  assert.ok(
    personas.some(
      (p) => p.banned && p.banExpires !== null && p.banExpires.getTime() < Date.now()
    )
  );

  const phones = new Set<string>();
  for (const persona of personas) {
    const normalized = normalizePhoneE164(persona.phone);
    assert.equal(normalized, persona.phone);
    phones.add(persona.phone);
  }
  assert.equal(phones.size, personas.length);
});

test("getSeedPersonas throws when SEED_ADMIN_PHONE is invalid instead of falling back", () => {
  assert.throws(
    () => getSeedPersonas({ SEED_ADMIN_PHONE: "not-a-phone" }),
    /Invalid SEED_ADMIN_PHONE/
  );
  assert.throws(
    () => getSeedPersonas({ SEED_ADMIN_PHONE: "" }),
    /Invalid SEED_ADMIN_PHONE/
  );
});

test("buildSeedDataset satisfies all schema check constraints and feature coverage", async () => {
  const personas = getSeedPersonas({});
  const userIdByKey = new Map<string, string>();
  const userNodeIdByKey = new Map<string, string>();
  for (const [idx, p] of personas.entries()) {
    userIdByKey.set(p.key, `usr_${String(9 - idx)}_${p.key}`);
    userNodeIdByKey.set(p.key, seedUuid(`node:${p.key}`));
  }
  const mediaByKey = await makeMockMediaMap();
  const dataset = buildSeedDataset({ userIdByKey, userNodeIdByKey, mediaByKey });

  const publishedMain = dataset.posts.filter(
    (p) =>
      p.status === "published" &&
      ["job", "event", "news", "matrimonial"].includes(p.type)
  );
  assert.ok(publishedMain.length >= 32);
  assert.ok(dataset.posts.some((p) => p.status === "pending"));
  assert.ok(dataset.posts.some((p) => p.status === "hidden"));
  assert.ok(dataset.lifeEvents.length >= 10);
  assert.ok(dataset.comments.length >= 45);
  assert.ok(dataset.postLikes.length >= 65);
  assert.ok(dataset.conversations.length >= 8);

  for (const persona of personas.filter((p) => !p.banned)) {
    const uid = userIdByKey.get(persona.key);
    const authoredCount = dataset.posts.filter((p) => p.authorId === uid).length;
    assert.ok(
      authoredCount >= 2,
      `Expected ${persona.key} to have >= 2 posts, got ${authoredCount}`
    );
  }

  for (const ev of dataset.eventNewsPosts) {
    if (ev.startsAt && ev.endsAt) {
      assert.ok(ev.endsAt >= ev.startsAt);
    }
  }
  for (const mat of dataset.matrimonialPosts) {
    assert.ok(mat.age >= 18 && mat.age <= 100);
    assert.equal(mat.adultConsentConfirmed, true);
  }
  for (const att of dataset.postAttachments) {
    assert.ok(
      ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
        att.mimeType
      )
    );
    assert.ok(att.byteSize > 0 && att.byteSize <= 10485760);
  }
  assert.ok(
    dataset.comments.some(
      (c) => (c.body ?? "").trim().length === 0 && c.imageStorageKey !== null
    )
  );
  assert.ok(dataset.comments.some((c) => c.status === "pending"));
  assert.ok(dataset.comments.some((c) => c.status === "hidden"));
  for (const c of dataset.comments) {
    assert.ok((c.body ?? "").trim().length > 0 || c.imageStorageKey !== null);
    if (c.imageMimeType) {
      assert.ok(
        ["image/jpeg", "image/png", "image/webp"].includes(c.imageMimeType)
      );
    }
  }

  for (const edge of dataset.familyEdges) {
    assert.notEqual(edge.fromNodeId, edge.toNodeId);
    if (edge.relationType !== "parent_of") {
      assert.ok(edge.fromNodeId < edge.toNodeId);
    }
  }
  for (const req of dataset.familyConnectionRequests) {
    assert.notEqual(req.requesterUserId, req.recipientUserId);
    assert.notEqual(req.fromNodeId, req.toNodeId);
    if (req.relationType !== "parent_of") {
      assert.ok(req.fromNodeId < req.toNodeId);
    }
  }

  for (const conv of dataset.conversations) {
    assert.ok(
      Buffer.compare(
        Buffer.from(conv.userLowId, "utf8"),
        Buffer.from(conv.userHighId, "utf8")
      ) < 0
    );
    const participants = dataset.conversationParticipants.filter(
      (cp) => cp.conversationId === conv.id
    );
    assert.equal(participants.length, 2);
    const convMsgs = dataset.messages.filter((m) => m.conversationId === conv.id);
    assert.equal(convMsgs.length, conv.lastMessageSeq);
  }

  for (const rep of dataset.reports) {
    if (rep.targetType === "user") {
      assert.notEqual(rep.targetId, rep.reporterId);
    }
    if (rep.status === "open") {
      assert.equal(rep.resolvedAt, null);
    } else {
      assert.ok(rep.resolvedAt !== null);
    }
  }

  const bannedUser = personas.find((p) => p.banned && p.banExpires === null);
  assert.ok(bannedUser);
  const bannedUserId = userIdByKey.get(bannedUser.key);
  assert.ok(
    dataset.moderationLogs.some(
      (log) =>
        log.action === "user_banned" &&
        log.targetType === "user" &&
        log.targetId === bannedUserId
    )
  );
});

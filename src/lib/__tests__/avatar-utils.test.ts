import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAvatarStorageKey,
  buildAvatarUrl,
  getAvatarInitials,
  getAvatarToneClass,
  isValidAvatarUrl,
  parseAvatarStorageKey,
  parseAvatarUrl,
} from "../avatar-utils";

test("buildAvatarUrl and parseAvatarUrl round-trip valid avatar URLs", () => {
  const userId = "user_123-abc";
  const uuid = "12345678-1234-4234-8234-1234567890ab";
  const url = buildAvatarUrl(userId, uuid);
  assert.equal(url, `/api/media/avatars/${userId}?v=${uuid}`);
  assert.deepEqual(parseAvatarUrl(url), { userId, versionUuid: uuid });
  assert.equal(isValidAvatarUrl(url, userId), true);
  assert.equal(isValidAvatarUrl(url, "other-user"), false);
  assert.equal(isValidAvatarUrl("https://evil.example/avatar.png"), false);
});

test("buildAvatarStorageKey and parseAvatarStorageKey round-trip valid keys", () => {
  const userId = "user_abc";
  const uuid = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const key = buildAvatarStorageKey(userId, uuid);
  assert.equal(key, `media/avatars/${userId}/${uuid}.webp`);
  assert.deepEqual(parseAvatarStorageKey(key), { userId, versionUuid: uuid });
  assert.equal(parseAvatarStorageKey("media/post/user_abc/file.png"), null);
});

test("getAvatarInitials and getAvatarToneClass produce deterministic outputs", () => {
  assert.equal(getAvatarInitials("Aarav Patel"), "AP");
  assert.equal(getAvatarInitials("Admin"), "AD");
  assert.equal(getAvatarInitials("  "), "?");
  assert.equal(getAvatarToneClass("user-1"), getAvatarToneClass("user-1"));
});

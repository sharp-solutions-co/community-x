import assert from "node:assert/strict";
import test from "node:test";
import {
  isOfficialOnlyPostType,
  requiresModeratorApprovalForPost,
} from "../policy";

test("isOfficialOnlyPostType restricts only event and news posts", () => {
  assert.equal(isOfficialOnlyPostType("event"), true);
  assert.equal(isOfficialOnlyPostType("news"), true);
  assert.equal(isOfficialOnlyPostType("newborn"), false);
  assert.equal(isOfficialOnlyPostType("obituary"), false);
  assert.equal(isOfficialOnlyPostType("matrimonial"), false);
  assert.equal(isOfficialOnlyPostType("job"), false);
  assert.equal(isOfficialOnlyPostType("general"), false);
});

test("requiresModeratorApprovalForPost queues matrimonial, newborn, and obituary for normal users", () => {
  for (const type of ["matrimonial", "newborn", "obituary"] as const) {
    assert.equal(requiresModeratorApprovalForPost(type, "USER"), true);
    assert.equal(requiresModeratorApprovalForPost(type, null), true);
    assert.equal(requiresModeratorApprovalForPost(type, "MODERATOR"), false);
    assert.equal(requiresModeratorApprovalForPost(type, "ADMIN"), false);
  }

  assert.equal(requiresModeratorApprovalForPost("general", "USER"), false);
  assert.equal(requiresModeratorApprovalForPost("job", "USER"), false);
});

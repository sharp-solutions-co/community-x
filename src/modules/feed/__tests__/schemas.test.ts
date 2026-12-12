import assert from "node:assert/strict";
import test from "node:test";
import { createCommentSchema, createGeneralPostSchema } from "../schemas";

const samplePostId = "fbd9c5d6-c1ef-487a-816a-dbe4831ef4c4";

test("createCommentSchema accepts text-only comments with omitted, null, or empty externalUrl", () => {
  for (const externalUrl of [undefined, null, ""]) {
    const parsed = createCommentSchema.safeParse({
      postId: samplePostId,
      body: "wow",
      ...(externalUrl !== undefined ? { externalUrl } : {}),
      imageReceipt: null,
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.body, "wow");
      assert.equal(parsed.data.externalUrl, null);
    }
  }
});

test("createCommentSchema rejects empty comment without image and rejects invalid externalUrl", () => {
  const empty = createCommentSchema.safeParse({
    postId: samplePostId,
    body: "   ",
    imageReceipt: null,
  });
  assert.equal(empty.success, false);

  const badUrl = createCommentSchema.safeParse({
    postId: samplePostId,
    body: "wow",
    externalUrl: "not-a-url",
    imageReceipt: null,
  });
  assert.equal(badUrl.success, false);
});

test("createGeneralPostSchema accepts null and undefined externalUrl", () => {
  const parsed = createGeneralPostSchema.safeParse({
    type: "general",
    body: "Hello community",
    externalUrl: null,
    attachmentReceipts: [],
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.externalUrl, null);
  }
});

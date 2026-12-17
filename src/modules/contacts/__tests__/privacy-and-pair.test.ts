import assert from "node:assert/strict";
import test from "node:test";
import { canonicalPair } from "../../../lib/pair";
import { canViewPhone } from "../../auth/privacy";
import { requestTrustedContactSchema } from "../schemas";

test("canViewPhone allows self, public numbers, and 1-hop trusted contacts", () => {
  assert.equal(
    canViewPhone("u1", { id: "u1", phoneVisibility: "private" }),
    true
  );
  assert.equal(
    canViewPhone(null, { id: "u1", phoneVisibility: "public" }),
    true
  );
  assert.equal(
    canViewPhone("u2", { id: "u1", phoneVisibility: "private" }),
    false
  );
  assert.equal(
    canViewPhone(
      "u2",
      { id: "u1", phoneVisibility: "private" },
      { isTrustedContact: true }
    ),
    true
  );
  assert.equal(
    canViewPhone(
      null,
      { id: "u1", phoneVisibility: "private" },
      { isTrustedContact: true }
    ),
    false
  );
});

test("canonicalPair sorts user IDs deterministically by UTF-8 bytes", () => {
  assert.deepEqual(canonicalPair("usr_b", "usr_a"), ["usr_a", "usr_b"]);
  assert.deepEqual(canonicalPair("usr_a", "usr_b"), ["usr_a", "usr_b"]);
});

test("requestTrustedContactSchema trims optional message and validates target", () => {
  const empty = requestTrustedContactSchema.safeParse({
    targetUserId: "u2",
    message: "   ",
  });
  assert.equal(empty.success, true);
  if (empty.success) {
    assert.equal(empty.data.message, null);
  }

  const invalid = requestTrustedContactSchema.safeParse({
    targetUserId: "",
  });
  assert.equal(invalid.success, false);
});

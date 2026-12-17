import assert from "node:assert/strict";
import test from "node:test";
import {
  groupNewMembersForFeed,
  mapNewMemberGroupsToPostIndices,
} from "../new-members-feed";
import type { NewMemberItem } from "../../modules/feed/queries";

function makeMember(id: string, minutesAgo: number): NewMemberItem {
  const base = Date.UTC(2026, 5, 1, 12, 0, 0);
  return {
    id,
    name: `Member ${id}`,
    image: null,
    createdAt: new Date(base - minutesAgo * 60 * 1000).toISOString(),
  };
}

test("groupNewMembersForFeed combines members within 15 minute window", () => {
  const members = [
    makeMember("a1", 5),
    makeMember("a2", 12),
    makeMember("b1", 60),
    makeMember("c1", 180),
  ];

  const groups = groupNewMembersForFeed(members);

  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups[0]?.members.map((m) => m.id),
    ["a1", "a2"]
  );
  assert.deepEqual(
    groups[1]?.members.map((m) => m.id),
    ["b1"]
  );
  assert.deepEqual(
    groups[2]?.members.map((m) => m.id),
    ["c1"]
  );
});

test("groupNewMembersForFeed handles unsorted input newest first", () => {
  const members = [makeMember("old", 120), makeMember("new", 2)];

  const groups = groupNewMembersForFeed(members);

  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.members[0]?.id, "new");
  assert.equal(groups[1]?.members[0]?.id, "old");
});

test("mapNewMemberGroupsToPostIndices spreads groups non-adjacently without stacking", () => {
  const groups = groupNewMembersForFeed([
    makeMember("m1", 10),
    makeMember("m2", 50),
    makeMember("m3", 100),
    makeMember("m4", 200),
  ]);

  const map = mapNewMemberGroupsToPostIndices(groups, 12);
  const indices = [...map.keys()];

  assert.equal(indices.length, 4);
  for (let i = 1; i < indices.length; i++) {
    assert.ok(indices[i] - indices[i - 1] >= 2);
  }
  for (const idx of indices) {
    assert.ok(idx >= 1 && idx < 12);
    assert.equal(map.get(idx)?.length, 1);
  }
});

test("mapNewMemberGroupsToPostIndices shows first group cleanly on short feeds", () => {
  const groups = groupNewMembersForFeed([
    makeMember("m1", 10),
    makeMember("m2", 50),
  ]);

  const map = mapNewMemberGroupsToPostIndices(groups, 1);
  assert.equal(map.size, 1);
  assert.equal(map.get(0)?.[0]?.members[0]?.id, "m1");
});

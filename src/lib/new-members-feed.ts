import type { NewMemberItem } from "@/modules/feed/queries";

export type NewMemberFeedGroup = {
  key: string;
  members: NewMemberItem[];
  joinedAt: string;
};

const DEFAULT_SAME_TIME_WINDOW_MS = 15 * 60 * 1000;

export function groupNewMembersForFeed(
  members: NewMemberItem[],
  windowMs: number = DEFAULT_SAME_TIME_WINDOW_MS
): NewMemberFeedGroup[] {
  if (members.length === 0) return [];

  const sorted = [...members].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const groups: NewMemberFeedGroup[] = [];

  for (const member of sorted) {
    const memberTime = new Date(member.createdAt).getTime();
    const currentGroup = groups[groups.length - 1];
    if (currentGroup) {
      const anchorTime = new Date(currentGroup.joinedAt).getTime();
      if (Math.abs(anchorTime - memberTime) <= windowMs) {
        currentGroup.members.push(member);
        continue;
      }
    }
    groups.push({
      key: member.id,
      members: [member],
      joinedAt: member.createdAt,
    });
  }

  return groups;
}

export function mapNewMemberGroupsToPostIndices(
  groups: NewMemberFeedGroup[],
  postCount: number
): Map<number, NewMemberFeedGroup[]> {
  const slots = new Map<number, NewMemberFeedGroup[]>();
  if (groups.length === 0 || postCount <= 0) return slots;

  const baseOffsets = [1, 4, 7, 10, 14];
  let prevIndex = -2;

  for (let groupIdx = 0; groupIdx < groups.length; groupIdx++) {
    const group = groups[groupIdx];
    const firstCode = group.key.charCodeAt(0) || 0;
    const lastCode = group.key.charCodeAt(group.key.length - 1) || 0;
    const jitter = (firstCode + lastCode) % 2;

    const baseOffset =
      groupIdx < baseOffsets.length
        ? baseOffsets[groupIdx]
        : baseOffsets[baseOffsets.length - 1] +
          (groupIdx - baseOffsets.length + 1) * 4;

    const candidate = Math.max(baseOffset + jitter, prevIndex + 2);
    const targetIndex =
      groupIdx === 0 ? Math.min(candidate, postCount - 1) : candidate;

    if (targetIndex >= postCount) {
      break;
    }

    slots.set(targetIndex, [group]);
    prevIndex = targetIndex;
  }

  return slots;
}

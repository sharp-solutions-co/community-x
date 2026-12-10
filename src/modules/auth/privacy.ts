export function canViewPhone(
  viewerId: string | null | undefined,
  targetUser: {
    id: string;
    phoneVisibility: "public" | "private";
  }
): boolean {
  if (viewerId && viewerId === targetUser.id) {
    return true;
  }
  return targetUser.phoneVisibility === "public";
}

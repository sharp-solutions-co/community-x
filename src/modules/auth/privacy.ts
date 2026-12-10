export function canViewPhone(
  viewerId: string | null | undefined,
  targetUser: {
    id: string;
    phoneVisibility: "public" | "private";
  },
  options?: { isFamilyConnected?: boolean }
): boolean {
  if (viewerId && viewerId === targetUser.id) {
    return true;
  }
  if (targetUser.phoneVisibility === "public") {
    return true;
  }
  return Boolean(viewerId && options?.isFamilyConnected);
}

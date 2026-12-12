import { isModeratorOrAdmin } from "@/lib/permissions";
import type { PostType } from "./schemas";

export function isOfficialOnlyPostType(type: PostType): boolean {
  return type === "event" || type === "news";
}

export function requiresModeratorApprovalForPost(
  type: PostType,
  role: string | null | undefined
): boolean {
  return (
    (type === "matrimonial" || type === "newborn" || type === "obituary") &&
    !isModeratorOrAdmin(role)
  );
}

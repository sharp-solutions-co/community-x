import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, userAc } from "better-auth/plugins/admin/access";

const statements = {
  ...defaultStatements,
  post: ["create_event", "create_news", "create_life_event", "moderate"],
} as const;

export const ac = createAccessControl(statements);

export const USER = ac.newRole({
  ...userAc.statements,
});

export const MODERATOR = ac.newRole({
  ...userAc.statements,
  user: [],
  post: ["create_event", "create_news", "create_life_event", "moderate"],
});

export const ADMIN = ac.newRole({
  ...adminAc.statements,
  post: ["create_event", "create_news", "create_life_event", "moderate"],
});

export const roles = {
  ADMIN,
  MODERATOR,
  USER,
} as const;

export type AppRole = keyof typeof roles;

export function isModeratorOrAdmin(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "MODERATOR";
}

export function isAdmin(role: string | null | undefined): boolean {
  return role === "ADMIN";
}

export function canPublishOfficialPost(role: string | null | undefined): boolean {
  return isModeratorOrAdmin(role);
}

export function canBanTarget({
  actorRole,
  actorId,
  targetRole,
  targetId,
}: {
  actorRole: string | null | undefined;
  actorId: string;
  targetRole: string | null | undefined;
  targetId: string;
}): boolean {
  if (actorId === targetId) return false;
  if (actorRole === "ADMIN") {
    return targetRole !== "ADMIN";
  }
  if (actorRole === "MODERATOR") {
    return (targetRole ?? "USER") === "USER";
  }
  return false;
}

export function isActivelyBanned(u: {
  banned?: boolean | null;
  banExpires?: Date | string | null;
}): boolean {
  if (!u.banned) return false;
  if (!u.banExpires) return true;
  const expiresAt =
    u.banExpires instanceof Date ? u.banExpires : new Date(u.banExpires);
  return expiresAt.getTime() > Date.now();
}

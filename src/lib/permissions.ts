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
  user: ["list", "ban"],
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

export function canPublishOfficialPost(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "MODERATOR";
}

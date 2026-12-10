import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, userAc } from "better-auth/plugins/admin/access";

const statements = {
  ...defaultStatements,
} as const;

export const ac = createAccessControl(statements);

export const USER = ac.newRole({
  ...userAc.statements,
});

export const MODERATOR = ac.newRole({
  ...userAc.statements,
  user: ["list", "ban"],
});

export const ADMIN = ac.newRole({
  ...adminAc.statements,
});

export const roles = {
  ADMIN,
  MODERATOR,
  USER,
} as const;

export type AppRole = keyof typeof roles;

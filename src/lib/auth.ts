import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { phoneNumber } from "better-auth/plugins/phone-number";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ac, roles } from "@/lib/permissions";
import { normalizePhoneE164 } from "@/lib/phone";
import { isValidAvatarUrl } from "@/lib/avatar-utils";

export const auth = betterAuth({
  appName: "Community X",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      phoneVisibility: {
        type: "string",
        required: false,
        defaultValue: "private",
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          let resolvedPhone =
            typeof u.phoneNumber === "string"
              ? normalizePhoneE164(u.phoneNumber)
              : null;

          if (
            !resolvedPhone &&
            typeof u.email === "string" &&
            u.email.endsWith("@phone.local")
          ) {
            const digits = u.email.slice(0, -"@phone.local".length);
            resolvedPhone = normalizePhoneE164(`+${digits}`);
          }

          if (!resolvedPhone) {
            throw new APIError("BAD_REQUEST", {
              message: "A valid E.164 phone number is required.",
            });
          }

          const resolvedVisibility =
            u.phoneVisibility === "public" ? "public" : "private";

          if (u.image !== undefined && u.image !== null) {
            throw new APIError("BAD_REQUEST", {
              message: "Invalid profile photo URL.",
            });
          }

          return {
            data: {
              ...u,
              phoneNumber: resolvedPhone,
              phoneVisibility: resolvedVisibility,
            },
          };
        },
      },
      update: {
        before: async (u) => {
          const nextData = { ...u };

          if (typeof u.phoneNumber === "string") {
            const normalized = normalizePhoneE164(u.phoneNumber);
            if (!normalized) {
              throw new APIError("BAD_REQUEST", {
                message: "A valid E.164 phone number is required.",
              });
            }
            nextData.phoneNumber = normalized;
          }

          if (
            u.phoneVisibility !== undefined &&
            u.phoneVisibility !== "public" &&
            u.phoneVisibility !== "private"
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "Phone visibility must be public or private.",
            });
          }

          if (u.image !== undefined && u.image !== null) {
            const targetUserId = typeof u.id === "string" ? u.id : undefined;
            if (
              typeof u.image !== "string" ||
              !isValidAvatarUrl(u.image, targetUserId)
            ) {
              throw new APIError("BAD_REQUEST", {
                message: "Invalid profile photo URL.",
              });
            }
          }

          return { data: nextData };
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
  },
  plugins: [
    phoneNumber({
      requireVerification: false,
      phoneNumberValidator: (phone) => normalizePhoneE164(phone) !== null,
      sendOTP: async ({ phoneNumber: phone, code }) => {
        if (process.env.NODE_ENV !== "production") {
          console.info(`[auth:otp-stub] phone=${phone} code=${code}`);
        }
      },
    }),
    admin({
      defaultRole: "USER",
      adminRoles: ["ADMIN"],
      ac,
      roles,
    }),
    bearer(),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

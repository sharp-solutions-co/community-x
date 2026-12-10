import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { phoneNumber } from "better-auth/plugins/phone-number";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ac, roles } from "@/lib/permissions";
import { normalizePhoneE164 } from "@/lib/phone";

export const auth = betterAuth({
  appName: "Community X",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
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
          if (!u.phoneNumber && typeof u.email === "string" && u.email.endsWith("@phone.local")) {
            const digits = u.email.slice(0, -"@phone.local".length);
            const normalized = normalizePhoneE164(`+${digits}`);
            if (normalized) {
              return {
                data: {
                  ...u,
                  phoneNumber: normalized,
                },
              };
            }
          }
          return { data: u };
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
        // Live SMS/WhatsApp OTP is deferred; log in non-production for local testing.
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

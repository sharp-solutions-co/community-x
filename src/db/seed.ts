import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { normalizePhoneE164, phoneToPlaceholderEmail } from "@/lib/phone";

async function seed() {
  const rawPhone = process.env.SEED_ADMIN_PHONE ?? "+14155550100";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "Admin@123456";
  const name = process.env.SEED_ADMIN_NAME ?? "Community Admin";

  const phone = normalizePhoneE164(rawPhone);
  if (!phone) {
    throw new Error(`Invalid SEED_ADMIN_PHONE: ${rawPhone}`);
  }

  const existing = await db
    .select({ id: user.id, role: user.role })
    .from(user)
    .where(eq(user.phoneNumber, phone))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].role !== "ADMIN") {
      await db
        .update(user)
        .set({ role: "ADMIN" })
        .where(eq(user.id, existing[0].id));
      console.log(`Updated existing user (${phone}) to ADMIN.`);
    } else {
      console.log(`Admin user already exists (${phone}). Skipping.`);
    }
    return;
  }

  const created = await auth.api.signUpEmail({
    body: {
      name,
      email: phoneToPlaceholderEmail(phone),
      password,
      phoneVisibility: "private",
    },
  });

  await db
    .update(user)
    .set({
      role: "ADMIN",
      phoneNumberVerified: true,
    })
    .where(eq(user.id, created.user.id));

  console.log(`Seeded ADMIN user: ${name} (${phone})`);
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });

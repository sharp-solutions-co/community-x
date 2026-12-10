import { sql } from "drizzle-orm";
import { db } from "@/db";
import { actionRateLimit } from "@/db/schema";

type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export async function consumeRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  const windowStart = now - windowMs;

  const [row] = await db
    .insert(actionRateLimit)
    .values({
      id: crypto.randomUUID(),
      key,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: actionRateLimit.key,
      set: {
        count: sql`CASE WHEN ${actionRateLimit.lastRequest} <= ${windowStart} THEN 1 ELSE ${actionRateLimit.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${actionRateLimit.lastRequest} <= ${windowStart} THEN ${now} ELSE ${actionRateLimit.lastRequest} END`,
      },
    })
    .returning({
      count: actionRateLimit.count,
      lastRequest: actionRateLimit.lastRequest,
    });

  if (!row) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (row.count > maxRequests) {
    const remainingMs = Math.max(0, row.lastRequest + windowMs - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function extractClientIp(requestHeaders: Headers): string | null {
  if (process.env.TRUST_PROXY === "true") {
    const cfIp = requestHeaders.get("cf-connecting-ip")?.trim();
    if (cfIp) {
      return cfIp;
    }

    const vercelForwarded = requestHeaders.get("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const firstIp = vercelForwarded.split(",")[0]?.trim();
      if (firstIp) {
        return firstIp;
      }
    }

    const flyIp = requestHeaders.get("fly-client-ip")?.trim();
    if (flyIp) {
      return flyIp;
    }

    const forwardedFor = requestHeaders.get("x-forwarded-for");
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim();
      if (firstIp) {
        return firstIp;
      }
    }

    const realIp = requestHeaders.get("x-real-ip")?.trim();
    if (realIp) {
      return realIp;
    }
  }

  return null;
}

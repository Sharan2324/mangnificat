import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import { RateLimitError } from "@/lib/errors/app-error";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: Date;
}

export async function consumeRateLimit(options: {
  key: string;
  maxAttempts: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const prisma = getPrisma();
  const now = new Date();
  const nextReset = new Date(now.getTime() + options.windowSeconds * 1000);

  // Atomic single-statement upsert prevents READ COMMITTED lost-update races.
  const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
    INSERT INTO "RateLimitEntry" ("key", "count", "resetAt", "updatedAt")
    VALUES (${options.key}, 1, ${nextReset}, ${now})
    ON CONFLICT ("key") DO UPDATE
      SET "count" = CASE
          WHEN "RateLimitEntry"."resetAt" <= ${now} THEN 1
          ELSE "RateLimitEntry"."count" + 1
        END,
        "resetAt" = CASE
          WHEN "RateLimitEntry"."resetAt" <= ${now} THEN ${nextReset}
          ELSE "RateLimitEntry"."resetAt"
        END,
        "updatedAt" = ${now}
    RETURNING "count", "resetAt"
  `;

  const row = rows[0];
  if (!row) {
    throw new Error("Rate limit upsert failed to return state");
  }

  const resetAt = new Date(row.resetAt);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((resetAt.getTime() - now.getTime()) / 1000)
  );
  const allowed = row.count <= options.maxAttempts;

  return {
    allowed,
    count: row.count,
    remaining: Math.max(0, options.maxAttempts - row.count),
    retryAfterSeconds,
    resetAt,
  };
}

export async function enforceRateLimit(options: {
  key: string;
  maxAttempts: number;
  windowSeconds: number;
  message?: string;
}): Promise<RateLimitResult> {
  const res = await consumeRateLimit(options);
  if (!res.allowed) {
    throw new RateLimitError(res.retryAfterSeconds, options.message);
  }
  return res;
}

export async function clearRateLimit(key: string): Promise<void> {
  const prisma = getPrisma();
  await prisma.rateLimitEntry.deleteMany({
    where: { key },
  });
}

import { prisma } from "@/lib/prisma";
import { hashRateLimitKey } from "@/lib/security";

type RateLimitOptions = {
  scope: string;
  key: string;
  limit: number;
  windowSeconds: number;
};

export function clientAddress(request: Request) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwardedFor = request.headers.get("x-forwarded-for");
  const forwardedAddresses = forwardedFor?.split(",").map((address) => address.trim()).filter(Boolean);
  return forwardedAddresses?.at(-1) || "unknown";
}

export async function consumeRateLimit({
  scope,
  key,
  limit,
  windowSeconds,
}: RateLimitOptions) {
  const now = Math.floor(Date.now() / 1000);
  const bucketId = hashRateLimitKey(scope, key);
  const cutoff = BigInt(now - windowSeconds);
  const currentTime = BigInt(now);
  const rows = await prisma.$queryRaw<Array<{ attempts: number; windowStartedAt: bigint }>>`
    INSERT INTO "RateLimitBucket" ("id", "windowStartedAt", "attempts")
    VALUES (${bucketId}, ${currentTime}, 1)
    ON CONFLICT("id") DO UPDATE SET
      "windowStartedAt" = CASE
        WHEN "RateLimitBucket"."windowStartedAt" <= ${cutoff} THEN ${currentTime}
        ELSE "RateLimitBucket"."windowStartedAt"
      END,
      "attempts" = CASE
        WHEN "RateLimitBucket"."windowStartedAt" <= ${cutoff} THEN 1
        ELSE "RateLimitBucket"."attempts" + 1
      END
    RETURNING "attempts", "windowStartedAt"
  `;

  await prisma.$executeRaw`
    DELETE FROM "RateLimitBucket"
    WHERE "windowStartedAt" < ${BigInt(now - 24 * 60 * 60)}
  `;

  const bucket = rows[0];
  if (!bucket) throw new Error("Rate limit counter could not be updated.");
  const retryAfterSeconds = Math.max(
    1,
    Number(bucket.windowStartedAt) + windowSeconds - now,
  );
  return {
    allowed: bucket.attempts <= limit,
    retryAfterSeconds,
  };
}

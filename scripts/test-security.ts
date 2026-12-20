import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  decryptNid,
  encryptNid,
  hashNid,
  hashPassport,
  hashRateLimitKey,
  maskNid,
} from "../src/lib/security";
import { consumeRateLimit } from "../src/lib/rate-limit";
import { prisma } from "../src/lib/prisma";

async function main() {
  const previousHashKey = process.env.PASSPORT_HASH_KEY;
  const testHashKey = randomBytes(32).toString("hex");
  process.env.PASSPORT_HASH_KEY = testHashKey;

  const normalizedHash = hashPassport(" a12345678 ");
  assert.equal(normalizedHash, hashPassport("A12345678"));
  assert.notEqual(normalizedHash, createHash("sha256").update("A12345678").digest("hex"));
  process.env.PASSPORT_HASH_KEY = randomBytes(32).toString("hex");
  assert.notEqual(normalizedHash, hashPassport("A12345678"));

  const nid = "1234567890123";
  assert.equal(decryptNid(encryptNid(nid)), nid);
  assert.equal(hashNid(` ${nid.slice(0, 5)} ${nid.slice(5)} `), hashNid(nid));
  assert.notEqual(hashNid(nid), hashNid("1234567890124"));
  assert.equal(maskNid(nid), "*********0123");

  const scope = `test-${randomUUID()}`;
  const key = "test-client";
  const bucketId = hashRateLimitKey(scope, key);
  try {
    assert.equal((await consumeRateLimit({ scope, key, limit: 2, windowSeconds: 60 })).allowed, true);
    assert.equal((await consumeRateLimit({ scope, key, limit: 2, windowSeconds: 60 })).allowed, true);
    assert.equal((await consumeRateLimit({ scope, key, limit: 2, windowSeconds: 60 })).allowed, false);
    console.log("Passport/NID protection and database-backed rate-limit tests passed.");
  } finally {
    await prisma.$executeRaw`DELETE FROM "RateLimitBucket" WHERE "id" = ${bucketId}`;
    if (previousHashKey === undefined) delete process.env.PASSPORT_HASH_KEY;
    else process.env.PASSPORT_HASH_KEY = previousHashKey;
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

import { loadEnvConfig } from "@next/env";
import { decryptPassport, hashPassport } from "../src/lib/security";
import { prisma } from "../src/lib/prisma";

loadEnvConfig(process.cwd());

async function main() {
  const users = await prisma.user.findMany({
    where: {
      passportEncrypted: { not: null },
      passportHash: { not: null },
    },
    select: { id: true, passportEncrypted: true, passportHash: true },
  });
  const migrated = users.flatMap((user) => {
    if (!user.passportEncrypted || !user.passportHash) return [];
    return [{
      id: user.id,
      passportHash: hashPassport(decryptPassport(user.passportEncrypted)),
    }];
  });
  const uniqueHashes = new Set(migrated.map((user) => user.passportHash));
  if (uniqueHashes.size !== migrated.length) {
    throw new Error("Duplicate passport hashes detected; no database changes were made.");
  }
  const currentHashes = new Map(users.map((user) => [user.id, user.passportHash]));
  const pending = migrated.filter((user) => user.passportHash !== currentHashes.get(user.id));

  if (!process.argv.includes("--apply")) {
    console.log(
      `Dry run complete: ${pending.length} of ${migrated.length} user passport hash(es) need migration.`,
    );
    if (pending.length > 0) {
      console.log("Back up the database, then rerun with --apply during a maintenance window.");
    }
    return;
  }

  if (pending.length === 0) {
    console.log("All user passport hashes already use the configured key.");
    return;
  }

  await prisma.$transaction(async (transaction) => {
    for (const user of pending) {
      await transaction.user.update({
        where: { id: user.id },
        data: { passportHash: user.passportHash },
      });
    }
    await transaction.otpChallenge.deleteMany();
  });
  console.log(`Migrated ${pending.length} passport hash(es); pending OTP challenges were cleared.`);
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

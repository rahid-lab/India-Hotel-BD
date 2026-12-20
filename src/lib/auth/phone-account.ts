import { prisma } from "@/lib/prisma";
import { phoneNumberLookupCandidates } from "@/lib/twilio-verify";

export async function findPhoneAccount(normalizedPhone: string) {
  const matches = await prisma.user.findMany({
    where: { phone: { in: phoneNumberLookupCandidates(normalizedPhone) } },
    select: { id: true, name: true, email: true, phone: true },
    take: 2,
  });

  return {
    user: matches.length === 1 ? matches[0] : null,
    ambiguous: matches.length > 1,
  };
}

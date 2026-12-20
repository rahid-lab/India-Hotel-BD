import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  const record =
    session?.role === "user"
      ? await prisma.user.findUnique({
          where: { id: session.id },
          select: { name: true, avatarUrl: true },
        })
      : null;
  const user = record
    ? { name: record.name, avatarUrl: record.avatarUrl }
    : null;

  return NextResponse.json(
    { user },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

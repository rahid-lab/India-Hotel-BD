import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { error: "অনুমতি নেই।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      address: true,
      passportVerified: true,
      nidVerified: true,
      createdAt: true,
      bookings: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(
    {
      users: users.map((user) => ({
        ...user,
        bookingCount: user.bookings.length,
        bookings: undefined,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

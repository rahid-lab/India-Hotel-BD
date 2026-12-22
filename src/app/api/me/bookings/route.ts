import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/security";
import { prisma } from "@/lib/prisma";
import { prismaApiErrorResponse } from "@/lib/api-errors";

export const dynamic = "force-dynamic";

const bookingSelect = {
  id: true,
  bookingRef: true,
  checkIn: true,
  checkOut: true,
  guests: true,
  nights: true,
  status: true,
  paymentStatus: true,
  paymentMethod: true,
  displayPrice: true,
  finalPriceINR: true,
  displayCurrency: true,
  hotel: { select: { name: true, city: true, image: true, source: true } },
  room: { select: { name: true } },
} satisfies Prisma.BookingSelect;

type DashboardBookingRecord = Prisma.BookingGetPayload<{
  select: typeof bookingSelect;
}>;

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json(
      { error: "লগইন করুন।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  let user: { name: string; phone: string | null; email: string | null; createdAt: Date } | null;
  let bookings: DashboardBookingRecord[];
  try {
    [user, bookings] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.id },
        select: {
          name: true,
          phone: true,
          email: true,
          createdAt: true,
        },
      }),
      prisma.booking.findMany({
        where: { userId: session.id },
        select: bookingSelect,
        orderBy: { createdAt: "desc" },
      }),
    ]);
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }
  if (!user) {
    return NextResponse.json(
      { error: "ব্যবহারকারী পাওয়া যায়নি।" },
      { status: 404, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return NextResponse.json(
    {
      user,
      bookings: bookings.map((booking) => ({
        ...booking,
        displayPrice: Number(booking.displayPrice.toString()),
        finalPriceINR: Number(booking.finalPriceINR.toString()),
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

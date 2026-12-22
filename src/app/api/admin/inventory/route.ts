import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { calculateRoomInventory } from "@/lib/admin-inventory";
import { ensureSeeded } from "@/lib/hotels";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const dateOnlySchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });

const querySchema = z.object({
  checkIn: dateOnlySchema.optional(),
  checkOut: dateOnlySchema.optional(),
});

function addUtcDay(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { error: "অনুমতি নেই।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const params = new URL(request.url).searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const parsed = querySchema.safeParse({
    checkIn: params.get("checkIn") ?? undefined,
    checkOut: params.get("checkOut") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "চেক-ইন ও চেক-আউটের তারিখ সঠিক নয়।" },
      { status: 400 },
    );
  }

  const checkInValue = parsed.data.checkIn ?? today;
  const checkOutValue = parsed.data.checkOut ?? addUtcDay(checkInValue);
  const checkIn = new Date(`${checkInValue}T00:00:00.000Z`);
  const checkOut = new Date(`${checkOutValue}T00:00:00.000Z`);
  const nights = (checkOut.getTime() - checkIn.getTime()) / (24 * 60 * 60 * 1000);
  if (nights < 1 || nights > 31) {
    return NextResponse.json(
      { error: "তারিখের ব্যবধান ১ থেকে ৩১ রাতের মধ্যে হতে হবে।" },
      { status: 400 },
    );
  }

  const now = new Date();
  const pendingCutoff = new Date(now.getTime() - 15 * 60 * 1000);
  await ensureSeeded();
  const rooms = await prisma.roomType.findMany({
    include: {
      hotel: { select: { name: true, city: true, source: true } },
    },
    orderBy: [{ name: "asc" }],
  });
  const bookings = rooms.length
    ? await prisma.booking.findMany({
        where: {
          roomTypeId: { in: rooms.map((room) => room.id) },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
          OR: [
            { status: { in: ["confirmed", "completed", "provider_booking_pending"] } },
            { status: "pending_payment", createdAt: { gt: pendingCutoff } },
          ],
        },
        select: {
          roomTypeId: true,
          checkIn: true,
          checkOut: true,
          createdAt: true,
          status: true,
        },
      })
    : [];
  const bookingsByRoom = new Map<string, typeof bookings>();
  for (const booking of bookings) {
    const current = bookingsByRoom.get(booking.roomTypeId) ?? [];
    current.push(booking);
    bookingsByRoom.set(booking.roomTypeId, current);
  }
  const inventory = rooms.map((room) => ({
    id: room.id,
    hotelName: room.hotel.name,
    city: room.hotel.city,
    source: room.hotel.source,
    roomName: room.name,
    totalRooms: room.totalRooms,
    basePriceINR: Number(room.basePriceINR.toString()),
    nights: calculateRoomInventory(
      room.totalRooms,
      room.hotel.source,
      checkIn,
      checkOut,
      bookingsByRoom.get(room.id) ?? [],
      now,
    ),
  }));
  const localInventory = inventory.filter((room) => room.source === "custom");
  const firstNight = (room: (typeof inventory)[number]) => room.nights[0];

  return NextResponse.json(
    {
      checkIn: checkInValue,
      checkOut: checkOutValue,
      inventory,
      summary: {
        roomTypes: inventory.length,
        trackedRoomTypes: localInventory.length,
        totalConfiguredRooms: localInventory.reduce((total, room) => total + room.totalRooms, 0),
        bookedRooms: localInventory.reduce((total, room) => total + firstNight(room).bookedRooms, 0),
        availableRooms: localInventory.reduce(
          (total, room) => total + (firstNight(room).availableRooms ?? 0),
          0,
        ),
        supplierPendingBookings: inventory.reduce(
          (total, room) => total + firstNight(room).providerPendingBookings,
          0,
        ),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

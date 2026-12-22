import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { isAdmin } from "@/lib/admin";
import { hotelUpdateSchema } from "@/lib/admin-hotel-validation";
import { serializeHotel } from "@/lib/hotels";
import { prisma } from "@/lib/prisma";

class HotelNotFoundError extends Error {}
class HotelHasBookingsError extends Error {}
class RoomDoesNotBelongToHotelError extends Error {}
class ProviderRoomEditNotAllowedError extends Error {}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const { id } = await context.params;
  const parsed = hotelUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) {
    return NextResponse.json({ error: "পরিবর্তনের তথ্য দিন।" }, { status: 400 });
  }
  const { images, amenities, rooms, markupPercent, ...hotelData } = parsed.data;
  try {
    const hotel = await prisma.$transaction(async (transaction) => {
      const current = await transaction.hotel.findUnique({
        where: { id },
        select: { id: true, source: true, rooms: { select: { id: true } } },
      });
      if (!current) throw new HotelNotFoundError();

      if (rooms !== undefined && current.source !== "custom") {
        throw new ProviderRoomEditNotAllowedError();
      }
      if (rooms) {
        const existingRoomIds = new Set(current.rooms.map((room) => room.id));
        if (rooms.some((room) => !existingRoomIds.has(room.id))) {
          throw new RoomDoesNotBelongToHotelError();
        }
      }

      await transaction.hotel.update({
        where: { id },
        data: {
          ...hotelData,
          ...(images === undefined
            ? {}
            : { image: images[0] ?? "", images: JSON.stringify(images) }),
          ...(amenities === undefined ? {} : { amenities: JSON.stringify(amenities) }),
        },
      });

      for (const room of rooms ?? []) {
        await transaction.roomType.update({
          where: { id: room.id },
          data: {
            basePriceINR: room.basePriceINR,
            maxGuests: room.maxGuests,
            totalRooms: room.totalRooms,
          },
        });
      }

      if (markupPercent !== undefined) {
        const existingMarkup = await transaction.markupRule.findFirst({
          where: { applyTo: "hotel", targetId: id },
          orderBy: { createdAt: "desc" },
        });
        if (existingMarkup) {
          await transaction.markupRule.update({
            where: { id: existingMarkup.id },
            data: {
              markupType: "percentage",
              value: markupPercent,
              isActive: true,
            },
          });
        } else {
          await transaction.markupRule.create({
            data: {
              applyTo: "hotel",
              targetId: id,
              markupType: "percentage",
              value: markupPercent,
              isActive: true,
            },
          });
        }
      }

      const updated = await transaction.hotel.findUnique({
        where: { id },
        include: { rooms: true },
      });
      if (!updated) throw new HotelNotFoundError();
      return {
        ...serializeHotel(updated),
        ...(markupPercent === undefined ? {} : { markupPercent }),
      };
    });
    return NextResponse.json({ hotel });
  } catch (error) {
    if (error instanceof HotelNotFoundError) {
      return NextResponse.json({ error: "হোটেলটি পাওয়া যায়নি।" }, { status: 404 });
    }
    if (error instanceof RoomDoesNotBelongToHotelError) {
      return NextResponse.json({ error: "রুমের তথ্য এই হোটেলের সঙ্গে মেলে না।" }, { status: 400 });
    }
    if (error instanceof ProviderRoomEditNotAllowedError) {
      return NextResponse.json(
        { error: "সরবরাহকারী হোটেলের রুম ও মূল্য তথ্য সরাসরি সম্পাদনা করা যায় না।" },
        { status: 409 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "হোটেলটি পাওয়া যায়নি।" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const { id } = await context.params;
  try {
    await prisma.$transaction(async (transaction) => {
      const bookings = await transaction.booking.count({ where: { hotelId: id } });
      if (bookings > 0) throw new HotelHasBookingsError();
      await transaction.hotel.delete({ where: { id } });
    });
  } catch (error) {
    if (error instanceof HotelHasBookingsError) {
      return NextResponse.json(
        { error: "এই হোটেলে বুকিং আছে, তাই মুছতে পারবেন না। আগে বুকিং বাতিল করুন।" },
        { status: 409 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "হোটেলটি পাওয়া যায়নি।" }, { status: 404 });
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        { error: "এই হোটেলে বুকিং আছে, তাই মুছতে পারবেন না।" },
        { status: 409 },
      );
    }
    throw error;
  }
  return NextResponse.json({ success: true });
}

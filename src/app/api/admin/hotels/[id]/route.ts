import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(5).max(200).optional(),
  starRating: z.number().int().min(1).max(5).optional(),
  rating: z.number().min(0).max(10).optional(),
  verified: z.boolean().optional(),
});

class HotelHasBookingsError extends Error {}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const { id } = await context.params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data || {}).length === 0) {
    return NextResponse.json({ error: "পরিবর্তনের তথ্য দিন।" }, { status: 400 });
  }
  let hotel;
  try {
    hotel = await prisma.hotel.update({
      where: { id },
      data: parsed.data,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "হোটেলটি পাওয়া যায়নি।" }, { status: 404 });
    }
    throw error;
  }
  return NextResponse.json({ hotel });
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

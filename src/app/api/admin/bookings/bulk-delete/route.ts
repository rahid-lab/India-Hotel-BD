import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import {
  BULK_DELETABLE_PAYMENT_STATUSES,
  MAX_BULK_BOOKING_DELETIONS,
} from "@/lib/booking-deletion";
import { withSerializableRetry } from "@/lib/room-inventory";

export const dynamic = "force-dynamic";

const schema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(MAX_BULK_BOOKING_DELETIONS),
});

class BookingSelectionNotFoundError extends Error {}
class BookingSelectionNotDeletableError extends Error {}

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || new Set(parsed.data?.ids).size !== parsed.data?.ids.length) {
    return NextResponse.json({ error: "মুছতে নির্বাচিত booking list সঠিক নয়।" }, { status: 400 });
  }

  try {
    const deletedCount = await withSerializableRetry(async (transaction) => {
      const selectedBookings = await transaction.booking.findMany({
        where: { id: { in: parsed.data.ids } },
        select: { id: true, paymentStatus: true },
      });
      if (selectedBookings.length !== parsed.data.ids.length) {
        throw new BookingSelectionNotFoundError();
      }
      if (selectedBookings.some((booking) =>
        !BULK_DELETABLE_PAYMENT_STATUSES.includes(booking.paymentStatus)
      )) {
        throw new BookingSelectionNotDeletableError();
      }

      const result = await transaction.booking.deleteMany({
        where: {
          id: { in: parsed.data.ids },
          paymentStatus: { in: BULK_DELETABLE_PAYMENT_STATUSES },
        },
      });
      if (result.count !== parsed.data.ids.length) {
        throw new BookingSelectionNotDeletableError();
      }
      return result.count;
    });

    return NextResponse.json({ deletedCount });
  } catch (error) {
    if (error instanceof BookingSelectionNotFoundError) {
      return NextResponse.json({ error: "নির্বাচিত booking-এর কিছু পাওয়া যায়নি; তালিকা refresh করুন।" }, { status: 404 });
    }
    if (error instanceof BookingSelectionNotDeletableError) {
      return NextResponse.json(
        { error: "Paid বা payment অপেক্ষমাণ booking মুছতে পারবেন না। শুধু পরীক্ষামূলক, failed বা refunded booking মুছুন।" },
        { status: 409 },
      );
    }
    throw error;
  }
}

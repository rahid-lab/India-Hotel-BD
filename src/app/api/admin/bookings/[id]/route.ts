import { NextResponse } from "next/server";
import { BookingStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { z } from "zod";
import { getSession } from "@/lib/security";
import {
  assertRoomAvailableForDates,
  RoomUnavailableError,
  withSerializableRetry,
} from "@/lib/room-inventory";

const schema = z.object({
  status: z.enum(["confirmed", "cancelled", "completed"]),
});
const operatingCostSchema = z.object({
  operatingCostINR: z.number().finite().min(0).max(10_000_000),
}).strict();
const verifyManualPaymentSchema = z.object({ verifyManualPayment: z.literal(true) });
const refundManualPaymentSchema = z.object({ markManualRefunded: z.literal(true) });
const paymentSchema = z.union([
  schema,
  operatingCostSchema,
  verifyManualPaymentSchema,
  refundManualPaymentSchema,
]);

class BookingPaymentRequiredError extends Error {}
class BookingRefundRequiredError extends Error {}
class ManualPaymentNotPendingError extends Error {}
class ManualPaymentInventoryUnavailableError extends Error {}
class ManualRefundNotAllowedError extends Error {}
class ProviderBookingNotConfirmedError extends Error {}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const adminSession = await getSession();
  if (!adminSession || adminSession.role !== "admin") {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }
  const { id } = await context.params;
  const parsed = paymentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Status সঠিক নয়।" }, { status: 400 });
  let booking;
  try {
    booking = await withSerializableRetry(async (transaction) => {
      const current = await transaction.booking.findUnique({ where: { id } });
      if (!current) return null;
      if ("operatingCostINR" in parsed.data) {
        return transaction.booking.update({
          where: { id },
          data: { operatingCostINR: parsed.data.operatingCostINR },
        });
      }
      if ("markManualRefunded" in parsed.data) {
        if (
          !(
            current.paymentMethod === PaymentMethod.BKASH ||
            current.paymentMethod === PaymentMethod.NAGAD ||
            current.paymentMethod === PaymentMethod.ROCKET
          ) ||
          current.paymentStatus !== PaymentStatus.VERIFIED ||
          current.status !== "provider_booking_pending"
        ) {
          throw new ManualRefundNotAllowedError();
        }
        return transaction.booking.update({
          where: { id },
          data: {
            status: "cancelled",
            bookingStatus: BookingStatus.CANCELLED,
            paymentStatus: PaymentStatus.REFUNDED,
          },
        });
      }
      if ("verifyManualPayment" in parsed.data) {
        if (
          !(
            current.paymentMethod === PaymentMethod.BKASH ||
            current.paymentMethod === PaymentMethod.NAGAD ||
            current.paymentMethod === PaymentMethod.ROCKET
          ) ||
          current.paymentStatus !== PaymentStatus.PENDING ||
          current.status !== "pending_payment" ||
          !current.transactionId ||
          !current.senderNumber
        ) {
          throw new ManualPaymentNotPendingError();
        }
        const room = await transaction.roomType.findUnique({
          where: { id: current.roomTypeId },
          select: { totalRooms: true, hotel: { select: { source: true } } },
        });
        if (!room) return null;
        if (room.hotel.source === "custom") {
          try {
            await assertRoomAvailableForDates(
              transaction,
              current.roomTypeId,
              room.totalRooms,
              current.checkIn,
              current.checkOut,
              current.id,
            );
          } catch (error) {
            if (error instanceof RoomUnavailableError) {
              throw new ManualPaymentInventoryUnavailableError();
            }
            throw error;
          }
        }
        return transaction.booking.update({
          where: { id },
          data: {
            status: room.hotel.source === "custom" ? "confirmed" : "provider_booking_pending",
            bookingStatus: room.hotel.source === "custom"
              ? BookingStatus.CONFIRMED
              : BookingStatus.PENDING,
            paymentStatus: PaymentStatus.VERIFIED,
            verifiedAt: new Date(),
            paymentVerifiedBy: adminSession.id,
          },
        });
      }

      const requestedStatus = parsed.data.status;
      if (
        (requestedStatus === "confirmed" || requestedStatus === "completed") &&
        current.paymentStatus !== PaymentStatus.VERIFIED
      ) {
        throw new BookingPaymentRequiredError();
      }
      if (requestedStatus === "cancelled" && current.paymentStatus === PaymentStatus.VERIFIED) {
        throw new BookingRefundRequiredError();
      }
      if (current.status === "provider_booking_pending" && requestedStatus === "completed") {
        throw new ProviderBookingNotConfirmedError();
      }

      if (current.status === "cancelled" && requestedStatus !== "cancelled") {
        const room = await transaction.roomType.findUnique({
          where: { id: current.roomTypeId },
          select: { totalRooms: true },
        });
        if (!room) return null;
        await assertRoomAvailableForDates(
          transaction,
          current.roomTypeId,
          room.totalRooms,
          current.checkIn,
          current.checkOut,
        );
      }

      return transaction.booking.update({
        where: { id },
        data: {
          status: requestedStatus,
          bookingStatus: requestedStatus === "cancelled"
            ? BookingStatus.CANCELLED
            : BookingStatus.CONFIRMED,
        },
      });
    });
  } catch (error) {
    if (error instanceof RoomUnavailableError) {
      return NextResponse.json(
        { error: "এই তারিখে রুমটি আর খালি নেই, তাই বুকিংটি পুনরায় নিশ্চিত করা যায়নি।" },
        { status: 409 },
      );
    }
    if (error instanceof BookingPaymentRequiredError) {
      return NextResponse.json(
        { error: "পেমেন্ট যাচাই না হওয়া পর্যন্ত বুকিং নিশ্চিত করা যাবে না।" },
        { status: 409 },
      );
    }
    if (error instanceof BookingRefundRequiredError) {
      return NextResponse.json(
        { error: "পেইড বুকিং বাতিলের আগে refund workflow প্রয়োজন।" },
        { status: 409 },
      );
    }
    if (error instanceof ManualPaymentNotPendingError) {
      return NextResponse.json(
        { error: "এই বুকিংটি manual wallet payment verification-এর জন্য অপেক্ষায় নেই।" },
        { status: 409 },
      );
    }
    if (error instanceof ManualPaymentInventoryUnavailableError) {
      return NextResponse.json(
        { error: "রুমটি আর খালি নেই। বুকিং confirmed করা হয়নি; customer-এর payment manually resolve/refund করুন।" },
        { status: 409 },
      );
    }
    if (error instanceof ManualRefundNotAllowedError) {
      return NextResponse.json(
        { error: "শুধু paid provider booking request-এর refund দিয়ে cancel করা যাবে।" },
        { status: 409 },
      );
    }
    if (error instanceof ProviderBookingNotConfirmedError) {
      return NextResponse.json(
        { error: "Provider booking নিশ্চিত না হওয়া পর্যন্ত request completed করা যাবে না।" },
        { status: 409 },
      );
    }
    throw error;
  }
  if (!booking) return NextResponse.json({ error: "বুকিং পাওয়া যায়নি।" }, { status: 404 });
  return NextResponse.json({ booking });
}

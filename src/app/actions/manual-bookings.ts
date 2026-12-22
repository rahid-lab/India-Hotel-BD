"use server";

import { randomBytes } from "node:crypto";
import { BookingStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ensureSeeded } from "@/lib/hotels";
import { getExchangeRates, ExchangeRateError } from "@/lib/exchange-rates";
import { calculateMarkupINR, selectMarkupRule } from "@/lib/markup";
import { manualBookingSchema, type ManualBookingInput } from "@/lib/manual-booking-validation";
import { getPaymentMethodInfo, isPaymentMethodConfigured, type ManualPaymentMethod } from "@/lib/payment-config";
import { isManualMfsConfigured } from "@/lib/manual-mfs";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSession } from "@/lib/security";
import {
  assertRoomAvailableForDates,
  RoomUnavailableError,
  withSerializableRetry,
} from "@/lib/room-inventory";

const paymentMethodToPrisma = {
  BKASH: PaymentMethod.BKASH,
  NAGAD: PaymentMethod.NAGAD,
  ROCKET: PaymentMethod.ROCKET,
} satisfies Record<ManualPaymentMethod, PaymentMethod>;

type ActionResult =
  | { ok: true; bookingId: string; bookingRef: string }
  | { ok: false; error: string };

class BookingNotPendingError extends Error {}

class VerificationInventoryUnavailableError extends Error {}

function isManualPaymentMethod(method: PaymentMethod) {
  return method === PaymentMethod.BKASH ||
    method === PaymentMethod.NAGAD ||
    method === PaymentMethod.ROCKET;
}

function isDuplicateTransactionError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    String(error.meta?.target).includes("paymentTransactionId");
}

export async function createManualBooking(input: ManualBookingInput): Promise<ActionResult> {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return { ok: false, error: "বুকিং জমা দিতে আগে লগইন করুন।" };
  }

  const rateLimit = await consumeRateLimit({
    scope: "manual-booking-create",
    key: session.id,
    limit: 6,
    windowSeconds: 10 * 60,
  });
  if (!rateLimit.allowed) {
    return { ok: false, error: "অনেকবার বুকিং জমা দেওয়া হয়েছে। একটু পরে আবার চেষ্টা করুন।" };
  }

  const parsed = manualBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "বুকিংয়ের তথ্য সঠিক নয়।" };
  }
  const data = parsed.data;
  const methodInfo = getPaymentMethodInfo(data.paymentMethod);
  if (!isManualMfsConfigured() || !methodInfo || !isPaymentMethodConfigured(data.paymentMethod)) {
    return { ok: false, error: "এই মোবাইল পেমেন্টের গ্রহণ নম্বর এখনো সঠিকভাবে সেট করা হয়নি। টাকা পাঠাবেন না।" };
  }

  try {
    const rates = await getExchangeRates();
    await ensureSeeded();

    const checkIn = new Date(`${data.checkIn}T00:00:00.000Z`);
    const checkOut = new Date(`${data.checkOut}T00:00:00.000Z`);
    const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
    if (nights < 1 || nights > 30 || checkIn < new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)) {
      return { ok: false, error: "চেক-ইন ও চেক-আউটের তারিখ যাচাই করুন (সর্বোচ্চ ৩০ রাত)।" };
    }

    const duplicate = await prisma.booking.findFirst({
      where: { transactionId: { equals: data.transactionId, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) {
      return { ok: false, error: "এই TrxID দিয়ে আগেই একটি বুকিং জমা হয়েছে।" };
    }

    const result = await withSerializableRetry(async (transaction) => {
      const room = await transaction.roomType.findUnique({
        where: { id: data.roomId },
        include: { hotel: true },
      });
      if (!room || room.hotelId !== data.hotelId || room.hotel.source === "demo") {
        throw new Error("ROOM_NOT_FOUND");
      }
      if (data.guests > room.maxGuests) throw new Error("GUEST_LIMIT");
      if (room.hotel.source === "custom") {
        await assertRoomAvailableForDates(
          transaction,
          room.id,
          room.totalRooms,
          checkIn,
          checkOut,
        );
      }

      const duplicateInTransaction = await transaction.booking.findFirst({
        where: { transactionId: { equals: data.transactionId, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicateInTransaction) throw new Error("DUPLICATE_TRANSACTION");

      const rules = await transaction.markupRule.findMany({ where: { isActive: true } });
      const rule = selectMarkupRule(rules, room.hotel);
      const pricePerNightINR = Number(room.basePriceINR.toString());
      const basePriceINR = pricePerNightINR * nights;
      const markupINR = calculateMarkupINR(pricePerNightINR, nights, rule);
      const finalPriceINR = Math.round((basePriceINR + markupINR) * 100) / 100;
      const displayPrice = Math.round(finalPriceINR * rates.BDT * 100) / 100;

      const booking = await transaction.booking.create({
        data: {
          bookingRef: `IHB-${randomBytes(4).toString("hex").toUpperCase()}`,
          userId: session.id,
          hotelId: room.hotelId,
          roomTypeId: room.id,
          checkIn,
          checkOut,
          guests: data.guests,
          nights,
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          guestEmail: data.guestEmail,
          paymentMethod: paymentMethodToPrisma[data.paymentMethod],
          transactionId: data.transactionId,
          senderNumber: data.senderNumber,
          paymentStatus: PaymentStatus.PENDING,
          bookingStatus: BookingStatus.PENDING,
          status: "pending_payment",
          basePriceINR,
          markupINR,
          finalPriceINR,
          displayPrice,
          displayCurrency: "BDT",
          exchangeRate: rates.BDT,
        },
        select: { id: true, bookingRef: true },
      });

      return booking;
    });

    return { ok: true, bookingId: result.id, bookingRef: result.bookingRef };
  } catch (error) {
    if (error instanceof ExchangeRateError) {
      return { ok: false, error: "বর্তমান BDT মুদ্রার বিনিময় হার পাওয়া যায়নি; পরে আবার চেষ্টা করুন।" };
    }
    if (error instanceof RoomUnavailableError) {
      return { ok: false, error: "এই তারিখে রুমটি আর খালি নেই।" };
    }
    if (error instanceof Error && error.message === "DUPLICATE_TRANSACTION") {
      return { ok: false, error: "এই TrxID দিয়ে আগেই একটি বুকিং জমা হয়েছে।" };
    }
    if (isDuplicateTransactionError(error)) {
      return { ok: false, error: "এই TrxID দিয়ে আগেই একটি বুকিং জমা হয়েছে।" };
    }
    if (error instanceof Error && error.message === "ROOM_NOT_FOUND") {
      return { ok: false, error: "নির্বাচিত হোটেল বা রুম পাওয়া যায়নি।" };
    }
    if (error instanceof Error && error.message === "GUEST_LIMIT") {
      return { ok: false, error: "এই রুমে অতিথির সংখ্যা সীমার বেশি।" };
    }
    throw error;
  }
}

const verifySchema = z.object({
  bookingId: z.string().trim().min(1),
  adminNote: z.string().trim().max(500).optional(),
});

export async function verifyBookingPayment(
  bookingId: string,
  adminNote?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return { ok: false, error: "শুধু অ্যাডমিন পেমেন্ট যাচাই করতে পারবেন।" };
  }
  const parsed = verifySchema.safeParse({ bookingId, adminNote });
  if (!parsed.success) return { ok: false, error: "বুকিং বা নোটের তথ্য সঠিক নয়।" };

  try {
    await withSerializableRetry(async (transaction) => {
      const current = await transaction.booking.findUnique({ where: { id: parsed.data.bookingId } });
      if (
        !current ||
        !isManualPaymentMethod(current.paymentMethod) ||
        current.paymentStatus !== PaymentStatus.PENDING ||
        current.bookingStatus !== BookingStatus.PENDING ||
        !current.transactionId ||
        !current.senderNumber
      ) {
        throw new BookingNotPendingError();
      }

      const room = await transaction.roomType.findUnique({
        where: { id: current.roomTypeId },
        select: { totalRooms: true, hotel: { select: { source: true } } },
      });
      if (!room) throw new BookingNotPendingError();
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
            throw new VerificationInventoryUnavailableError();
          }
          throw error;
        }
      }

      await transaction.booking.update({
        where: { id: current.id },
        data: {
          paymentStatus: PaymentStatus.VERIFIED,
          bookingStatus: room.hotel.source === "custom"
            ? BookingStatus.CONFIRMED
            : BookingStatus.PENDING,
          verifiedAt: new Date(),
          paymentVerifiedBy: session.id,
          status: room.hotel.source === "custom" ? "confirmed" : "provider_booking_pending",
          adminNote: parsed.data.adminNote || null,
        },
      });
    });
  } catch (error) {
    if (error instanceof BookingNotPendingError) {
      return { ok: false, error: "এই বুকিংটি পেমেন্ট যাচাইয়ের অপেক্ষায় নেই বা পাওয়া যায়নি।" };
    }
    if (error instanceof VerificationInventoryUnavailableError) {
      return { ok: false, error: "এই তারিখে রুমটি আর খালি নেই। পেমেন্টের সমাধান বা ফেরত নিজে থেকে করুন।" };
    }
    throw error;
  }

  revalidatePath("/admin/bookings");
  revalidatePath("/dashboard");
  return { ok: true };
}

const rejectSchema = z.object({
  bookingId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "বাতিল করার কারণ লিখুন।").max(500),
});

export async function rejectBookingPayment(
  bookingId: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return { ok: false, error: "শুধু অ্যাডমিন পেমেন্ট বাতিল করতে পারবেন।" };
  }
  const parsed = rejectSchema.safeParse({ bookingId, reason });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message || "বাতিলের কারণ সঠিক নয়।" };

  const updated = await prisma.booking.updateMany({
    where: {
      id: parsed.data.bookingId,
      paymentMethod: { in: [PaymentMethod.BKASH, PaymentMethod.NAGAD, PaymentMethod.ROCKET] },
      paymentStatus: PaymentStatus.PENDING,
      bookingStatus: BookingStatus.PENDING,
    },
    data: {
      paymentStatus: PaymentStatus.REJECTED,
      bookingStatus: BookingStatus.CANCELLED,
      status: "cancelled",
      adminNote: parsed.data.reason,
    },
  });
  if (updated.count !== 1) {
    return { ok: false, error: "এই বুকিংটি পেমেন্ট বাতিলের অপেক্ষায় নেই বা পাওয়া যায়নি।" };
  }

  revalidatePath("/admin/bookings");
  revalidatePath("/dashboard");
  return { ok: true };
}

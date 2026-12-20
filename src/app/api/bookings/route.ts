import { randomBytes } from "node:crypto";
import { BookingStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/security";
import { ensureSeeded } from "@/lib/hotels";
import { calculateMarkupINR, selectMarkupRule } from "@/lib/markup";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ExchangeRateError, getExchangeRates } from "@/lib/exchange-rates";
import { isManualMfsConfigured } from "@/lib/manual-mfs";
import {
  assertRoomAvailableForDates,
  RoomUnavailableError,
  withSerializableRetry,
} from "@/lib/room-inventory";
import {
  getSSLCommerzAppOrigin,
  initializeSSLCommerzSandboxPayment,
  isSSLCommerzSandboxConfigured,
  SSLCommerzError,
} from "@/lib/sslcommerz";

export const dynamic = "force-dynamic";

const schema = z.object({
  hotelId: z.string().min(1),
  roomId: z.string().min(1),
  checkIn: z.string().date(),
  checkOut: z.string().date(),
  guests: z.number().int().min(1).max(8),
  guestName: z.string().trim().min(2).max(80),
  contactPhone: z.string().trim().regex(/^\+?[0-9][0-9\s()-]{8,16}$/).optional(),
  guestEmail: z.string().trim().email().max(254).optional(),
  currency: z.enum(["BDT", "INR", "USD"]).default("BDT"),
  paymentMethod: z.enum(["bkash", "nagad", "rocket"]).optional(),
  transactionId: z.string().trim().min(6).max(64).transform((value) => value.toUpperCase()).optional(),
  payerPhone: z.string().trim().regex(/^01[3-9]\d{8}$/).optional(),
}).superRefine((input, context) => {
  if (
    Boolean(input.paymentMethod) !== Boolean(input.transactionId) ||
    Boolean(input.paymentMethod) !== Boolean(input.payerPhone)
  ) {
    context.addIssue({ code: "custom", message: "মোবাইল পেমেন্ট পদ্ধতি, TrxID ও প্রেরকের নম্বর একসঙ্গে দিতে হবে।" });
  }
  if (input.paymentMethod && !/^01[3-9]\d{8}$/.test(input.contactPhone || "")) {
    context.addIssue({ code: "custom", message: "ম্যানুয়াল পেমেন্টের জন্য অতিথির সঠিক বাংলাদেশি ফোন নম্বর দিন।" });
  }
});

class RoomNotFoundError extends Error {}
class GuestLimitError extends Error {}
class DemoHotelManualPaymentError extends Error {}
class DuplicateManualPaymentTransactionError extends Error {}

export async function POST(request: Request) {
  const isProduction = process.env.NODE_ENV === "production";
  const demoPaymentEnabled = !isProduction && process.env.DEMO_PAYMENT_ENABLED === "true";
  const manualMfsConfigured = isManualMfsConfigured();
  const sslCommerzSandboxAvailable = !isProduction && !demoPaymentEnabled && isSSLCommerzSandboxConfigured();
  if (
    (isProduction && !manualMfsConfigured) ||
    (!isProduction && !demoPaymentEnabled && !sslCommerzSandboxAvailable && !manualMfsConfigured)
  ) {
    return NextResponse.json(
      {
        error: isProduction
          ? "ম্যানুয়াল পেমেন্ট চালু করতে গ্রহণ নম্বর ও মুদ্রার বিনিময় হার সেট করতে হবে।"
          : "পেমেন্টের সেটআপ সম্পূর্ণ না হওয়া পর্যন্ত বুকিং বন্ধ আছে।",
      },
      { status: 503 },
    );
  }

  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "বুকিং করতে আগে লগইন করুন।" }, { status: 401 });
  }
  const paymentLimit = await consumeRateLimit({
    scope: "sandbox-payment-init",
    key: session.id,
    limit: 10,
    windowSeconds: 10 * 60,
  });
  if (!paymentLimit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার পরীক্ষামূলক পেমেন্ট শুরু হয়েছে। পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(paymentLimit.retryAfterSeconds) } },
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "বুকিংয়ের তথ্য সঠিক নয়।" }, { status: 400 });
  const input = parsed.data;
  const manualPaymentMethod = input.paymentMethod;
  const transactionId = input.transactionId;
  const payerPhone = input.payerPhone;
  if (manualPaymentMethod && !transactionId) {
    return NextResponse.json({ error: "ওয়ালেট লেনদেনের TrxID দিন।" }, { status: 400 });
  }
  if (manualPaymentMethod && !payerPhone) {
    return NextResponse.json({ error: "যে নম্বর থেকে টাকা পাঠিয়েছেন, সেটি দিন।" }, { status: 400 });
  }
  if (!manualPaymentMethod && transactionId) {
    return NextResponse.json({ error: "মোবাইল পেমেন্ট পদ্ধতি নির্বাচন করুন।" }, { status: 400 });
  }
  const isManualMfsPayment = manualPaymentMethod !== undefined;
  const demoPayment = demoPaymentEnabled && !isManualMfsPayment;
  if (isManualMfsPayment && !manualMfsConfigured) {
    return NextResponse.json(
      { error: "ম্যানুয়াল পেমেন্ট এখন প্রস্তুত নয়; গ্রহণ নম্বর ও মুদ্রার বিনিময় হার সেটিংস যাচাই করুন।" },
      { status: 503 },
    );
  }
  if (isProduction && !isManualMfsPayment) {
    return NextResponse.json({ error: "বাস্তব ব্যবহারে শুধু কনফিগার করা ম্যানুয়াল পেমেন্ট চালু আছে।" }, { status: 503 });
  }
  if (!demoPayment && !isManualMfsPayment && !sslCommerzSandboxAvailable) {
    return NextResponse.json({ error: "ম্যানুয়াল পেমেন্ট পদ্ধতি নির্বাচন করুন।" }, { status: 400 });
  }
  const sslCommerzSandbox =
    !demoPayment && !isManualMfsPayment && sslCommerzSandboxAvailable;
  const customer = sslCommerzSandbox
    ? await prisma.user.findUnique({
        where: { id: session.id },
        select: { email: true, phone: true, address: true },
      })
    : null;
  if (sslCommerzSandbox && (!customer || (!customer.phone && !input.contactPhone))) {
    return NextResponse.json(
      { error: "পরীক্ষামূলক পেমেন্টের জন্য যোগাযোগের ফোন নম্বর দিন।" },
      { status: 400 },
    );
  }
  let callbackOrigin: string | undefined;
  if (sslCommerzSandbox) {
    try {
      callbackOrigin = getSSLCommerzAppOrigin(request.url);
    } catch (error) {
      if (!(error instanceof SSLCommerzError)) throw error;
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
  }
  await ensureSeeded();

  const checkIn = new Date(`${input.checkIn}T00:00:00.000Z`);
  const checkOut = new Date(`${input.checkOut}T00:00:00.000Z`);
  const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / 86400000);
  if (nights < 1 || nights > 30 || checkIn < new Date(new Date().toISOString().slice(0, 10))) {
    return NextResponse.json({ error: "চেক-ইন ও চেক-আউটের তারিখ যাচাই করুন (সর্বোচ্চ ৩০ রাত)।" }, { status: 400 });
  }

  let exchangeRate = 1;
  if (!demoPayment) {
    try {
      const exchangeRates = await getExchangeRates();
      exchangeRate = sslCommerzSandbox || isManualMfsPayment
        ? exchangeRates.BDT
        : exchangeRates[input.currency];
    } catch (error) {
      if (!(error instanceof ExchangeRateError)) throw error;
      console.error("Exchange rate lookup failed:", error.status);
      return NextResponse.json(
        { error: "বর্তমান মুদ্রার হার পাওয়া যায়নি; পরে আবার চেষ্টা করুন।" },
        { status: error.status },
      );
    }
  }

  let booking: Awaited<ReturnType<typeof prisma.booking.create>>;
  let basePriceINR: number;
  let markupINR: number;
  let finalPriceINR: number;
  let displayPrice: number;
  let hotelName: string;
  let roomName: string;
  let providerSnapshotBooking: boolean;
  try {
    const result = await withSerializableRetry(async (transaction) => {
      const room = await transaction.roomType.findUnique({
        where: { id: input.roomId },
        include: { hotel: true },
      });
      if (!room || room.hotelId !== input.hotelId) throw new RoomNotFoundError();
      if (input.guests > room.maxGuests) throw new GuestLimitError();
      if (isManualMfsPayment && room.hotel.source === "demo") {
        throw new DemoHotelManualPaymentError();
      }
      if (manualPaymentMethod && transactionId) {
        const duplicateTransaction = await transaction.booking.findFirst({
          where: { transactionId: { equals: transactionId, mode: "insensitive" } },
          select: { id: true },
        });
        if (duplicateTransaction) throw new DuplicateManualPaymentTransactionError();
      }
      const snapshotDemoTest = demoPayment && room.hotel.source !== "custom";

      if (room.hotel.source === "custom") {
        await assertRoomAvailableForDates(
          transaction,
          room.id,
          room.totalRooms,
          checkIn,
          checkOut,
        );
      }
      const rules = await transaction.markupRule.findMany({ where: { isActive: true } });
      const rule = selectMarkupRule(rules, room.hotel);
      const pricePerNightINR = Number(room.basePriceINR.toString());
      const base = pricePerNightINR * nights;
      const markup = calculateMarkupINR(pricePerNightINR, nights, rule);
      const final = Math.round((base + markup) * 100) / 100;
      const rate = exchangeRate;
      const display = Math.round(final * rate * 100) / 100;
      const createdBooking = await transaction.booking.create({
        data: {
          bookingRef: `IHB-${randomBytes(4).toString("hex").toUpperCase()}`,
          userId: session.id,
          hotelId: room.hotelId,
          roomTypeId: room.id,
          checkIn,
          checkOut,
          guests: input.guests,
          nights,
          guestName: input.guestName,
          guestPhone: manualPaymentMethod ? input.contactPhone : undefined,
          guestEmail: input.guestEmail,
          paymentMethod: sslCommerzSandbox
            ? PaymentMethod.SSLCOMMERZ_SANDBOX
            : manualPaymentMethod
              ? {
                  bkash: PaymentMethod.BKASH,
                  nagad: PaymentMethod.NAGAD,
                  rocket: PaymentMethod.ROCKET,
                }[manualPaymentMethod]
              : PaymentMethod.DEMO,
          paymentStatus: sslCommerzSandbox || isManualMfsPayment
            ? PaymentStatus.PENDING
            : PaymentStatus.DEMO,
          bookingStatus: sslCommerzSandbox || isManualMfsPayment || snapshotDemoTest
            ? BookingStatus.PENDING
            : BookingStatus.CONFIRMED,
          status: sslCommerzSandbox
            ? "pending_payment"
            : isManualMfsPayment
              ? "pending_payment"
            : snapshotDemoTest
              ? "sandbox_complete"
              : "confirmed",
          basePriceINR: base,
          markupINR: markup,
          finalPriceINR: final,
          displayPrice: display,
          displayCurrency: demoPayment ? "INR" : sslCommerzSandbox || isManualMfsPayment ? "BDT" : input.currency,
          exchangeRate: rate,
          transactionId: transactionId ?? null,
          senderNumber: payerPhone ?? null,
        },
        include: { hotel: { select: { name: true } }, room: { select: { name: true } } },
      });
      return {
        booking: createdBooking,
        basePriceINR: base,
        markupINR: markup,
        finalPriceINR: final,
        displayPrice: display,
        exchangeRate: rate,
        hotelName: room.hotel.name,
        roomName: room.name,
        providerSnapshotBooking: room.hotel.source !== "custom",
      };
    });
    ({
      booking,
      basePriceINR,
      markupINR,
      finalPriceINR,
      displayPrice,
      exchangeRate,
      hotelName,
      roomName,
      providerSnapshotBooking,
    } = result);
  } catch (error) {
    if (error instanceof RoomUnavailableError) {
      return NextResponse.json({ error: "এই তারিখে রুমটি আর খালি নেই।" }, { status: 409 });
    }
    if (error instanceof DemoHotelManualPaymentError) {
      return NextResponse.json(
        { error: "এই পরীক্ষামূলক হোটেল তালিকায় ম্যানুয়াল পেমেন্ট গ্রহণ করা হয় না।" },
        { status: 400 },
      );
    }
    if (
      error instanceof DuplicateManualPaymentTransactionError ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        String(error.meta?.target).includes("paymentTransactionId"))
    ) {
      return NextResponse.json(
        { error: "এই লেনদেন নম্বর দিয়ে ইতিমধ্যে একটি বুকিং জমা হয়েছে।" },
        { status: 409 },
      );
    }
    if (error instanceof RoomNotFoundError) {
      return NextResponse.json({ error: "নির্বাচিত রুমটি পাওয়া যায়নি।" }, { status: 404 });
    }
    if (error instanceof GuestLimitError) {
      return NextResponse.json({ error: "এই রুমে অতিথির সংখ্যা সীমার বেশি।" }, { status: 400 });
    }
    throw error;
  }

  if (isManualMfsPayment) {
    return NextResponse.json({
      manualPaymentPending: true,
      providerManualBookingRequest: providerSnapshotBooking,
      booking: { id: booking.id, bookingRef: booking.bookingRef },
    }, { status: 201 });
  }

  if (sslCommerzSandbox) {
    if (!customer || !callbackOrigin) {
      await prisma.booking.updateMany({
        where: { id: booking.id, status: "pending_payment" },
        data: {
          status: "payment_failed",
          bookingStatus: BookingStatus.CANCELLED,
          paymentStatus: PaymentStatus.FAILED,
        },
      });
      return NextResponse.json(
        { error: "পরীক্ষামূলক পেমেন্টের জন্য গ্রাহকের তথ্য পাওয়া যায়নি।" },
        { status: 503 },
      );
    }

    const callback = `${callbackOrigin}/api/payments/sslcommerz`;
    try {
      const paymentUrl = await initializeSSLCommerzSandboxPayment({
        tran_id: booking.bookingRef,
        total_amount: displayPrice.toFixed(2),
        currency: "BDT",
        success_url: `${callback}/success`,
        fail_url: `${callback}/fail`,
        cancel_url: `${callback}/cancel`,
        ipn_url: `${callback}/ipn`,
        productcategory: "Travel",
        product_name: `${hotelName} - ${roomName}`.slice(0, 250),
        product_category: "Hotel",
        product_profile: "non-physical-goods",
        shipping_method: "NO",
        num_of_item: "1",
        cus_name: input.guestName,
        cus_email: customer.email || "sandbox@example.com",
        cus_add1: customer.address || "Dhaka",
        cus_add2: "Bangladesh",
        cus_city: "Dhaka",
        cus_state: "Dhaka",
        cus_postcode: "1200",
        cus_country: "Bangladesh",
        cus_phone: customer.phone ?? input.contactPhone ?? "",
        value_a: booking.bookingRef,
      });
      return NextResponse.json({
        booking: {
          ...booking,
          basePriceINR,
          markupINR,
          finalPriceINR,
          displayPrice,
          exchangeRate,
        },
        paymentUrl,
        sandboxPayment: true,
      }, { status: 201 });
    } catch (error) {
      await prisma.booking.updateMany({
        where: {
          id: booking.id,
          status: "pending_payment",
          paymentStatus: PaymentStatus.PENDING,
        },
        data: {
          status: "payment_failed",
          bookingStatus: BookingStatus.CANCELLED,
          paymentStatus: PaymentStatus.FAILED,
        },
      });
      if (error instanceof SSLCommerzError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
  }

  return NextResponse.json({
    booking: {
      ...booking,
      basePriceINR,
      markupINR,
      finalPriceINR,
      displayPrice,
      exchangeRate,
    },
    demoPayment,
    sandboxSnapshotTest: demoPayment && booking.status === "sandbox_complete",
  }, { status: 201 });
}

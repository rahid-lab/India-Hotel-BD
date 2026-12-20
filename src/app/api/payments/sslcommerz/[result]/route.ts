import { NextResponse } from "next/server";
import { BookingStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";
import {
  getSSLCommerzAppOrigin,
  SSLCommerzError,
  validateSSLCommerzSandboxPayment,
} from "@/lib/sslcommerz";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ result: string }>;
};

function formString(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function dashboardRedirect(requestUrl: string, result: string, bookingRef?: string) {
  const origin = getSSLCommerzAppOrigin(requestUrl);
  const query = new URLSearchParams({ payment: `sslcommerz_${result}` });
  if (bookingRef) query.set("booking", bookingRef);
  return NextResponse.redirect(new URL(`/dashboard?${query}`, origin), 303);
}

async function validateAndRecordSandboxPayment(form: FormData) {
  const bookingRef = formString(form, "tran_id");
  const validationId = formString(form, "val_id");
  if (!bookingRef || !validationId) {
    throw new SSLCommerzError("SSLCommerz callback did not include required fields.", 400);
  }

  const validation = await validateSSLCommerzSandboxPayment(validationId);
  if (validation.transactionId !== bookingRef || validation.currency !== "BDT") {
    throw new SSLCommerzError("SSLCommerz transaction details did not match the booking.", 409);
  }
  const expectedStoreId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  if (validation.storeId && validation.storeId !== expectedStoreId) {
    throw new SSLCommerzError("SSLCommerz transaction store did not match.", 409);
  }

  const booking = await prisma.booking.findUnique({
    where: { bookingRef },
    select: {
      id: true,
      status: true,
      paymentStatus: true,
      displayPrice: true,
      displayCurrency: true,
      createdAt: true,
    },
  });
  if (!booking) throw new SSLCommerzError("Booking reference was not found.", 404);
  if (
    booking.displayCurrency !== "BDT" ||
    Math.round(validation.amount * 100) !==
      Math.round(Number(booking.displayPrice.toString()) * 100)
  ) {
    throw new SSLCommerzError("SSLCommerz payment amount did not match the booking.", 409);
  }
  if (booking.status === "sandbox_complete" && booking.paymentStatus === PaymentStatus.SANDBOX_PAID) {
    return bookingRef;
  }
  if (
    booking.status !== "pending_payment" ||
    booking.paymentStatus !== PaymentStatus.PENDING ||
    Date.now() - booking.createdAt.getTime() > 15 * 60 * 1000
  ) {
    throw new SSLCommerzError("This sandbox payment session is no longer active.", 409);
  }

  const updated = await prisma.booking.updateMany({
    where: {
      id: booking.id,
      status: "pending_payment",
      paymentStatus: PaymentStatus.PENDING,
    },
    data: {
      status: "sandbox_complete",
      bookingStatus: BookingStatus.PENDING,
      paymentStatus: PaymentStatus.SANDBOX_PAID,
    },
  });
  if (updated.count === 0) {
    const current = await prisma.booking.findUnique({
      where: { id: booking.id },
      select: { status: true, paymentStatus: true },
    });
    if (current?.status !== "sandbox_complete" || current.paymentStatus !== PaymentStatus.SANDBOX_PAID) {
      throw new SSLCommerzError("Sandbox payment could not be recorded.", 409);
    }
  }
  return bookingRef;
}

export async function POST(request: Request, context: RouteContext) {
  const { result } = await context.params;
  if (!["success", "fail", "cancel", "ipn"].includes(result)) {
    return NextResponse.json({ error: "Unknown payment callback." }, { status: 404 });
  }
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "SSLCommerz sandbox is disabled in production." }, { status: 503 });
  }
  const limit = await consumeRateLimit({
    scope: "sslcommerz-sandbox-callback",
    key: clientAddress(request),
    limit: 30,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার payment callback এসেছে।" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid SSLCommerz callback." }, { status: 400 });
  }

  if (result === "fail" || result === "cancel") {
    return dashboardRedirect(
      request.url,
      result,
      formString(form, "tran_id") || undefined,
    );
  }

  try {
    const bookingRef = await validateAndRecordSandboxPayment(form);
    if (result === "ipn") {
      return new NextResponse("OK", { headers: { "Cache-Control": "no-store" } });
    }
    return dashboardRedirect(request.url, "sandbox_success", bookingRef);
  } catch (error) {
    if (result === "ipn") {
      const status = error instanceof SSLCommerzError ? error.status : 500;
      return NextResponse.json({ error: "Sandbox payment validation failed." }, { status });
    }
    console.error(
      "SSLCommerz sandbox callback validation failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return dashboardRedirect(
      request.url,
      "sandbox_failed",
      formString(form, "tran_id") || undefined,
    );
  }
}

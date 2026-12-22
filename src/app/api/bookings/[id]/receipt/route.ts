import { NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { renderToBuffer } from "@react-pdf/renderer";
import bwipjs from "bwip-js/node";
import QRCode from "qrcode";
import { createBookingReceiptDocument } from "@/components/pdf/BookingReceipt";
import { getSession } from "@/lib/security";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, { params }: RouteContext) {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: {
      hotel: true,
      room: true,
      user: {
        select: {
          phone: true,
          email: true,
        },
      },
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (booking.userId !== session.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const isPaidBooking =
    (booking.status === "confirmed" || booking.status === "completed") &&
    booking.paymentStatus === PaymentStatus.VERIFIED;
  const isExplicitLocalDemo =
    process.env.NODE_ENV !== "production" &&
    process.env.DEMO_PAYMENT_ENABLED === "true" &&
    booking.status === "confirmed" &&
    booking.paymentStatus === PaymentStatus.DEMO;
  if (!isPaidBooking && !isExplicitLocalDemo) {
    return NextResponse.json(
      { error: "পেমেন্ট এবং hotel reservation নিশ্চিত না হওয়া পর্যন্ত official receipt তৈরি করা যাবে না।" },
      { status: 409 },
    );
  }

  const filenameRef = booking.bookingRef.replace(/[^A-Z0-9_-]/gi, "_");
  const configuredBaseUrl = process.env.APP_BASE_URL;
  if (process.env.NODE_ENV === "production" && !configuredBaseUrl) {
    return NextResponse.json(
      { error: "রিসিট যাচাইয়ের public app URL সেটআপ করা নেই।" },
      { status: 503 },
    );
  }
  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredBaseUrl || request.url);
  } catch {
    return NextResponse.json({ error: "Public app URL সঠিক নয়।" }, { status: 503 });
  }
  if (
    process.env.NODE_ENV === "production" &&
    (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password)
  ) {
    return NextResponse.json({ error: "Production APP_BASE_URL অবশ্যই নিরাপদ HTTPS URL হতে হবে।" }, { status: 503 });
  }
  const verificationUrl = new URL(
    `/api/bookings/${encodeURIComponent(id)}/verify`,
    baseUrl.origin,
  ).toString();
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
    color: {
      dark: "#1e40af",
      light: "#ffffff",
    },
  });
  const barcodeBuffer = await bwipjs.toBuffer({
    bcid: "code128",
    text: booking.bookingRef,
    scale: 2,
    height: 12,
    includetext: false,
    padding: 8,
    backgroundcolor: "FFFFFF",
    barcolor: "173D2B",
  });
  const barcodeDataUrl = `data:image/png;base64,${barcodeBuffer.toString("base64")}`;
  const document = createBookingReceiptDocument(booking, qrDataUrl, barcodeDataUrl);
  const pdfBuffer = await renderToBuffer(document);
  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt-${filenameRef}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}

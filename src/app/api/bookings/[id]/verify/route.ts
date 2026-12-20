import { NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const limit = await consumeRateLimit({
    scope: "booking-public-verification",
    key: clientAddress(_request),
    limit: 30,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { verified: false, error: "অনেকবার যাচাই করা হয়েছে। পরে আবার চেষ্টা করুন।" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  const { id } = await params;
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { status: true, paymentStatus: true },
  });

  if (!booking) {
    return NextResponse.json(
      { verified: false, error: "বুকিংটি পাওয়া যায়নি।" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      verified:
        booking.paymentStatus === PaymentStatus.VERIFIED &&
        (booking.status === "confirmed" || booking.status === "completed"),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

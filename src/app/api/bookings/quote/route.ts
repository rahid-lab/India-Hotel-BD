import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/security";
import { ensureSeeded } from "@/lib/hotels";
import { calculateMarkupINR, selectMarkupRule } from "@/lib/markup";
import { getExchangeRates, ExchangeRateError } from "@/lib/exchange-rates";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  assertRoomAvailableForDates,
  RoomUnavailableError,
  withSerializableRetry,
} from "@/lib/room-inventory";

export const dynamic = "force-dynamic";

const schema = z.object({
  hotelId: z.string().min(1),
  roomId: z.string().min(1),
  checkIn: z.string().date(),
  checkOut: z.string().date(),
});

class RoomNotFoundError extends Error {}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "লগইন করুন।" }, { status: 401 });
  }
  const limit = await consumeRateLimit({
    scope: "manual-payment-quote",
    key: session.id,
    limit: 20,
    windowSeconds: 10 * 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার মূল্যের হিসাব চাওয়া হয়েছে। পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "বুকিংয়ের তথ্য সঠিক নয়।" }, { status: 400 });
  await ensureSeeded();

  const checkIn = new Date(`${parsed.data.checkIn}T00:00:00.000Z`);
  const checkOut = new Date(`${parsed.data.checkOut}T00:00:00.000Z`);
  const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / 86400000);
  if (nights < 1 || nights > 30 || checkIn < new Date(new Date().toISOString().slice(0, 10))) {
    return NextResponse.json({ error: "চেক-ইন ও চেক-আউটের তারিখ যাচাই করুন (সর্বোচ্চ ৩০ রাত)।" }, { status: 400 });
  }

  let exchangeRates;
  try {
    exchangeRates = await getExchangeRates();
  } catch (error) {
    if (!(error instanceof ExchangeRateError)) throw error;
    console.error("Exchange rate lookup failed:", error.status);
    return NextResponse.json(
      { error: "বর্তমান BDT মুদ্রার হার পাওয়া যায়নি; পরে আবার চেষ্টা করুন।" },
      { status: error.status },
    );
  }

  try {
    const quote = await withSerializableRetry(async (transaction) => {
      const room = await transaction.roomType.findUnique({
        where: { id: parsed.data.roomId },
        include: { hotel: true },
      });
      if (!room || room.hotelId !== parsed.data.hotelId || room.hotel.source === "demo") {
        throw new RoomNotFoundError();
      }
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
      const basePriceINR = pricePerNightINR * nights;
      const markupINR = calculateMarkupINR(pricePerNightINR, nights, rule);
      const finalPriceINR = Math.round((basePriceINR + markupINR) * 100) / 100;
      return {
        nights,
        finalPriceINR,
        displayPrice: Math.round(finalPriceINR * exchangeRates.BDT * 100) / 100,
      };
    });
    return NextResponse.json(quote, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof RoomUnavailableError) {
      return NextResponse.json({ error: "এই তারিখে রুমটি আর খালি নেই।" }, { status: 409 });
    }
    if (error instanceof RoomNotFoundError) {
      return NextResponse.json({ error: "এই রুমের জন্য ম্যানুয়াল পেমেন্টের মূল্য পাওয়া যায়নি।" }, { status: 404 });
    }
    throw error;
  }
}

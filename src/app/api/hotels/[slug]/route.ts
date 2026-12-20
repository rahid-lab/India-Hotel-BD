import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { applyMarkupToHotel } from "@/lib/markup";
import { ensureSeeded, serializeHotel } from "@/lib/hotels";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  await ensureSeeded();
  const { slug } = await context.params;
  const hotel = await prisma.hotel.findFirst({
    where: {
      OR: [{ slug }, { id: slug }],
      ...(process.env.NODE_ENV === "production" || process.env.DEMO_HOTELS_ENABLED !== "true"
        ? { source: { not: "demo" } }
        : {}),
    },
    include: { rooms: true },
  });
  if (!hotel) return NextResponse.json({ error: "হোটেলটি পাওয়া যায়নি।" }, { status: 404 });
  const serializedHotel = serializeHotel(hotel);
  if (hotel.source === "api") {
    const rules = await prisma.markupRule.findMany({ where: { isActive: true } });
    return NextResponse.json({ hotel: applyMarkupToHotel(serializedHotel, rules) });
  }
  return NextResponse.json({ hotel: serializedHotel });
}

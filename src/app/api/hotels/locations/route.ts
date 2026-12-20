import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/hotels";
import type { HotelLocation } from "@/lib/hotel-locations";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [states, hotels] = await Promise.all([
    prisma.state.findMany({
      select: {
        name: true,
        districts: { select: { name: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.hotel.findMany({
      ...(process.env.NODE_ENV === "production" || process.env.DEMO_HOTELS_ENABLED !== "true"
        ? { where: { source: { not: "demo" } } }
        : {}),
      select: { state: true, district: true, city: true },
    }),
  ]);
  const locations = new Map<string, HotelLocation>();

  for (const state of states) {
    const stateLocation = { state: state.name, district: "", city: "" };
    locations.set(`${state.name}\u0000\u0000`, stateLocation);

    for (const district of state.districts) {
      const location = { state: state.name, district: district.name, city: "" };
      locations.set(`${state.name}\u0000${district.name}\u0000`, location);
    }
  }

  for (const hotel of hotels) {
    const location = {
      state: hotel.state.trim(),
      district: hotel.district.trim(),
      city: hotel.city.trim(),
    };
    if (!location.state && !location.district && !location.city) continue;
    const key = `${location.state}\u0000${location.district}\u0000${location.city}`;
    locations.set(key, location);
  }

  return NextResponse.json({
    locations: [...locations.values()].sort(
      (a, b) =>
        a.state.localeCompare(b.state) ||
        a.district.localeCompare(b.district) ||
        a.city.localeCompare(b.city),
    ),
  }, {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

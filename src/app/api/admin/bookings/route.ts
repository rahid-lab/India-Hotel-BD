import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { withPerformanceTiming } from "@/lib/performance";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
  includeStats: z.enum(["true", "false"]).default("false"),
});

export async function GET(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { error: "অনুমতি নেই।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "বুকিং তালিকার অনুরোধ সঠিক নয়।" }, { status: 400 });
  }
  const { limit, offset, includeStats } = parsed.data;
  const today = new Date();
  const todayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  const bookingsPromise = withPerformanceTiming("db.admin-bookings.page", () =>
    prisma.booking.findMany({
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        hotel: { select: { name: true, city: true, source: true } },
        room: { select: { name: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: offset,
    }),
  );
  const totalPromise = withPerformanceTiming(
    "db.admin-bookings.count",
    () => prisma.booking.count(),
  );
  const statsPromise = includeStats === "true"
    ? Promise.all([
        withPerformanceTiming(
          "db.admin-bookings.today-count",
          () => prisma.booking.count({
            where: { createdAt: { gte: todayStart, lt: tomorrowStart } },
          }),
        ),
        withPerformanceTiming(
          "db.admin-bookings.active-revenue",
          () => prisma.booking.aggregate({
            where: { status: { not: "cancelled" } },
            _sum: { displayPrice: true },
          }),
        ),
      ])
    : Promise.resolve(null);
  const [bookings, total, stats] = await Promise.all([
    bookingsPromise,
    totalPromise,
    statsPromise,
  ]);
  const nextOffset = offset + bookings.length < total ? offset + bookings.length : null;
  return NextResponse.json(
    {
      bookings: bookings.map((booking) => ({
        ...booking,
        basePriceINR: Number(booking.basePriceINR.toString()),
        markupINR: Number(booking.markupINR.toString()),
        finalPriceINR: Number(booking.finalPriceINR.toString()),
        displayPrice: Number(booking.displayPrice.toString()),
        exchangeRate: Number(booking.exchangeRate.toString()),
      })),
      total,
      nextOffset,
      ...(stats
        ? {
            stats: {
              bookingCount: stats[0],
              totalBookings: total,
              revenue: Number(stats[1]._sum.displayPrice?.toString() ?? 0),
            },
          }
        : {}),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

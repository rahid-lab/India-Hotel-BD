import { NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { summarizeHotelMarkup } from "@/lib/admin-financials";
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
  const profitPromise = includeStats === "true"
    ? (async () => {
        const verifiedBookingWhere = {
          status: { in: ["confirmed", "completed"] },
          paymentStatus: PaymentStatus.VERIFIED,
        };
        const [verifiedTotals, markupGroups] = await Promise.all([
          prisma.booking.aggregate({
            where: verifiedBookingWhere,
            _sum: { markupINR: true, operatingCostINR: true },
            _count: { _all: true },
          }),
          prisma.booking.groupBy({
            by: ["hotelId", "exchangeRate", "displayCurrency"],
            where: verifiedBookingWhere,
            _sum: { markupINR: true, operatingCostINR: true },
            _count: { _all: true },
          }),
        ]);
        const hotels = markupGroups.length
          ? await prisma.hotel.findMany({
              where: { id: { in: [...new Set(markupGroups.map((group) => group.hotelId))] } },
              select: { id: true, name: true },
            })
          : [];
        const hotelMarkup = summarizeHotelMarkup(
          markupGroups.map((group) => ({
            hotelId: group.hotelId,
            displayCurrency: group.displayCurrency,
            exchangeRate: Number(group.exchangeRate.toString()),
            markupINR: Number(group._sum.markupINR?.toString() ?? 0),
            operatingCostINR: Number(group._sum.operatingCostINR?.toString() ?? 0),
            bookingCount: group._count._all,
          })),
          hotels,
        );
        return {
          verifiedBookingCount: verifiedTotals._count._all,
          grossMarkupINR: Number(verifiedTotals._sum.markupINR?.toString() ?? 0),
          grossMarkupBDT: hotelMarkup.reduce((totalMarkup, hotel) => totalMarkup + hotel.markupBDT, 0),
          operatingCostINR: Number(verifiedTotals._sum.operatingCostINR?.toString() ?? 0),
          netProfitINR:
            Number(verifiedTotals._sum.markupINR?.toString() ?? 0) -
            Number(verifiedTotals._sum.operatingCostINR?.toString() ?? 0),
          netProfitBDT: hotelMarkup.reduce((totalProfit, hotel) => totalProfit + hotel.netProfitBDT, 0),
          bdtMarkupBookingCount: markupGroups
            .filter((group) => group.displayCurrency === "BDT")
            .reduce((count, group) => count + group._count._all, 0),
          hotelMarkup,
        };
      })()
    : Promise.resolve(null);
  const [bookings, total, stats, profit] = await Promise.all([
    bookingsPromise,
    totalPromise,
    statsPromise,
    profitPromise,
  ]);
  const nextOffset = offset + bookings.length < total ? offset + bookings.length : null;
  return NextResponse.json(
    {
      bookings: bookings.map((booking) => ({
        ...booking,
        basePriceINR: Number(booking.basePriceINR.toString()),
        markupINR: Number(booking.markupINR.toString()),
        operatingCostINR: Number(booking.operatingCostINR.toString()),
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
              verifiedBookingCount: profit?.verifiedBookingCount ?? 0,
              grossMarkupINR: profit?.grossMarkupINR ?? 0,
              grossMarkupBDT: profit?.grossMarkupBDT ?? 0,
              operatingCostINR: profit?.operatingCostINR ?? 0,
              netProfitINR: profit?.netProfitINR ?? 0,
              netProfitBDT: profit?.netProfitBDT ?? 0,
              bdtMarkupBookingCount: profit?.bdtMarkupBookingCount ?? 0,
              hotelMarkup: profit?.hotelMarkup ?? [],
            },
          }
        : {}),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

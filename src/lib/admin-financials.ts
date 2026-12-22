export type HotelMarkupGroup = {
  hotelId: string;
  displayCurrency: string;
  exchangeRate: number;
  markupINR: number;
  operatingCostINR?: number;
  bookingCount: number;
};

export type HotelMarkupSummary = {
  hotelId: string;
  hotelName: string;
  bookingCount: number;
  bdtBookingCount: number;
  markupINR: number;
  markupBDT: number;
  operatingCostINR: number;
  netProfitINR: number;
  netProfitBDT: number;
};

export function summarizeHotelMarkup(
  groups: readonly HotelMarkupGroup[],
  hotels: readonly { id: string; name: string }[],
): HotelMarkupSummary[] {
  const hotelNames = new Map(hotels.map((hotel) => [hotel.id, hotel.name]));
  const summaries = new Map<string, HotelMarkupSummary>();

  for (const group of groups) {
    const current = summaries.get(group.hotelId) ?? {
      hotelId: group.hotelId,
      hotelName: hotelNames.get(group.hotelId) ?? "অজানা হোটেল",
      bookingCount: 0,
      bdtBookingCount: 0,
      markupINR: 0,
      markupBDT: 0,
      operatingCostINR: 0,
      netProfitINR: 0,
      netProfitBDT: 0,
    };
    const operatingCostINR = group.operatingCostINR ?? 0;
    current.bookingCount += group.bookingCount;
    current.markupINR += group.markupINR;
    current.operatingCostINR += operatingCostINR;
    current.netProfitINR += group.markupINR - operatingCostINR;
    if (group.displayCurrency === "BDT") {
      current.bdtBookingCount += group.bookingCount;
      current.markupBDT += markupInDisplayCurrency(group.markupINR, group.exchangeRate);
      current.netProfitBDT += markupInDisplayCurrency(
        group.markupINR - operatingCostINR,
        group.exchangeRate,
      );
    }
    summaries.set(group.hotelId, current);
  }

  return [...summaries.values()].sort(
    (left, right) => right.markupBDT - left.markupBDT,
  );
}

export function markupInDisplayCurrency(markupINR: number, exchangeRate: number) {
  return markupINR * exchangeRate;
}

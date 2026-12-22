import type { Hotel } from "@/components/hotel-card";

type MarkupValue = number | { toString(): string };

export const DEFAULT_MARKUP_PERCENT = 10;

export type PricingMarkupRule = {
  applyTo: string;
  targetId: string | null;
  markupType: string;
  value: MarkupValue;
};

function numericValue(value: MarkupValue) {
  return Number(typeof value === "number" ? value : value.toString());
}

export function selectMarkupRule(
  rules: readonly PricingMarkupRule[],
  hotel: Pick<Hotel, "id" | "district" | "source">,
) {
  return (
    rules.find((rule) =>
      rule.applyTo === "hotel" &&
      rule.targetId === hotel.id,
    ) ||
    rules.find((rule) =>
      rule.applyTo === "district" &&
      rule.targetId?.toLowerCase() === hotel.district.toLowerCase(),
    ) ||
    rules.find((rule) => rule.applyTo === "source" && rule.targetId === hotel.source) ||
    rules.find((rule) => rule.applyTo === "all") || {
      applyTo: "all",
      targetId: null,
      markupType: "percentage",
      value: DEFAULT_MARKUP_PERCENT,
    }
  );
}

export function calculateMarkupINR(
  basePriceINR: number,
  nights: number,
  rule?: PricingMarkupRule,
) {
  if (!rule) return 0;
  const value = numericValue(rule.value);
  return rule.markupType === "percentage"
    ? basePriceINR * nights * (value / 100)
    : value * nights;
}

export function applyMarkupToHotel<T extends Hotel>(
  hotel: T,
  rules: readonly PricingMarkupRule[],
): T {
  const rule = selectMarkupRule(rules, hotel);
  if (!rule) return hotel;
  return {
    ...hotel,
    rooms: hotel.rooms.map((room) => ({
      ...room,
      basePriceINR: Math.round(
        (room.basePriceINR + calculateMarkupINR(room.basePriceINR, 1, rule)) * 100,
      ) / 100,
    })),
  };
}

"use client";

import CountUp from "react-countup";
import { useCallback } from "react";

type CountUpStatProps = {
  end: number;
  suffix: string;
  decimals?: number;
  duration?: number;
};

const bengaliDigits = "০১২৩৪৫৬৭৮৯";

function toBengaliDigits(value: string) {
  return value.replace(/\d/g, (digit) => bengaliDigits[Number(digit)]);
}

export default function CountUpStat({
  end,
  suffix,
  decimals = 0,
  duration = 2,
}: CountUpStatProps) {
  const formatCount = useCallback(
    (value: number) => `${toBengaliDigits(value.toFixed(decimals))}${suffix}`,
    [decimals, suffix],
  );

  return (
    <span className="inline-flex rounded-lg px-2 py-1 shadow-inner-glow">
      <CountUp
        end={end}
        suffix={suffix}
        decimals={decimals}
        duration={duration}
        enableScrollSpy
        scrollSpyOnce
        formattingFn={formatCount}
      />
    </span>
  );
}

"use client";

import { Suspense } from "react";
import { HotelResults } from "@/components/hotel-results";
import HotelsLoadingState from "@/components/hotels-loading-state";

export default function HotelsPage() {
  return (
    <Suspense fallback={<HotelsLoadingState />}>
      <HotelResults />
    </Suspense>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HotelCard, HotelCardData } from "@/components/hotel-card";

export function FeaturedHotels() {
  const [hotels, setHotels] = useState<HotelCardData[]>([]);
  useEffect(() => {
    fetch("/api/hotels?sort=newest&limit=3")
      .then(async (response) => {
        if (!response.ok) throw new Error("হোটেল লোড করা যায়নি।");
        return response.json();
      })
      .then((data: { hotels: HotelCardData[] }) => setHotels(data.hotels))
      .catch(() => setHotels([]));
  }, []);

  return (
    <>
      <div className="section-heading" data-reveal>
        <div>
          <span className="kicker">নতুন যোগ হওয়া হোটেল</span>
          <h2>আপনার পরের ভ্রমণ এখানেই</h2>
        </div>
        <Link className="btn btn-ghost" href="/hotels">সব হোটেল দেখুন <ArrowRight size={15} /></Link>
      </div>
      {hotels.length ? (
        <div className="hotel-list">{hotels.map((hotel) => <HotelCard key={hotel.id} hotel={hotel} />)}</div>
      ) : (
        <div className="feature-grid">{[1, 2, 3].map((item) => <div className="skeleton" key={item} />)}</div>
      )}
    </>
  );
}

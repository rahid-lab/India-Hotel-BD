"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/components/currency-provider";
import { Hotel } from "@/components/hotel-card";

function day(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function HotelBookingPanel({ hotel }: { hotel: Hotel }) {
  const router = useRouter();
  const { formatPrice, formatInrPrice, rateStatus } = useCurrency();
  const [roomId, setRoomId] = useState(hotel.rooms[0]?.id || "");
  const [checkIn, setCheckIn] = useState(day(14));
  const [checkOut, setCheckOut] = useState(day(17));
  const [guests, setGuests] = useState(2);
  const room = hotel.rooms.find((item) => item.id === roomId);
  const nights = Math.max(1, Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000));
  const displayPrice = (amount: number) => rateStatus === "ready"
    ? formatPrice(amount)
    : formatInrPrice(amount);

  function continueToCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({
      hotel: hotel.slug,
      room: roomId,
      checkIn,
      checkOut,
      guests: String(guests),
    });
    router.push(`/checkout?${params}`);
  }

  return (
    <aside className="booking-card">
      <h2 className="booking-price">{room ? displayPrice(room.basePriceINR) : "—"}</h2>
      <p>প্রতি রাত · করসহ · {rateStatus === "ready" ? "আনুমানিক রূপান্তর হার" : "মূল মূল্য INR-এ"}</p>
      <form onSubmit={continueToCheckout}>
        <div className="field"><label htmlFor="detail-check-in">চেক-ইন</label><input id="detail-check-in" type="date" min={day(0)} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required /></div>
        <div className="field"><label htmlFor="detail-check-out">চেক-আউট</label><input id="detail-check-out" type="date" min={checkIn} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required /></div>
        <div className="field">
          <label htmlFor="detail-room">রুম নির্বাচন</label>
          <select id="detail-room" value={roomId} onChange={(event) => setRoomId(event.target.value)} required>
            {hotel.rooms.map((item) => <option key={item.id} value={item.id}>{item.name} · {displayPrice(item.basePriceINR)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="detail-guests">অতিথি</label>
          <select id="detail-guests" value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
            {Array.from({ length: Math.min(6, room?.maxGuests || 2) }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count} জন</option>)}
          </select>
        </div>
        <div className="booking-total"><span>{nights} রাতের আনুমানিক মোট{rateStatus === "ready" ? "" : " (INR)"}</span><strong>{room ? displayPrice(room.basePriceINR * nights) : "—"}</strong></div>
        <button className="btn btn-primary btn-booking btn-block" type="submit">বুকিং শুরু করুন →</button>
      </form>
      <div className="demo-note">
        {hotel.source !== "custom"
          ? "দাম ও রুমের প্রাপ্যতা বুকিং নিশ্চিতের আগে যাচাই হবে।"
          : "চূড়ান্ত মূল্য ও পেমেন্টের শর্ত চেকআউটে নিশ্চিত করুন।"}
      </div>
    </aside>
  );
}

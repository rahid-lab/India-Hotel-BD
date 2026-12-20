"use client";

import { FormEvent, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateValue(offset: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return formatLocalDate(date);
}

function followingDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return formatLocalDate(date);
}

export function SearchForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [city, setCity] = useState("Kolkata");
  const [checkIn, setCheckIn] = useState(dateValue(14));
  const [checkOut, setCheckOut] = useState(dateValue(17));
  const [guests, setGuests] = useState(2);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams({ city, checkIn, checkOut, guests: String(guests) });
    startTransition(() => router.push(`/hotels?${query.toString()}`));
  }

  function updateCheckIn(value: string) {
    setCheckIn(value);
    if (value && checkOut <= value) setCheckOut(followingDate(value));
  }

  return (
    <form className="search-panel" onSubmit={search}>
      <div className="field">
        <label htmlFor="search-city">কোথায় যাবেন?</label>
        <select id="search-city" value={city} onChange={(event) => setCity(event.target.value)}>
          <option value="Kolkata">কলকাতা, পশ্চিমবঙ্গ</option>
          <option value="Jaipur">জয়পুর, রাজস্থান</option>
          <option value="Udaipur">উদয়পুর, রাজস্থান</option>
          <option value="Delhi">দিল্লি</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="check-in">চেক-ইন</label>
        <input id="check-in" type="date" min={dateValue(0)} value={checkIn} onChange={(event) => updateCheckIn(event.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="check-out">চেক-আউট</label>
        <input id="check-out" type="date" min={checkIn ? followingDate(checkIn) : dateValue(1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="guest-count">অতিথি</label>
        <select id="guest-count" value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((guest) => <option key={guest} value={guest}>{guest} জন</option>)}
        </select>
      </div>
      <button className="btn btn-primary" type="submit" disabled={isPending} aria-busy={isPending}>
        {isPending ? <>খুঁজছি… <LoaderCircle size={16} className="button-spinner" /></> : <>হোটেল খুঁজুন <ArrowRight size={16} /></>}
      </button>
    </form>
  );
}

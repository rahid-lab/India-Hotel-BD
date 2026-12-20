"use client";

import { FormEvent, useEffect, useState } from "react";
import { Hotel } from "@/components/hotel-card";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminRecordDetails } from "@/components/admin/RecordDetails";
import { uniqueLocations } from "@/lib/hotel-locations";
import { readAdminResponse } from "@/lib/admin-response";
import type { HotelLocation } from "@/lib/hotel-locations";
import type { District, State } from "@/lib/location-service";

type NewHotel = {
  name: string; nameBn: string; city: string; state: string; district: string;
  address: string; description: string; starRating: number; images: string[];
  amenities: string; basePriceINR: number;
};

const emptyHotel: NewHotel = {
  name: "", nameBn: "", city: "", state: "", district: "",
  address: "", description: "", starRating: 3, images: [],
  amenities: "ওয়াই-ফাই, রেস্তোরাঁ", basePriceINR: 3500,
};

export function AdminHotels() {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Hotel | null>(null);
  const [viewingHotel, setViewingHotel] = useState<Hotel | null>(null);
  const [form, setForm] = useState<NewHotel>(emptyHotel);
  const [states, setStates] = useState<State[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [availableLocations, setAvailableLocations] = useState<HotelLocation[]>([]);
  const [selectedStateCode, setSelectedStateCode] = useState("");
  const [statesLoading, setStatesLoading] = useState(true);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/admin/hotels");
      const data = await readAdminResponse<{ hotels: Hotel[] }>(response, "হোটেল লোড হয়নি।");
      setHotels(data.hotels);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "হোটেল লোড হয়নি।");
    } finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/hotels")
      .then((response) =>
        readAdminResponse<{ hotels: Hotel[] }>(response, "হোটেল লোড হয়নি।"),
      )
      .then(({ hotels: items }) => { if (active) setHotels(items); })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "হোটেল লোড হয়নি।");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/locations/states")
      .then((response) => readAdminResponse<{ states: State[] }>(response, "রাজ্য লোড হয়নি।"))
      .then((data) => data.states)
      .then((items) => { if (active) setStates(items); })
      .catch((caught: unknown) => {
        if (active) setLocationsError(caught instanceof Error ? caught.message : "রাজ্য লোড হয়নি।");
      })
      .finally(() => { if (active) setStatesLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/hotels/locations")
      .then((response) =>
        readAdminResponse<{ locations: HotelLocation[] }>(response, "অবস্থানের তালিকা লোড হয়নি।"),
      )
      .then((data) => data.locations)
      .then((items) => { if (active) setAvailableLocations(items); })
      .catch((caught: unknown) => {
        if (active) setLocationsError(caught instanceof Error ? caught.message : "অবস্থানের তালিকা লোড হয়নি।");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedStateCode) return;

    let active = true;
    fetch(`/api/locations/districts?stateCode=${encodeURIComponent(selectedStateCode)}`)
      .then((response) => readAdminResponse<{ districts: District[] }>(response, "জেলা লোড হয়নি।"))
      .then((data) => data.districts)
      .then((items) => { if (active) setDistricts(items); })
      .catch((caught: unknown) => {
        if (active) setLocationsError(caught instanceof Error ? caught.message : "জেলা লোড হয়নি।");
      })
      .finally(() => { if (active) setDistrictsLoading(false); });
    return () => { active = false; };
  }, [selectedStateCode]);

  async function createHotel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/hotels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, amenities: form.amenities.split(",").map((item) => item.trim()).filter(Boolean), rating: 8 }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "হোটেল যোগ করা যায়নি।");
      setShowAdd(false); setForm(emptyHotel); setSelectedStateCode(""); await load();
      setSuccess("হোটেলটি সফলভাবে সংরক্ষণ হয়েছে।");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "হোটেল যোগ করা যায়নি।"); }
    finally { setBusy(false); }
  }

  async function updateHotel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true); setError("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/admin/hotels/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          city: formData.get("city"),
          address: formData.get("address"),
          starRating: Number(formData.get("starRating")),
          rating: Number(formData.get("rating")),
        }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "পরিবর্তন করা যায়নি।");
      setEditing(null); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "পরিবর্তন করা যায়নি।"); }
    finally { setBusy(false); }
  }

  async function deleteHotel(hotel: Hotel) {
    if (!window.confirm(`“${hotel.name}” মুছে ফেলবেন?`)) return;
    setError("");
    try {
      const response = await fetch(`/api/admin/hotels/${hotel.id}`, { method: "DELETE" });
      await readAdminResponse<Record<string, unknown>>(response, "হোটেল মুছতে পারেনি।");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "হোটেল মুছতে পারেনি।");
    }
  }

  const filtered = hotels.filter((hotel) => {
    const matches = (value: string, filter: string) =>
      value.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase());
    return (
      matches(`${hotel.name} ${hotel.nameBn}`, query) &&
      matches(hotel.city, cityFilter) &&
      matches(hotel.district, districtFilter) &&
      matches(hotel.state, stateFilter)
    );
  });
  const stateOptions = uniqueLocations([
    ...availableLocations.map((location) => location.state),
    ...hotels.map((hotel) => hotel.state),
    stateFilter,
  ]);
  const districtOptions = uniqueLocations(
    [
      ...availableLocations
        .filter((location) => !stateFilter || location.state === stateFilter)
        .map((location) => location.district),
      ...hotels
        .filter((hotel) => !stateFilter || hotel.state === stateFilter)
        .map((hotel) => hotel.district),
      districtFilter,
    ],
  );
  const cityOptions = uniqueLocations(
    hotels
      .filter((hotel) =>
        (!stateFilter || hotel.state === stateFilter) &&
        (!districtFilter || hotel.district === districtFilter),
      )
      .map((hotel) => hotel.city),
  );

  return (
    <>
      <div className="admin-title">
      <div><h1>হোটেল পরিচালনা</h1><p>হোটেল যোগ করুন, সম্পাদনা করুন অথবা তালিকা পরিচালনা করুন।</p></div>
        <button className="btn btn-primary" onClick={() => { setError(""); setSuccess(""); setShowAdd(true); }}>＋ হোটেল যোগ করুন</button>
      </div>
      {error && <div className="notice" role="alert" style={{ marginBottom: 15 }}>{error}</div>}
      {success && <div className="notice notice-success" role="status" style={{ marginBottom: 15 }}>{success}</div>}
      {locationsError && <div className="notice" role="alert" style={{ marginBottom: 15 }}>{locationsError}</div>}
      <div className="admin-card">
        <div className="field" style={{ maxWidth: 360, marginBottom: 16 }}>
          <label htmlFor="hotel-query">হোটেলের নাম খুঁজুন</label>
          <input id="hotel-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="হোটেলের নাম" />
        </div>
        <div className="admin-form-grid" style={{ marginBottom: 16 }}>
          <div className="field">
            <label htmlFor="hotel-filter-state">রাজ্য</label>
            <select
              id="hotel-filter-state"
              value={stateFilter}
              onChange={(event) => { setStateFilter(event.target.value); setDistrictFilter(""); setCityFilter(""); }}
            >
              <option value="">সব রাজ্য</option>
              {stateOptions.map((state) => <option key={state} value={state}>{state}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hotel-filter-district">জেলা</label>
            <select
              id="hotel-filter-district"
              value={districtFilter}
              onChange={(event) => { setDistrictFilter(event.target.value); setCityFilter(""); }}
            >
              <option value="">সব জেলা</option>
              {districtOptions.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hotel-filter-city">শহর</label>
            <select id="hotel-filter-city" value={cityFilter} onChange={(event) => setCityFilter(event.target.value)}>
              <option value="">সব শহর</option>
              {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => { setCityFilter(""); setDistrictFilter(""); setStateFilter(""); setQuery(""); }}
            >
              ↺ ফিল্টার রিসেট
            </button>
          </div>
        </div>
        {loading ? <p>হোটেল লোড হচ্ছে…</p> : filtered.length ? (
          <div className="table-wrap">
            <table className="booking-table">
              <thead><tr><th>হোটেল</th><th>রাজ্য / জেলা / শহর</th><th>তারকা</th><th>শুরুর দাম (INR)</th><th>উৎস</th><th>করণীয়</th></tr></thead>
              <tbody>{filtered.map((hotel) => (
                <tr key={hotel.id}>
                  <td><strong>{hotel.name}</strong><br /><span className="hotel-location">{hotel.nameBn}</span></td>
                  <td>{hotel.city}<br /><span className="hotel-location">{[hotel.district, hotel.state].filter(Boolean).join(" · ")}</span></td>
                  <td>{"★".repeat(hotel.starRating)}</td>
                  <td>₹ {new Intl.NumberFormat("en-IN").format(Math.min(...hotel.rooms.map((room) => room.basePriceINR)))}</td>
                  <td><span className="status-pill">{hotel.verified ? "যাচাইকৃত" : "যাচাই বাকি"}</span></td>
                  <td><div className="table-actions"><button className="small-btn" onClick={() => setViewingHotel(hotel)}>বিস্তারিত</button><button className="small-btn" onClick={() => setEditing(hotel)}>সম্পাদনা</button><button className="small-btn danger" onClick={() => void deleteHotel(hotel)}>মুছুন</button></div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div className="empty-state">কোনো হোটেল পাওয়া যায়নি।</div>}
      </div>

      {viewingHotel && (
        <AdminRecordDetails
          title={`হোটেলের বিস্তারিত · ${viewingHotel.name}`}
          onClose={() => setViewingHotel(null)}
          fields={[
            { label: "হোটেল আইডি", value: viewingHotel.id },
            { label: "স্লাগ", value: viewingHotel.slug },
            { label: "ইংরেজি নাম", value: viewingHotel.name },
            { label: "বাংলা নাম", value: viewingHotel.nameBn },
            { label: "রাজ্য / জেলা / শহর", value: [viewingHotel.state, viewingHotel.district, viewingHotel.city].filter(Boolean).join(" · ") },
            { label: "ঠিকানা", value: viewingHotel.address },
            { label: "বিবরণ", value: viewingHotel.description },
            { label: "তারকা / রেটিং", value: `${viewingHotel.starRating} ★ · ${viewingHotel.rating}/10` },
            { label: "রিভিউ", value: viewingHotel.reviewCount },
            { label: "উৎস", value: viewingHotel.source ?? "—" },
            { label: "যাচাইকরণ", value: viewingHotel.verified ? "যাচাইকৃত" : "যাচাই বাকি" },
            { label: "সুবিধা", value: viewingHotel.amenities.length ? viewingHotel.amenities.join(" · ") : "—" },
            {
              label: "ছবি",
              value: viewingHotel.images?.length
                ? viewingHotel.images.map((image, index) => (
                  <a key={`${image}-${index}`} href={image} target="_blank" rel="noreferrer" style={{ display: "block" }}>
                    ছবি {index + 1} খুলুন
                  </a>
                ))
                : "—",
            },
            {
              label: "রুম ও মূল্য",
              value: viewingHotel.rooms.length
                ? viewingHotel.rooms.map((room) => (
                  <div key={room.id}>
                    {room.name} · INR {new Intl.NumberFormat("en-IN").format(room.basePriceINR)} /রাত · সর্বোচ্চ {room.maxGuests} জন · মোট {room.totalRooms}টি
                  </div>
                ))
                : "—",
            },
            { label: "তৈরির সময়", value: viewingHotel.createdAt ? new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(viewingHotel.createdAt)) : "—" },
          ]}
        />
      )}

      {showAdd && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAdd(false); }}>
        <div className="modal-card">
          <div className="modal-title"><h2>নতুন হোটেল যোগ করুন</h2><button className="modal-close" onClick={() => setShowAdd(false)} aria-label="বন্ধ করুন">×</button></div>
          <form className="admin-form-grid" onSubmit={createHotel}>
            {([
              ["name", "হোটেলের নাম", 2, 100],
              ["nameBn", "বাংলা নাম", 2, 100],
              ["city", "শহর", 2, 80],
              ["address", "ঠিকানা", 5, 200],
            ] as const).map(([key, label, minLength, maxLength]) => (
              <div className="field" key={key}>
                <label htmlFor={`new-${key}`}>{label}</label>
                <input
                  id={`new-${key}`}
                  type="text"
                  required
                  minLength={minLength}
                  maxLength={maxLength}
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
                {key === "address" && <small>ঠিকানা ৫ থেকে ২০০ অক্ষরের মধ্যে দিন।</small>}
              </div>
            ))}
            <div className="field"><label htmlFor="new-state">রাজ্য</label><select
              id="new-state"
              value={selectedStateCode}
              disabled={statesLoading}
              required
              onChange={(event) => {
                const code = event.target.value;
                const state = states.find((item) => item.code === code);
                setDistricts([]);
                setDistrictsLoading(Boolean(code));
                setLocationsError("");
                setSelectedStateCode(code);
                setForm((current) => ({ ...current, state: state?.name ?? "", district: "" }));
              }}
            >
              <option value="">{statesLoading ? "রাজ্য লোড হচ্ছে…" : "রাজ্য নির্বাচন করুন"}</option>
              {states.map((state) => <option key={state.code} value={state.code}>{state.name}</option>)}
            </select></div>
            <div className="field"><label htmlFor="new-district">জেলা</label><select
              id="new-district"
              value={districts.find((district) => district.name === form.district)?.code ?? ""}
              disabled={!selectedStateCode || districtsLoading}
              required
              onChange={(event) => {
                const district = districts.find((item) => item.code === event.target.value);
                setForm((current) => ({ ...current, district: district?.name ?? "" }));
              }}
            >
              <option value="">{districtsLoading ? "জেলা লোড হচ্ছে…" : "জেলা নির্বাচন করুন"}</option>
              {districts.map((district) => <option key={district.code} value={district.code}>{district.name}</option>)}
            </select></div>
            <div className="field"><label htmlFor="new-star">তারকা রেটিং</label><select id="new-star" value={form.starRating} onChange={(event) => setForm({ ...form, starRating: Number(event.target.value) })}>{[1,2,3,4,5].map((value) => <option key={value} value={value}>{value} তারকা</option>)}</select></div>
            <div className="field"><label htmlFor="new-price">শুরুর দাম (INR/রাত)</label><input id="new-price" type="number" min="1" max="10000000" value={form.basePriceINR} onChange={(event) => setForm({ ...form, basePriceINR: Number(event.target.value) })} required /></div>
            <div className="field full"><label htmlFor="new-description">বিবরণ</label><textarea id="new-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required minLength={10} maxLength={600} /></div>
            <div className="field full">
              <label>হোটেলের ছবি</label>
              <ImageUploader
                onChange={(images) => setForm((current) => ({ ...current, images }))}
              />
            </div>
            <div className="field full"><label htmlFor="new-amenities">সুবিধা (কমা দিয়ে লিখুন)</label><input id="new-amenities" value={form.amenities} onChange={(event) => setForm({ ...form, amenities: event.target.value })} /></div>
            <div className="full" style={{ display: "flex", justifyContent: "end", gap: 8, marginTop: 8 }}><button className="btn btn-outline" type="button" onClick={() => setShowAdd(false)}>বাতিল</button><button className="btn btn-primary" type="submit" disabled={busy || form.images.length === 0}>{busy ? "সংরক্ষণ…" : "হোটেল যোগ করুন"}</button></div>
          </form>
        </div>
      </div>}

      {editing && <div className="modal-backdrop"><div className="modal-card">
        <div className="modal-title"><h2>হোটেল সম্পাদনা</h2><button className="modal-close" onClick={() => setEditing(null)} aria-label="বন্ধ করুন">×</button></div>
        <form className="form-stack" onSubmit={updateHotel}>
          <div className="field"><label>হোটেলের নাম</label><input name="name" defaultValue={editing.name} required /></div>
          <div className="field"><label>শহর</label><input name="city" defaultValue={editing.city} required /></div>
          <div className="field"><label>ঠিকানা</label><input name="address" defaultValue={editing.address} required /></div>
          <div className="admin-form-grid">
            <div className="field"><label>তারকা</label><select name="starRating" defaultValue={editing.starRating}>{[1,2,3,4,5].map((value) => <option key={value}>{value}</option>)}</select></div>
            <div className="field"><label>রেটিং / ১০</label><input name="rating" type="number" min="0" max="10" step=".1" defaultValue={editing.rating} required /></div>
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "সংরক্ষণ…" : "পরিবর্তন সংরক্ষণ"}</button>
        </form>
      </div></div>}
    </>
  );
}

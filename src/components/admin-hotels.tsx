"use client";

import { FormEvent, useEffect, useState } from "react";
import type { Hotel, HotelRoom } from "@/components/hotel-card";
import { ImageUploader } from "@/components/admin/ImageUploader";
import { AdminRecordDetails } from "@/components/admin/RecordDetails";
import { uniqueLocations } from "@/lib/hotel-locations";
import { readAdminResponse } from "@/lib/admin-response";
import type { HotelLocation } from "@/lib/hotel-locations";
import type { District, State } from "@/lib/location-service";

type NewHotel = {
  name: string; nameBn: string; city: string; state: string; district: string;
  address: string; description: string; starRating: number; images: string[];
  amenities: string; basePriceINR: number; markupPercent: number;
};

type EditableRoom = Pick<HotelRoom, "id" | "basePriceINR" | "maxGuests" | "totalRooms">;
type EditHotelForm = {
  name: string;
  nameBn: string;
  state: string;
  district: string;
  city: string;
  address: string;
  description: string;
  starRating: number;
  rating: number;
  reviewCount: number;
  verified: boolean;
  markupPercent: number;
  images: string[];
  amenities: string;
  rooms: EditableRoom[];
};

function hotelSourceLabel(source?: string) {
  if (source === "custom") return "নিজস্ব হোটেল";
  if (source === "api") return "StayingAPI";
  if (source?.startsWith("StayAPI:")) return "StayAPI";
  return source || "—";
}

const emptyHotel: NewHotel = {
  name: "", nameBn: "", city: "", state: "", district: "",
  address: "", description: "", starRating: 3, images: [],
  amenities: "ওয়াই-ফাই, রেস্তোরাঁ", basePriceINR: 3500, markupPercent: 10,
};

const emptyEditHotel: EditHotelForm = {
  name: "",
  nameBn: "",
  state: "",
  district: "",
  city: "",
  address: "",
  description: "",
  starRating: 0,
  rating: 0,
  reviewCount: 0,
  verified: false,
  markupPercent: 10,
  images: [],
  amenities: "",
  rooms: [],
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
  const [editForm, setEditForm] = useState<EditHotelForm>(emptyEditHotel);
  const [states, setStates] = useState<State[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [editDistricts, setEditDistricts] = useState<District[]>([]);
  const [availableLocations, setAvailableLocations] = useState<HotelLocation[]>([]);
  const [selectedStateCode, setSelectedStateCode] = useState("");
  const [editSelectedStateCode, setEditSelectedStateCode] = useState("");
  const [statesLoading, setStatesLoading] = useState(true);
  const [districtsLoading, setDistrictsLoading] = useState(false);
  const [editDistrictsLoading, setEditDistrictsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState("");
  const [busy, setBusy] = useState(false);
  const [imagesUploading, setImagesUploading] = useState(false);
  const [editImagesUploading, setEditImagesUploading] = useState(false);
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

  useEffect(() => {
    if (!editSelectedStateCode) return;

    let active = true;
    fetch(`/api/locations/districts?stateCode=${encodeURIComponent(editSelectedStateCode)}`)
      .then((response) =>
        readAdminResponse<{ districts: District[] }>(response, "জেলা লোড হয়নি।"),
      )
      .then((data) => { if (active) setEditDistricts(data.districts); })
      .catch((caught: unknown) => {
        if (active) setLocationsError(caught instanceof Error ? caught.message : "জেলা লোড হয়নি।");
      })
      .finally(() => { if (active) setEditDistrictsLoading(false); });
    return () => { active = false; };
  }, [editSelectedStateCode]);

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
      setShowAdd(false); setImagesUploading(false); setForm(emptyHotel); setSelectedStateCode(""); await load();
      setSuccess("হোটেলটি সফলভাবে সংরক্ষণ হয়েছে।");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "হোটেল যোগ করা যায়নি।"); }
    finally { setBusy(false); }
  }

  async function updateHotel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true); setError("");
    setSuccess("");
    try {
      const { rooms, ...hotelFields } = editForm;
      const response = await fetch(`/api/admin/hotels/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...hotelFields,
          amenities: editForm.amenities.split(",").map((item) => item.trim()).filter(Boolean),
          ...(editing.source === "custom" ? { rooms } : {}),
        }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "পরিবর্তন করা যায়নি।");
      setEditing(null);
      setEditImagesUploading(false);
      await load();
      setSuccess("হোটেলের তথ্য সংরক্ষণ হয়েছে।");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "পরিবর্তন করা যায়নি।"); }
    finally { setBusy(false); }
  }

  function startEditing(hotel: Hotel) {
    setError("");
    setSuccess("");
    setEditing(hotel);
    setEditImagesUploading(false);
    const stateCode =
      states.find((state) => state.name.toLocaleLowerCase() === hotel.state.toLocaleLowerCase())?.code ?? "";
    setEditSelectedStateCode(stateCode);
    setEditDistricts([]);
    setEditDistrictsLoading(Boolean(stateCode));
    setEditForm({
      name: hotel.name,
      nameBn: hotel.nameBn,
      state: hotel.state,
      district: hotel.district,
      city: hotel.city,
      address: hotel.address,
      description: hotel.description,
      starRating: hotel.starRating,
      rating: hotel.rating,
      reviewCount: hotel.reviewCount,
      verified: hotel.verified,
      markupPercent: hotel.markupPercent ?? 10,
      images: (hotel.images?.length ? hotel.images : hotel.image ? [hotel.image] : [])
        .filter((image) => image.startsWith("https://")),
      amenities: hotel.amenities.join(", "),
      rooms: hotel.source === "custom"
        ? hotel.rooms.map(({ id, basePriceINR, maxGuests, totalRooms }) => ({
            id,
            basePriceINR,
            maxGuests,
            totalRooms,
          }))
        : [],
    });
  }

  function updateRoom(index: number, patch: Partial<EditableRoom>) {
    setEditForm((current) => ({
      ...current,
      rooms: current.rooms.map((room, roomIndex) =>
        roomIndex === index ? { ...room, ...patch } : room,
      ),
    }));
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
        <button className="btn btn-primary" onClick={() => { setError(""); setSuccess(""); setImagesUploading(false); setShowAdd(true); }}>＋ হোটেল যোগ করুন</button>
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
              <thead><tr><th>হোটেল</th><th>রাজ্য / জেলা / শহর</th><th>তারকা</th><th>শুরুর দাম (INR)</th><th>Markup</th><th>উৎস / যাচাইকরণ</th><th>করণীয়</th></tr></thead>
              <tbody>{filtered.map((hotel) => (
                <tr key={hotel.id}>
                  <td><strong>{hotel.name}</strong><br /><span className="hotel-location">{hotel.nameBn}</span></td>
                  <td>{hotel.city}<br /><span className="hotel-location">{[hotel.district, hotel.state].filter(Boolean).join(" · ")}</span></td>
                  <td>{"★".repeat(hotel.starRating)}</td>
                  <td>₹ {new Intl.NumberFormat("en-IN").format(Math.min(...hotel.rooms.map((room) => room.basePriceINR)))}</td>
                  <td>{new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(hotel.markupPercent ?? 10)}%</td>
                  <td><span className="status-pill">{hotelSourceLabel(hotel.source)}</span><br /><span className="hotel-location">{hotel.verified ? "যাচাইকৃত" : "যাচাই বাকি"}</span></td>
                  <td><div className="table-actions"><button className="small-btn" onClick={() => setViewingHotel(hotel)}>বিস্তারিত</button><button className="small-btn" onClick={() => startEditing(hotel)}>সম্পাদনা</button><button className="small-btn danger" onClick={() => void deleteHotel(hotel)}>মুছুন</button></div></td>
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
            { label: "এই হোটেলের markup", value: `${new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(viewingHotel.markupPercent ?? 10)}%` },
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

      {showAdd && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setShowAdd(false); setImagesUploading(false); } }}>
        <div className="modal-card">
          <div className="modal-title"><h2>নতুন হোটেল যোগ করুন</h2><button className="modal-close" onClick={() => { setShowAdd(false); setImagesUploading(false); }} aria-label="বন্ধ করুন">×</button></div>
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
            <div className="field"><label htmlFor="new-markup">এই হোটেলের markup (%)</label><input id="new-markup" type="number" min="0" max="100000" step=".01" value={form.markupPercent} onChange={(event) => setForm({ ...form, markupPercent: Number(event.target.value) })} required /><small>শুরুর default ১০%; ০ দিলে কোনো markup যোগ হবে না।</small></div>
            <div className="field full"><label htmlFor="new-description">বিবরণ</label><textarea id="new-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required minLength={10} maxLength={600} /></div>
            <div className="field full">
              <label>হোটেলের ছবি</label>
              <ImageUploader
                onChange={(images, isUploading) => {
                  setForm((current) => ({ ...current, images }));
                  setImagesUploading(isUploading);
                }}
              />
            </div>
            <div className="field full"><label htmlFor="new-amenities">সুবিধা (কমা দিয়ে লিখুন)</label><input id="new-amenities" value={form.amenities} onChange={(event) => setForm({ ...form, amenities: event.target.value })} /></div>
            <div className="full" style={{ display: "flex", justifyContent: "end", gap: 8, marginTop: 8 }}><button className="btn btn-outline" type="button" onClick={() => { setShowAdd(false); setImagesUploading(false); }}>বাতিল</button><button className="btn btn-primary" type="submit" disabled={busy || imagesUploading || form.images.length === 0}>{busy ? "সংরক্ষণ…" : imagesUploading ? "ছবি আপলোড হচ্ছে…" : "হোটেল যোগ করুন"}</button></div>
          </form>
        </div>
      </div>}

      {editing && <div className="modal-backdrop"><div className="modal-card">
        <div className="modal-title">
          <h2>হোটেল সম্পাদনা · {editing.name}</h2>
          <button className="modal-close" type="button" onClick={() => { setEditing(null); setEditImagesUploading(false); }} aria-label="বন্ধ করুন">×</button>
        </div>
        <form className="admin-form-grid" onSubmit={updateHotel}>
          {editing.source !== "custom" && (
            <div className="notice full">
              সরবরাহকারীর দাম ও রুমের তথ্য লাইভ সার্চে আপডেট হয়। আপনার সম্পাদিত হোটেল তথ্য পরের provider sync-এ রাখতে নিচের যাচাইকৃত চিহ্নটি দিন।
            </div>
          )}
          <div className="field"><label htmlFor="edit-hotel-name">হোটেলের নাম</label><input id="edit-hotel-name" value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} minLength={2} maxLength={100} required /></div>
          <div className="field"><label htmlFor="edit-hotel-name-bn">বাংলা নাম</label><input id="edit-hotel-name-bn" value={editForm.nameBn} onChange={(event) => setEditForm({ ...editForm, nameBn: event.target.value })} minLength={2} maxLength={100} required /></div>
          <div className="field">
            <label htmlFor="edit-hotel-state">রাজ্য</label>
            <select
              id="edit-hotel-state"
              value={editSelectedStateCode || (editForm.state ? "__current__" : "")}
              disabled={statesLoading}
              required
              onChange={(event) => {
                const code = event.target.value;
                const state = states.find((item) => item.code === code);
                if (!state) return;
                setEditSelectedStateCode(code);
                setEditDistricts([]);
                setEditDistrictsLoading(true);
                setEditForm((current) => ({ ...current, state: state.name, district: "" }));
                setLocationsError("");
              }}
            >
              <option value="">{statesLoading ? "রাজ্য লোড হচ্ছে…" : "রাজ্য নির্বাচন করুন"}</option>
              {editForm.state && !editSelectedStateCode && (
                <option value="__current__">{editForm.state} · বর্তমান</option>
              )}
              {states.map((state) => <option key={state.code} value={state.code}>{state.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="edit-hotel-district">জেলা</label>
            <select
              id="edit-hotel-district"
              value={editDistricts.find((district) => district.name === editForm.district)?.code ??
                (editForm.district ? "__current__" : "")}
              disabled={!editSelectedStateCode || editDistrictsLoading}
              required
              onChange={(event) => {
                const district = editDistricts.find((item) => item.code === event.target.value);
                if (district) setEditForm((current) => ({ ...current, district: district.name }));
              }}
            >
              <option value="">{editDistrictsLoading ? "জেলা লোড হচ্ছে…" : "জেলা নির্বাচন করুন"}</option>
              {editForm.district && !editDistricts.some((district) => district.name === editForm.district) && (
                <option value="__current__">{editForm.district} · বর্তমান</option>
              )}
              {editDistricts.map((district) => <option key={district.code} value={district.code}>{district.name}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="edit-hotel-city">শহর</label><input id="edit-hotel-city" value={editForm.city} onChange={(event) => setEditForm({ ...editForm, city: event.target.value })} minLength={2} maxLength={80} required /></div>
          <div className="field"><label htmlFor="edit-hotel-address">ঠিকানা</label><input id="edit-hotel-address" value={editForm.address} onChange={(event) => setEditForm({ ...editForm, address: event.target.value })} minLength={5} maxLength={200} required /></div>
          <div className="field"><label htmlFor="edit-hotel-stars">তারকা</label><select id="edit-hotel-stars" value={editForm.starRating} onChange={(event) => setEditForm({ ...editForm, starRating: Number(event.target.value) })}>{[0, 1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value === 0 ? "তথ্য নেই" : `${value} তারকা`}</option>)}</select></div>
          <div className="field"><label htmlFor="edit-hotel-markup">এই হোটেলের markup (%)</label><input id="edit-hotel-markup" type="number" min="0" max="100000" step=".01" value={editForm.markupPercent} onChange={(event) => setEditForm({ ...editForm, markupPercent: Number(event.target.value) })} required /><small>শুধু এই হোটেলের নতুন বুকিংয়ে প্রযোজ্য।</small></div>
          <div className="field"><label htmlFor="edit-hotel-rating">রেটিং / ১০</label><input id="edit-hotel-rating" type="number" min="0" max="10" step=".1" value={editForm.rating} onChange={(event) => setEditForm({ ...editForm, rating: Number(event.target.value) })} required /></div>
          <div className="field"><label htmlFor="edit-hotel-review-count">রিভিউ সংখ্যা</label><input id="edit-hotel-review-count" type="number" min="0" max="10000000" step="1" value={editForm.reviewCount} onChange={(event) => setEditForm({ ...editForm, reviewCount: Number(event.target.value) })} required /></div>
          <div className="field"><label htmlFor="edit-hotel-amenities">সুবিধা (কমা দিয়ে লিখুন)</label><input id="edit-hotel-amenities" value={editForm.amenities} onChange={(event) => setEditForm({ ...editForm, amenities: event.target.value })} /><small>সর্বোচ্চ ১৫টি সুবিধা।</small></div>
          <div className="field full"><label htmlFor="edit-hotel-description">বিবরণ</label><textarea id="edit-hotel-description" rows={4} value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: event.target.value })} minLength={10} maxLength={600} required /></div>
          <div className="field full">
            <label>হোটেলের ছবি</label>
            <ImageUploader
              key={editing.id}
              initialUrls={editForm.images}
              onChange={(images, isUploading) => {
                setEditForm((current) => ({ ...current, images }));
                setEditImagesUploading(isUploading);
              }}
            />
          </div>
          <label className="field full" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input type="checkbox" checked={editForm.verified} onChange={(event) => setEditForm({ ...editForm, verified: event.target.checked })} style={{ width: "auto" }} />
            <span>হোটেলটি যাচাইকৃত হিসেবে দেখান</span>
          </label>
          {editing.source === "custom" && editForm.rooms.length > 0 && (
            <div className="field full">
              <span className="field-label">রুমের মূল্য ও ধারণক্ষমতা</span>
              <div className="admin-form-grid">
                {editForm.rooms.map((room, index) => (
                  <div className="admin-card" key={room.id}>
                    <strong>{editing.rooms.find((item) => item.id === room.id)?.name || "রুম"}</strong>
                    <div className="field"><label htmlFor={`edit-room-price-${room.id}`}>প্রতি রাতের মূল্য (INR)</label><input id={`edit-room-price-${room.id}`} type="number" min="1" max="10000000" step=".01" value={room.basePriceINR} onChange={(event) => updateRoom(index, { basePriceINR: Number(event.target.value) })} required /></div>
                    <div className="field"><label htmlFor={`edit-room-guests-${room.id}`}>সর্বোচ্চ অতিথি</label><input id={`edit-room-guests-${room.id}`} type="number" min="1" max="8" step="1" value={room.maxGuests} onChange={(event) => updateRoom(index, { maxGuests: Number(event.target.value) })} required /></div>
                    <div className="field"><label htmlFor={`edit-room-count-${room.id}`}>মোট রুম</label><input id={`edit-room-count-${room.id}`} type="number" min="1" max="100000" step="1" value={room.totalRooms} onChange={(event) => updateRoom(index, { totalRooms: Number(event.target.value) })} required /></div>
                  </div>
                ))}
              </div>
              <small>এখানে রুম যোগ/মুছে ফেলা হয় না; বিদ্যমান বুকিংয়ের দাম অপরিবর্তিত থাকবে।</small>
            </div>
          )}
          <div className="full" style={{ display: "flex", justifyContent: "end", gap: 8, marginTop: 8 }}>
            <button className="btn btn-outline" type="button" onClick={() => { setEditing(null); setEditImagesUploading(false); }}>বাতিল</button>
            <button className="btn btn-primary" type="submit" disabled={busy || editImagesUploading}>
              {busy ? "সংরক্ষণ…" : editImagesUploading ? "ছবি আপলোড হচ্ছে…" : "পরিবর্তন সংরক্ষণ"}
            </button>
          </div>
        </form>
      </div></div>}
    </>
  );
}

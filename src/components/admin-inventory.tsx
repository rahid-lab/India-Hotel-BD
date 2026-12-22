"use client";

import { RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { readAdminResponse } from "@/lib/admin-response";

type InventoryNight = {
  date: string;
  bookedRooms: number;
  availableRooms: number | null;
  providerPendingBookings: number;
};

type InventoryRoom = {
  id: string;
  hotelName: string;
  city: string;
  source: string;
  roomName: string;
  totalRooms: number;
  basePriceINR: number;
  nights: InventoryNight[];
};

type InventoryData = {
  checkIn: string;
  checkOut: string;
  inventory: InventoryRoom[];
  summary: {
    roomTypes: number;
    trackedRoomTypes: number;
    totalConfiguredRooms: number;
    bookedRooms: number;
    availableRooms: number;
    supplierPendingBookings: number;
  };
};

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatInventoryDate(value: string) {
  return new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function sourceLabel(source: string) {
  return source === "custom" ? "নিজস্ব inventory" : "সরবরাহকারী snapshot";
}

export function AdminInventory() {
  const [checkIn, setCheckIn] = useState(() => localDateString(new Date()));
  const [checkOut, setCheckOut] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return localDateString(tomorrow);
  });
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [data, setData] = useState<InventoryData | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingRoomId, setDeletingRoomId] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    const load = async (background: boolean) => {
      if (background) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ checkIn, checkOut });
        const response = await fetch(`/api/admin/inventory?${params}`, {
          cache: "no-store",
        });
        const result = await readAdminResponse<InventoryData>(
          response,
          "ইনভেন্টরি লোড হয়নি।",
        );
        if (active) setData(result);
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "ইনভেন্টরি লোড হয়নি।");
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load(false);
    const interval = window.setInterval(() => void load(true), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [checkIn, checkOut, refreshVersion]);

  const selectedData =
    data?.checkIn === checkIn && data.checkOut === checkOut ? data : null;
  const filteredInventory = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return (selectedData?.inventory ?? []).filter((room) =>
      `${room.hotelName} ${room.city} ${room.roomName}`
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }, [query, selectedData]);

  const summary = selectedData?.summary;

  async function deleteRoom(roomId: string, roomName: string) {
    if (!window.confirm(`“${roomName}” ইনভেন্টরি রেকর্ড স্থায়ীভাবে মুছে ফেলবেন?`)) return;
    setDeletingRoomId(roomId);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/inventory/${encodeURIComponent(roomId)}`, { method: "DELETE" });
      await readAdminResponse<Record<string, unknown>>(response, "ইনভেন্টরি মুছতে পারেনি।");
      setSuccess("ইনভেন্টরি রেকর্ড মুছে ফেলা হয়েছে।");
      setRefreshVersion((version) => version + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ইনভেন্টরি মুছতে পারেনি।");
    } finally {
      setDeletingRoomId("");
    }
  }

  return (
    <>
      <div className="admin-title">
        <div>
          <h1>রুম ইনভেন্টরি</h1>
          <p>তারিখ অনুযায়ী বুকড ও খালি রুম দেখুন; তথ্য প্রতি ৬০ সেকেন্ডে আপডেট হয়।</p>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => {
            setRefreshing(true);
            setRefreshVersion((version) => version + 1);
          }}
          disabled={refreshing}
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : undefined} />
          {refreshing ? "আপডেট হচ্ছে…" : "এখনই আপডেট"}
        </button>
      </div>

      <div className="admin-card admin-inventory-toolbar">
        <label className="field">
          <span>চেক-ইন</span>
          <input
            type="date"
            value={checkIn}
            onChange={(event) => setCheckIn(event.target.value)}
          />
        </label>
        <label className="field">
          <span>চেক-আউট</span>
          <input
            type="date"
            value={checkOut}
            onChange={(event) => setCheckOut(event.target.value)}
          />
        </label>
        <label className="field admin-inventory-search">
          <span>হোটেল বা রুম খুঁজুন</span>
          <span className="admin-inventory-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="নাম বা শহর"
            />
          </span>
        </label>
        {selectedData && (
          <span className="hotel-location">
            {formatInventoryDate(selectedData.checkIn)} – {formatInventoryDate(selectedData.checkOut)}
          </span>
        )}
      </div>

      {error && <div className="notice" role="alert">{error}</div>}
      {success && <div className="notice notice-success" role="status">{success}</div>}
      {summary && (
        <div className="admin-stats admin-inventory-stats">
          <div className="admin-stat">
            <span>মোট রুম টাইপ</span>
            <strong>{new Intl.NumberFormat("bn-BD").format(summary.roomTypes)}</strong>
          </div>
          <div className="admin-stat">
            <span>নিজস্ব inventory-তে মোট রুম</span>
            <strong>{new Intl.NumberFormat("bn-BD").format(summary.totalConfiguredRooms)}</strong>
          </div>
          <div className="admin-stat">
            <span>নির্বাচিত তারিখে বুকড / payment hold</span>
            <strong>{new Intl.NumberFormat("bn-BD").format(summary.bookedRooms)}</strong>
          </div>
          <div className="admin-stat">
            <span>নিজস্ব হোটেলে খালি রুম</span>
            <strong>{new Intl.NumberFormat("bn-BD").format(summary.availableRooms)}</strong>
          </div>
          <div className="admin-stat">
            <span>সরবরাহকারী নিশ্চয়তার অপেক্ষায়</span>
            <strong>{new Intl.NumberFormat("bn-BD").format(summary.supplierPendingBookings)}</strong>
          </div>
        </div>
      )}

      <div className="notice admin-inventory-disclaimer" role="note">
        নিজস্ব হোটেলের খালি রুম বুকিং-ডেটা থেকে হিসাব করা হয়। API/সরবরাহকারীর হোটেলের
        সংখ্যা কেবল সংরক্ষিত snapshot; সরবরাহকারীর লাইভ stock বা বুকিং নিশ্চিত করে না।
        এই integration-এ supplier booking API নেই; বাইরে থেকে supplier confirmation পাওয়ার
        পরেই admin বুকিং নিশ্চিত করবেন।
      </div>

      <section className="admin-card admin-inventory-list" aria-label="রুমভিত্তিক ইনভেন্টরি">
        {loading && !selectedData ? (
          <p>ইনভেন্টরি লোড হচ্ছে…</p>
        ) : !selectedData && error ? (
          <div className="empty-state">ইনভেন্টরি লোড করা যায়নি। উপরের ত্রুটিটি দেখুন।</div>
        ) : !filteredInventory.length ? (
          <div className="empty-state">
            {selectedData?.inventory.length
              ? "এই খোঁজে কোনো রুম পাওয়া যায়নি।"
              : "কোনো রুম ইনভেন্টরি পাওয়া যায়নি।"}
          </div>
        ) : (
          filteredInventory.map((room) => (
            <article className="admin-inventory-room" key={room.id}>
              <div className="admin-inventory-room-heading">
                <div>
                  <h2>{room.hotelName}</h2>
                  <p>{room.roomName} · {room.city}</p>
                </div>
                <span className={`status-pill ${room.source === "custom" ? "" : "pending"}`}>
                  {sourceLabel(room.source)}
                </span>
                <button
                  className="small-btn danger"
                  type="button"
                  disabled={deletingRoomId === room.id}
                  onClick={() => void deleteRoom(room.id, `${room.hotelName} · ${room.roomName}`)}
                >
                  {deletingRoomId === room.id ? "মুছছে…" : "ইনভেন্টরি মুছুন"}
                </button>
              </div>
              <div className="admin-inventory-room-meta">
                <span>সেট করা রুম: {new Intl.NumberFormat("bn-BD").format(room.totalRooms)}</span>
                <span>মূল্য: INR {new Intl.NumberFormat("en-IN").format(room.basePriceINR)} / রাত</span>
              </div>
              <div className="admin-inventory-night-grid">
                {room.nights.map((night) => (
                  <div className="admin-inventory-night" key={night.date}>
                    <strong>{formatInventoryDate(night.date)}</strong>
                    <span>বুকড / hold: {new Intl.NumberFormat("bn-BD").format(night.bookedRooms)}</span>
                    {night.availableRooms === null ? (
                      <span className="admin-inventory-provider-note">
                        supplier stock নিশ্চিত নয়
                      </span>
                    ) : (
                      <span>খালি: {new Intl.NumberFormat("bn-BD").format(night.availableRooms)}</span>
                    )}
                    {night.providerPendingBookings > 0 && (
                      <span className="admin-inventory-provider-note">
                        supplier confirmation: {new Intl.NumberFormat("bn-BD").format(night.providerPendingBookings)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))
        )}
      </section>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { rejectBookingPayment, verifyBookingPayment } from "@/app/actions/manual-bookings";
import { AdminRecordDetails } from "@/components/admin/RecordDetails";
import { readAdminResponse } from "@/lib/admin-response";
import { markupInDisplayCurrency } from "@/lib/admin-financials";
import {
  isBulkDeletablePaymentStatus,
  MAX_BULK_BOOKING_DELETIONS,
} from "@/lib/booking-deletion";

const BOOKING_PAGE_SIZE = 50;

type AdminBooking = {
  id: string;
  bookingRef: string;
  userId: string;
  hotelId: string;
  roomTypeId: string;
  createdAt: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  guestName: string;
  guestPhone: string | null;
  guestEmail: string | null;
  status: string;
  paymentStatus: string;
  bookingStatus: string;
  paymentMethod: string;
  transactionId: string | null;
  senderNumber: string | null;
  verifiedAt: string | null;
  paymentVerifiedBy: string | null;
  adminNote: string | null;
  basePriceINR: number;
  markupINR: number;
  operatingCostINR: number;
  finalPriceINR: number;
  displayPrice: number;
  displayCurrency: string;
  exchangeRate: number;
  user: { id?: string; name: string; phone: string | null; email: string | null };
  hotel: { name: string; city: string; source: string };
  room: { name: string };
};

function getPaymentMethodLabel(method: string) {
  const labels: Record<string, string> = {
    BKASH: "bKash",
    NAGAD: "Nagad",
    ROCKET: "Rocket",
    DEMO: "পরীক্ষামূলক",
    SSLCOMMERZ_SANDBOX: "SSLCommerz (পরীক্ষামূলক)",
    CARD: "কার্ড",
  };
  return labels[method] ?? method;
}

function getBookingStatusLabel(status: string) {
  const labels: Record<string, string> = {
    confirmed: "নিশ্চিত",
    completed: "সম্পন্ন",
    cancelled: "বাতিল",
    provider_booking_pending: "সরবরাহকারীর নিশ্চয়তার অপেক্ষায়",
    pending_payment: "পেমেন্ট অপেক্ষায়",
    payment_failed: "পেমেন্ট ব্যর্থ",
    sandbox_complete: "পরীক্ষামূলক পেমেন্ট · হোটেল বুকিং নয়",
  };
  return labels[status] ?? status;
}

function formatAdminDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "—";
}

function formatAdminAmount(value: number) {
  return new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(value);
}

export function AdminBookings() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [totalBookings, setTotalBookings] = useState(0);
  const [viewingBooking, setViewingBooking] = useState<AdminBooking | null>(null);
  const [operatingCostDraft, setOperatingCostDraft] = useState("");
  const [savingOperatingCost, setSavingOperatingCost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const deletableBookings = bookings
    .filter((booking) => isBulkDeletablePaymentStatus(booking.paymentStatus))
    .slice(0, MAX_BULK_BOOKING_DELETIONS);
  const selectedSet = new Set(selectedIds);
  const allDeletableSelected = deletableBookings.length > 0 &&
    deletableBookings.every((booking) => selectedSet.has(booking.id));

  async function load() {
    try {
      const response = await fetch(`/api/admin/bookings?limit=${BOOKING_PAGE_SIZE}`);
      const data = await readAdminResponse<{
        bookings: AdminBooking[];
        nextOffset: number | null;
        total: number;
      }>(response, "বুকিং লোড হয়নি।");
      setBookings(data.bookings);
      setNextOffset(data.nextOffset);
      setTotalBookings(data.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "বুকিং লোড হয়নি।");
    } finally { setLoading(false); }
  }
  async function loadMore() {
    if (nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/bookings?limit=${BOOKING_PAGE_SIZE}&offset=${nextOffset}`,
      );
      const data = await readAdminResponse<{
        bookings: AdminBooking[];
        nextOffset: number | null;
        total: number;
      }>(response, "আরও বুকিং লোড হয়নি।");
      setBookings((current) => [...current, ...data.bookings]);
      setNextOffset(data.nextOffset);
      setTotalBookings(data.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "আরও বুকিং লোড হয়নি।");
    } finally {
      setLoadingMore(false);
    }
  }
  useEffect(() => {
    let active = true;
    fetch(`/api/admin/bookings?limit=${BOOKING_PAGE_SIZE}`)
      .then((response) =>
        readAdminResponse<{
          bookings: AdminBooking[];
          nextOffset: number | null;
          total: number;
        }>(response, "বুকিং লোড হয়নি।"),
      )
      .then((data) => {
        if (!active) return;
        setBookings(data.bookings);
        setNextOffset(data.nextOffset);
        setTotalBookings(data.total);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "বুকিং লোড হয়নি।");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function updateStatus(id: string, status: string) {
    setError("");
    try {
      const response = await fetch(`/api/admin/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "স্ট্যাটাস পরিবর্তন হয়নি।");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "স্ট্যাটাস পরিবর্তন হয়নি।");
    }
  }

  async function saveOperatingCost() {
    if (!viewingBooking) return;
    if (!operatingCostDraft.trim()) {
      setError("খরচ লিখুন; শূন্য খরচ হলে ০ দিন।");
      return;
    }
    const operatingCostINR = Number(operatingCostDraft);
    if (!Number.isFinite(operatingCostINR) || operatingCostINR < 0 || operatingCostINR > 10_000_000) {
      setError("খরচ ০ থেকে ১ কোটি INR-এর মধ্যে লিখুন।");
      return;
    }

    setSavingOperatingCost(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/admin/bookings/${viewingBooking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatingCostINR }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "খরচ সংরক্ষণ হয়নি।");
      setViewingBooking((current) =>
        current ? { ...current, operatingCostINR } : current,
      );
      setSuccess("বুকিংয়ের খরচ সংরক্ষণ হয়েছে।");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "খরচ সংরক্ষণ হয়নি।");
    } finally {
      setSavingOperatingCost(false);
    }
  }

  async function confirmProviderBooking(id: string) {
    if (!window.confirm("হোটেল সরবরাহকারীর কাছ থেকে বুকিং নিশ্চিত হওয়ার তথ্য পেয়েছেন? শুধু নিশ্চিত হওয়ার পরই বুকিং নিশ্চিত করুন।")) return;
    await updateStatus(id, "confirmed");
  }

  async function verifyManualPayment(id: string) {
    if (!window.confirm("ওয়ালেটের হিসাবের সঙ্গে পরিমাণ, প্রেরকের নম্বর ও TrxID মিলিয়ে দেখেছেন? সব তথ্য মিলে গেলেই যাচাই করুন।")) return;
    setError("");
    try {
      const result = await verifyBookingPayment(id);
      if (!result.ok) throw new Error(result.error);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "পেমেন্ট যাচাই হয়নি।");
    }
  }

  async function rejectManualPayment(id: string) {
    const reason = rejectionReasons[id] || "";
    if (!reason.trim()) {
      setError("প্রত্যাখ্যান করার আগে কারণ লিখুন।");
      return;
    }
    if (!window.confirm("এই পেমেন্ট প্রত্যাখ্যান করে বুকিং বাতিল করবেন?")) return;
    setError("");
    try {
      const result = await rejectBookingPayment(id, reason);
      if (!result.ok) throw new Error(result.error);
      setRejectionReasons((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "পেমেন্ট প্রত্যাখ্যান করা যায়নি।");
    }
  }

  async function markProviderRefunded(id: string) {
    if (!window.confirm("হোটেল সরবরাহকারীর বুকিং হয়নি এবং গ্রাহককে ওয়ালেটে টাকা ফেরত দিয়েছেন? টাকা ফেরত দেওয়ার পরই নিশ্চিত করুন।")) return;
    setError("");
    try {
      const response = await fetch(`/api/admin/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markManualRefunded: true }),
      });
      await readAdminResponse<Record<string, unknown>>(response, "টাকা ফেরতের অবস্থা হালনাগাদ হয়নি।");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "টাকা ফেরতের অবস্থা হালনাগাদ হয়নি।");
    }
  }

  function toggleBookingSelection(id: string, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id];
      return current.filter((selectedId) => selectedId !== id);
    });
  }

  function toggleAllDeletableBookings(checked: boolean) {
    setSelectedIds(checked ? deletableBookings.map((booking) => booking.id) : []);
  }

  async function deleteSelectedBookings() {
    if (!selectedIds.length) return;
    if (!window.confirm(
      `${selectedIds.length}টি নির্বাচিত পরীক্ষামূলক, ব্যর্থ বা ফেরত দেওয়া বুকিং স্থায়ীভাবে মুছে যাবে। পরিশোধিত বা পেমেন্ট-অপেক্ষমাণ বুকিং মুছবে না। চালিয়ে যাবেন?`,
    )) return;
    setDeleting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/bookings/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const data = await readAdminResponse<{ deletedCount: number }>(response, "বুকিং মুছতে পারেনি।");
      setSelectedIds([]);
      setSuccess(`${data.deletedCount}টি বুকিং মুছে ফেলা হয়েছে।`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "বুকিং মুছতে পারেনি।");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="admin-title"><div><h1>বুকিং পরিচালনা</h1><p>অতিথি, পেমেন্ট ও বুকিংয়ের অবস্থা দেখুন। সরবরাহকারীর বুকিং হলে বাইরে থেকে নিশ্চিত করে তারপর বুকিং নিশ্চিত করুন। নেট লাভে এই প্যানেলে নথিভুক্ত INR খরচ বাদ যায়।</p></div><span className="status-pill">ওয়ালেট পেমেন্ট যাচাই</span></div>
      {error && <div className="notice" role="alert" style={{ marginBottom: 15 }}>{error}</div>}
      {success && <div className="notice" role="status" style={{ marginBottom: 15 }}>{success}</div>}
      <div className="admin-card">
        {loading ? <p>বুকিং লোড হচ্ছে…</p> : bookings.length ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
              <span className="hotel-location">
                দেখানো {bookings.length} / মোট {totalBookings} · নির্বাচিত: {selectedIds.length} · একবারে সর্বোচ্চ {MAX_BULK_BOOKING_DELETIONS}টি। পরিশোধিত বা অপেক্ষমাণ বুকিং মুছবে না।
              </span>
              <button
                className="btn btn-outline"
                onClick={() => void deleteSelectedBookings()}
                disabled={!selectedIds.length || deleting}
              >{deleting ? "মুছছে…" : `নির্বাচিতগুলো মুছুন (${selectedIds.length})`}</button>
            </div>
            <div className="table-wrap">
              <table className="booking-table">
                <thead><tr>
                  <th><input
                    type="checkbox"
                    aria-label="মুছতে-যোগ্য সব বুকিং নির্বাচন করুন"
                    checked={allDeletableSelected}
                    onChange={(event) => toggleAllDeletableBookings(event.target.checked)}
                    disabled={!deletableBookings.length || deleting}
                  /></th>
                  <th>রেফারেন্স</th><th>অতিথি</th><th>হোটেল / রুম</th><th>তারিখ / অতিথি</th><th>মোট</th><th>গ্রস / নেট লাভ</th><th>পেমেন্ট</th><th>মাধ্যম / প্রেরকের নম্বর / TrxID</th><th>বুকিং / করণীয়</th>
                </tr></thead>
                <tbody>{bookings.map((booking) => {
                  const canDelete = isBulkDeletablePaymentStatus(booking.paymentStatus);
                  const isManualPayment = ["BKASH", "NAGAD", "ROCKET"].includes(booking.paymentMethod);
                  const isPendingManualPayment =
                    isManualPayment &&
                    booking.paymentStatus === "PENDING" &&
                    booking.bookingStatus === "PENDING";
                  return (
                    <tr key={booking.id}>
                      <td><input
                        type="checkbox"
                        aria-label={`${booking.bookingRef} বুকিং নির্বাচন করুন`}
                        checked={selectedSet.has(booking.id)}
                        onChange={(event) => toggleBookingSelection(booking.id, event.target.checked)}
                        disabled={!canDelete || deleting || (!selectedSet.has(booking.id) && selectedIds.length >= MAX_BULK_BOOKING_DELETIONS)}
                        title={canDelete ? "এই বুকিং মুছতে পারবেন" : "পরিশোধিত বা পেমেন্ট-অপেক্ষমাণ বুকিং মুছতে পারবেন না"}
                      /></td>
                      <td><strong>{booking.bookingRef}</strong><br /><span className="hotel-location">{new Date(booking.createdAt).toLocaleDateString("bn-BD")}</span></td>
                      <td>{booking.guestName || booking.user.name}<br /><span className="hotel-location">{booking.guestPhone ?? booking.user.phone ?? booking.guestEmail ?? booking.user.email ?? "—"}</span></td>
                      <td>{booking.hotel.name}<br /><span className="hotel-location">{booking.room.name} · {booking.hotel.city}{booking.hotel.source !== "custom" ? " · সংরক্ষিত মূল্যতথ্য" : ""}</span></td>
                      <td>{new Date(booking.checkIn).toLocaleDateString("bn-BD")} – {new Date(booking.checkOut).toLocaleDateString("bn-BD")}<br /><span className="hotel-location">{booking.nights} রাত · {booking.guests} জন</span></td>
                      <td>{booking.displayCurrency} {new Intl.NumberFormat("bn-BD").format(booking.displayPrice)}</td>
                      <td>
                        <strong>{booking.displayCurrency} {formatAdminAmount(markupInDisplayCurrency(booking.markupINR, booking.exchangeRate))}</strong>
                        <br /><span className="hotel-location">গ্রস · INR {formatAdminAmount(booking.markupINR)}</span>
                        <br /><span className="hotel-location">নেট · {booking.displayCurrency} {formatAdminAmount(markupInDisplayCurrency(booking.markupINR - booking.operatingCostINR, booking.exchangeRate))}</span>
                      </td>
                      <td><span className={`status-pill ${booking.paymentStatus === "PENDING" ? "pending" : ""}`}>
                        {booking.paymentStatus}
                      </span></td>
                      <td>
                        <span className="hotel-location">
                          {getPaymentMethodLabel(booking.paymentMethod)}
                        </span>
                        {booking.senderNumber && (
                          <><br /><span className="hotel-location">{booking.senderNumber}</span></>
                        )}
                        {booking.transactionId && (
                          <><br /><strong>{booking.transactionId}</strong></>
                        )}
                      </td>
                      <td>
                        <button
                          className="small-btn"
                          aria-label={`${booking.bookingRef} বুকিংয়ের বিস্তারিত দেখুন`}
                          onClick={() => {
                            setOperatingCostDraft(String(booking.operatingCostINR));
                            setViewingBooking(booking);
                          }}
                        >বিস্তারিত দেখুন</button><br />
                        <span className={`status-pill ${booking.bookingStatus === "PENDING" ? "pending" : ""}`}>
                          {booking.bookingStatus}
                        </span>
                        {isPendingManualPayment && (
                          <>
                            <br />
                            <button
                              className="btn btn-primary"
                              style={{ marginTop: 8, padding: "7px 10px", fontSize: 12 }}
                              onClick={() => void verifyManualPayment(booking.id)}
                            >পেমেন্ট যাচাই করুন</button>
                            <div className="field" style={{ marginTop: 8 }}>
                              <label htmlFor={`reject-reason-${booking.id}`}>প্রত্যাখ্যানের কারণ</label>
                              <input
                                id={`reject-reason-${booking.id}`}
                                value={rejectionReasons[booking.id] || ""}
                                onChange={(event) => setRejectionReasons((current) => ({
                                  ...current,
                                  [booking.id]: event.target.value,
                                }))}
                                maxLength={500}
                                required
                              />
                            </div>
                            <button
                              className="btn btn-outline"
                              style={{ marginTop: 8, padding: "7px 10px", fontSize: 12 }}
                              onClick={() => void rejectManualPayment(booking.id)}
                              disabled={!rejectionReasons[booking.id]?.trim()}
                            >প্রত্যাখ্যান / বাতিল</button>
                          </>
                        )}
                        {booking.status === "provider_booking_pending" && (
                          <>
                            <br /><span className="status-pill pending">সরবরাহকারীর বুকিং অপেক্ষমাণ</span><br />
                            <button
                              className="btn btn-primary"
                              style={{ marginTop: 8, padding: "7px 10px", fontSize: 12 }}
                              onClick={() => void confirmProviderBooking(booking.id)}
                            >সরবরাহকারী নিশ্চিত করেছে → বুকিং নিশ্চিত করুন</button><br />
                            <button
                              className="btn btn-outline"
                              style={{ marginTop: 8, padding: "7px 10px", fontSize: 12 }}
                              onClick={() => void markProviderRefunded(booking.id)}
                            >টাকা ফেরত দেওয়া হয়েছে → বাতিল করুন</button>
                          </>
                        )}
                        {booking.status !== "provider_booking_pending" && !isPendingManualPayment &&
                        ["confirmed", "completed", "cancelled"].includes(booking.status) ? (
                          <select className="sort-select" aria-label={`${booking.bookingRef} বুকিংয়ের অবস্থা`} value={booking.status} onChange={(event) => void updateStatus(booking.id, event.target.value)}>
                            <option value="confirmed">নিশ্চিত</option><option value="completed">সম্পন্ন</option><option value="cancelled">বাতিল</option>
                          </select>
                        ) : null}
                        {booking.status !== "provider_booking_pending" &&
                          !isPendingManualPayment &&
                          !["confirmed", "completed", "cancelled"].includes(booking.status) && (
                          <span className="status-pill pending">
                            {getBookingStatusLabel(booking.status)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {nextOffset !== null && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
                <button
                  className="btn btn-outline"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                >{loadingMore ? "লোড হচ্ছে…" : "আরও বুকিং দেখুন"}</button>
              </div>
            )}
          </>
        ) : <div className="empty-state">কোনো বুকিং নেই।</div>}
      </div>
      {viewingBooking && (
        <AdminRecordDetails
          title={`বুকিং ${viewingBooking.bookingRef}`}
          onClose={() => setViewingBooking(null)}
          fields={[
            { label: "বুকিং রেফারেন্স", value: viewingBooking.bookingRef },
            { label: "রেকর্ড আইডি", value: viewingBooking.id },
            { label: "তৈরির সময়", value: formatAdminDate(viewingBooking.createdAt) },
            { label: "বুকিং অবস্থা", value: getBookingStatusLabel(viewingBooking.status) },
            { label: "পেমেন্ট অবস্থা", value: viewingBooking.paymentStatus },
            { label: "বুকিং স্টেটাস", value: viewingBooking.bookingStatus },
            { label: "অতিথির নাম", value: viewingBooking.guestName || viewingBooking.user.name },
            { label: "অতিথির ফোন", value: viewingBooking.guestPhone ?? viewingBooking.user.phone },
            { label: "অতিথির ইমেইল", value: viewingBooking.guestEmail ?? viewingBooking.user.email },
            { label: "ব্যবহারকারী আইডি", value: viewingBooking.userId },
            { label: "হোটেল", value: `${viewingBooking.hotel.name} · ${viewingBooking.hotel.city}` },
            { label: "হোটেল আইডি", value: viewingBooking.hotelId },
            { label: "রুম", value: viewingBooking.room.name },
            { label: "রুম আইডি", value: viewingBooking.roomTypeId },
            { label: "চেক-ইন", value: formatAdminDate(viewingBooking.checkIn) },
            { label: "চেক-আউট", value: formatAdminDate(viewingBooking.checkOut) },
            { label: "রাত / অতিথি", value: `${viewingBooking.nights} রাত · ${viewingBooking.guests} জন` },
            { label: "পেমেন্ট মাধ্যম", value: getPaymentMethodLabel(viewingBooking.paymentMethod) },
            { label: "প্রেরকের নম্বর", value: viewingBooking.senderNumber },
            { label: "TrxID", value: viewingBooking.transactionId },
            { label: "যাচাইয়ের সময়", value: formatAdminDate(viewingBooking.verifiedAt) },
            { label: "যাচাইকারী অ্যাডমিন", value: viewingBooking.paymentVerifiedBy },
            { label: "হোটেল/সরবরাহকারীর মূল মূল্য", value: `INR ${new Intl.NumberFormat("en-IN").format(viewingBooking.basePriceINR)}` },
            { label: "অ্যাডমিন-যোগ করা markup (গ্রস)", value: `INR ${new Intl.NumberFormat("en-IN").format(viewingBooking.markupINR)}` },
            { label: "বুকিংয়ের মুদ্রায় markup", value: `${viewingBooking.displayCurrency} ${formatAdminAmount(markupInDisplayCurrency(viewingBooking.markupINR, viewingBooking.exchangeRate))}` },
            {
              label: "অপারেটিং/পেমেন্ট খরচ (INR)",
              value: (
                <div className="admin-cost-editor">
                  <input
                    aria-label="এই বুকিংয়ের অতিরিক্ত খরচ INR"
                    type="number"
                    min="0"
                    max="10000000"
                    step=".01"
                    value={operatingCostDraft}
                    onChange={(event) => setOperatingCostDraft(event.target.value)}
                  />
                  <button
                    className="small-btn"
                    type="button"
                    onClick={() => void saveOperatingCost()}
                    disabled={savingOperatingCost}
                  >{savingOperatingCost ? "সংরক্ষণ…" : "খরচ সংরক্ষণ"}</button>
                </div>
              ),
            },
            {
              label: "নেট লাভ (গ্রস markup − নথিভুক্ত খরচ)",
              value: `INR ${new Intl.NumberFormat("en-IN").format(viewingBooking.markupINR - viewingBooking.operatingCostINR)} · ${viewingBooking.displayCurrency} ${formatAdminAmount(markupInDisplayCurrency(viewingBooking.markupINR - viewingBooking.operatingCostINR, viewingBooking.exchangeRate))}`,
            },
            {
              label: "লাভের হিসাব",
              value:
                viewingBooking.paymentStatus === "VERIFIED" &&
                ["confirmed", "completed"].includes(viewingBooking.status)
                  ? "গ্রস লাভ নিশ্চিত বুকিংয়ের markup। নেট লাভ থেকে শুধু এখানে নথিভুক্ত খরচ বাদ যায়।"
                  : viewingBooking.status === "cancelled"
                    ? "বাতিল বুকিং—ড্যাশবোর্ডের লাভে গণ্য নয়"
                    : "অনুমানভিত্তিক লাভ—পেমেন্ট যাচাই ও বুকিং নিশ্চিত না হওয়া পর্যন্ত ড্যাশবোর্ডে গণ্য নয়",
            },
            { label: "চূড়ান্ত মূল্য", value: `INR ${new Intl.NumberFormat("en-IN").format(viewingBooking.finalPriceINR)}` },
            { label: "প্রদর্শিত মোট", value: `${viewingBooking.displayCurrency} ${new Intl.NumberFormat("bn-BD").format(viewingBooking.displayPrice)}` },
            { label: "বিনিময় হার", value: `1 INR = ${viewingBooking.exchangeRate} ${viewingBooking.displayCurrency}` },
            { label: "অ্যাডমিন নোট", value: viewingBooking.adminNote },
          ]}
        />
      )}
    </>
  );
}

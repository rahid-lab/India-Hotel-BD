"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Booking, PaymentMethod, PaymentStatus } from "@prisma/client";
import { parseApiResponse } from "@/lib/api-response";

const manualPaymentMethods: PaymentMethod[] = [
  PaymentMethod.BKASH,
  PaymentMethod.NAGAD,
  PaymentMethod.ROCKET,
];

const paymentStatusLabels: Record<PaymentStatus, string> = {
  [PaymentStatus.PENDING]: "পেমেন্ট যাচাইয়ের অপেক্ষায়",
  [PaymentStatus.VERIFIED]: "পেমেন্ট যাচাইকৃত",
  [PaymentStatus.REJECTED]: "পেমেন্ট প্রত্যাখ্যাত",
  [PaymentStatus.DEMO]: "পরীক্ষামূলক পেমেন্ট",
  [PaymentStatus.FAILED]: "পেমেন্ট ব্যর্থ",
  [PaymentStatus.SANDBOX_PAID]: "পরীক্ষামূলক পেমেন্ট সম্পন্ন",
  [PaymentStatus.REFUNDED]: "টাকা ফেরত দেওয়া হয়েছে",
};

type DashboardBooking = Pick<Booking, "id" | "bookingRef" | "checkIn" | "checkOut" | "guests" | "nights" | "status" | "paymentStatus" | "paymentMethod" | "displayPrice" | "displayCurrency"> & {
  hotel: { name: string; city: string; image: string };
  room: { name: string };
};
type DashboardData = {
  user: { name: string; phone: string | null; email: string | null };
  bookings: DashboardBooking[];
};

function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat("bn-BD", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export function DashboardContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [paymentPollDeadline] = useState(() => Date.now() + 5 * 60 * 1000);
  const bookingRef = params.get("booking");
  const paymentResult = params.get("payment");

  const fetchDashboard = useCallback(async () => {
    const response = await fetch("/api/me/bookings", { cache: "no-store" });
    if (response.status === 401) {
      router.replace("/login?next=%2Fdashboard");
      return null;
    }
    const json = await parseApiResponse<{
      user?: DashboardData["user"];
      bookings?: DashboardBooking[];
      error?: string;
    }>(
      response,
      "ড্যাশবোর্ডের সার্ভার উত্তর বোঝা যায়নি।",
    );
    if (!response.ok) throw new Error(json.error || "ড্যাশবোর্ড লোড হয়নি।");
    if (!json.user || !Array.isArray(json.bookings)) {
      throw new Error("ড্যাশবোর্ডের তথ্য সঠিক নয়।");
    }
    return { user: json.user, bookings: json.bookings };
  }, [router]);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((json) => { if (active && json) setData(json); })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "ড্যাশবোর্ড লোড হয়নি।");
      });
    return () => { active = false; };
  }, [fetchDashboard]);

  const hasPendingManualBooking = Boolean(data?.bookings.some((booking) =>
    manualPaymentMethods.includes(booking.paymentMethod) &&
    ((booking.paymentStatus === PaymentStatus.PENDING && booking.status === "pending_payment") ||
      booking.status === "provider_booking_pending"),
  ));
  useEffect(() => {
    if (!hasPendingManualBooking) return;
    let active = true;
    const interval = window.setInterval(() => {
      if (Date.now() >= paymentPollDeadline) {
        window.clearInterval(interval);
        return;
      }
      fetchDashboard()
        .then((json) => {
          if (active && json) {
            setData(json);
            setRefreshError("");
          }
        })
        .catch((caught: unknown) => {
          if (active) setRefreshError(caught instanceof Error ? caught.message : "পেমেন্টের অবস্থা হালনাগাদ হয়নি।");
        });
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [fetchDashboard, hasPendingManualBooking, paymentPollDeadline]);

  async function refreshPaymentStatus() {
    setRefreshing(true);
    setRefreshError("");
    try {
      const freshData = await fetchDashboard();
      if (freshData) setData(freshData);
    } catch (caught) {
      setRefreshError(caught instanceof Error ? caught.message : "পেমেন্টের অবস্থা হালনাগাদ হয়নি।");
    } finally {
      setRefreshing(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }

  if (error) return <div className="container empty-state" style={{ margin: "45px auto" }}>{error}</div>;
  if (!data) return <div className="container loading-box">আপনার বুকিং লোড হচ্ছে…</div>;
  const completed = data.bookings.filter((booking) => booking.status === "completed").length;
  const totalSpent = data.bookings
    .filter((booking) => booking.paymentStatus === PaymentStatus.VERIFIED)
    .reduce((sum, booking) => sum + Number(booking.displayPrice), 0);

  return (
    <div className="container" style={{ paddingBottom: 76 }}>
      <div className="dashboard-heading">
        <div><h1>আমার ড্যাশবোর্ড</h1><p>আপনার ভ্রমণ ও বুকিং এক নজরে পরিচালনা করুন।</p></div>
        <button className="btn btn-outline" onClick={logout} disabled={loggingOut}>{loggingOut ? "লগআউট…" : "লগআউট"}</button>
      </div>
      {paymentResult === "sslcommerz_sandbox_success" && (
        <div className="notice" style={{ marginBottom: 18 }}>
          পরীক্ষামূলক পেমেন্ট যাচাই হয়েছে, তবে হোটেল বুকিং নিশ্চিত হয়নি এবং বাস্তব টাকা নেওয়া হয়নি। রেফারেন্স: <strong>{bookingRef}</strong>
        </div>
      )}
      {paymentResult === "sslcommerz_fail" || paymentResult === "sslcommerz_cancel" ||
      paymentResult === "sslcommerz_sandbox_failed" ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          পরীক্ষামূলক পেমেন্ট সম্পন্ন হয়নি। বুকিং রেফারেন্স: <strong>{bookingRef || "—"}</strong>
        </div>
      ) : null}
      {paymentResult === "demo" && bookingRef && (
        <div className="notice" style={{ marginBottom: 18 }}>
          এটি স্থানীয় পরীক্ষামূলক বুকিং; কোনো টাকা নেওয়া বা হোটেল বুকিং করা হয়নি। রেফারেন্স: <strong>{bookingRef}</strong>
        </div>
      )}
      {paymentResult === "demo_snapshot" && bookingRef && (
        <div className="notice" style={{ marginBottom: 18 }}>
          পরীক্ষামূলক পেমেন্টের অনুকরণ সম্পন্ন হয়েছে; কোনো বাস্তব পেমেন্ট বা হোটেল বুকিং হয়নি। রেফারেন্স: <strong>{bookingRef}</strong>
        </div>
      )}
      {paymentResult === "mfs_pending" && bookingRef && (
        <div className="notice" style={{ marginBottom: 18 }}>
          ওয়ালেট লেনদেনের TrxID জমা হয়েছে। অ্যাডমিন সাধারণত ৫ মিনিটের মধ্যে লেনদেনের বিবরণ মিলিয়ে পেমেন্ট যাচাই করবেন। এই পাতা নিজে অবস্থা হালনাগাদ করবে; যাচাইকৃত হলে নিচে রসিদ ডাউনলোডের বোতাম দেখাবে। একই টাকা আবার পাঠাবেন না। রেফারেন্স: <strong>{bookingRef}</strong>
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-outline" onClick={() => void refreshPaymentStatus()} disabled={refreshing}>
              {refreshing ? "অবস্থা দেখা হচ্ছে…" : "পেমেন্টের অবস্থা দেখুন"}
            </button>
            {refreshError && <p role="alert">{refreshError}</p>}
          </div>
        </div>
      )}
      {paymentResult === "mfs_provider_pending" && bookingRef && (
        <div className="notice" style={{ marginBottom: 18 }}>
          আপনার বুকিংয়ের অনুরোধ জমা হয়েছে। সর্বশেষ অবস্থা ড্যাশবোর্ডে দেখুন। রেফারেন্স: <strong>{bookingRef}</strong>
        </div>
      )}
      <section className="profile-card">
        <div className="profile-main">
          <div className="avatar">{data.user.name.slice(0, 1).toUpperCase()}</div>
          <div><h2>{data.user.name}</h2><p>{data.user.phone ?? data.user.email ?? "যোগাযোগের তথ্য নেই"}</p></div>
        </div>
        <div className="profile-card-actions">
          <Link className="btn btn-outline" href="/profile">প্রোফাইল সম্পাদনা</Link>
        </div>
      </section>
      <section className="stat-grid">
        <div className="stat-card"><span>মোট বুকিং</span><strong>{data.bookings.length}</strong></div>
        <div className="stat-card"><span>সম্পন্ন ভ্রমণ</span><strong>{completed}</strong></div>
        <div className="stat-card"><span>আনুমানিক খরচ</span><strong>৳ {new Intl.NumberFormat("bn-BD").format(totalSpent)}</strong></div>
      </section>
      <div className="section-heading" id="booking-history"><div><span className="kicker">আপনার যাত্রা</span><h2>বুকিং ইতিহাস</h2></div><Link className="btn btn-primary" href="/hotels">আরও হোটেল খুঁজুন</Link></div>
      {!data.bookings.length ? (
        <div className="empty-state"><h2>এখনো কোনো বুকিং নেই</h2><p>আপনার পরের ভ্রমণের জন্য হোটেল খুঁজে নিন।</p></div>
      ) : (
        <div className="table-wrap">
          <table className="booking-table">
            <thead><tr><th>রেফারেন্স</th><th>হোটেল</th><th>তারিখ</th><th>রুম / অতিথি</th><th>মোট</th><th>স্ট্যাটাস</th></tr></thead>
            <tbody>{data.bookings.map((booking) => (
              <tr key={booking.id}>
                <td><strong>{booking.bookingRef}</strong><br /><span className="hotel-location">
                  {paymentStatusLabels[booking.paymentStatus]}
                </span></td>
                <td>{booking.hotel.name}<br /><span className="hotel-location">{booking.hotel.city}</span></td>
                <td>{formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}<br /><span className="hotel-location">{booking.nights} রাত</span></td>
                <td>{booking.room.name}<br /><span className="hotel-location">{booking.guests} জন</span></td>
                <td>{booking.displayCurrency} {new Intl.NumberFormat("bn-BD").format(Number(booking.displayPrice))}</td>
                <td>
                  <span className={`status-pill ${booking.status === "provider_booking_pending" ? "pending" : booking.status}`}>
                    {booking.status === "confirmed" ? "নিশ্চিত" :
                      booking.status === "completed" ? "সম্পন্ন" :
                        booking.status === "cancelled" ? "বাতিল" :
                          booking.status === "provider_booking_pending" ? "অনুরোধ প্রক্রিয়াধীন" :
                          booking.status === "pending_payment" ? "পেমেন্ট অপেক্ষায়" :
                            booking.status === "payment_failed" ? "পেমেন্ট ব্যর্থ" :
                              booking.status === "sandbox_complete" ? "পরীক্ষামূলক পেমেন্ট · হোটেল বুকিং নয়" : booking.status}
                  </span>
                  {manualPaymentMethods.includes(booking.paymentMethod) &&
                    (booking.paymentStatus === PaymentStatus.PENDING || booking.status === "provider_booking_pending") && (
                      <>
                        <br />
                        <button
                          className="btn btn-outline"
                          style={{ marginTop: 8, padding: "6px 9px", fontSize: 12 }}
                          onClick={() => void refreshPaymentStatus()}
                          disabled={refreshing}
                        >
                          {refreshing ? "অবস্থা দেখা হচ্ছে…" : "পেমেন্টের অবস্থা দেখুন"}
                        </button>
                      </>
                    )}
                  {refreshError &&
                    manualPaymentMethods.includes(booking.paymentMethod) &&
                    (booking.paymentStatus === PaymentStatus.PENDING || booking.status === "provider_booking_pending") && (
                      <p className="error-text" role="alert">{refreshError}</p>
                    )}
                  {booking.status === "confirmed" && (
                    <>
                      <br />
                      <a
                        href={`/api/bookings/${encodeURIComponent(booking.id)}/receipt`}
                        download
                        className="inline-flex items-center gap-1 text-sm bg-blue-50 text-blue-700 px-3 py-1 rounded-md hover:bg-blue-100 transition-colors mt-2"
                      >
                        📥 রিসিট ডাউনলোড
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

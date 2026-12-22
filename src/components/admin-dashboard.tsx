"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readAdminResponse } from "@/lib/admin-response";
import { markupInDisplayCurrency } from "@/lib/admin-financials";

type AdminStats = {
  bookings: Array<{
    id: string;
    bookingRef: string;
    createdAt: string;
    status: string;
    displayPrice: number;
    displayCurrency: string;
    markupINR: number;
    operatingCostINR: number;
    exchangeRate: number;
    user: { name: string };
    hotel: { name: string };
  }>;
  bookingCount: number;
  totalBookings: number;
  revenue: number;
  hotelCount: number;
  userCount: number;
  verifiedBookingCount: number;
  grossMarkupINR: number;
  grossMarkupBDT: number;
  operatingCostINR: number;
  netProfitINR: number;
  netProfitBDT: number;
  bdtMarkupBookingCount: number;
  hotelMarkup: Array<{
    hotelId: string;
    hotelName: string;
    bookingCount: number;
    bdtBookingCount: number;
    markupINR: number;
    markupBDT: number;
    operatingCostINR: number;
    netProfitINR: number;
    netProfitBDT: number;
  }>;
};

const formatAdminAmount = (amount: number) =>
  new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(amount);

function getBookingStatusLabel(status: string) {
  const labels: Record<string, string> = {
    confirmed: "নিশ্চিত",
    completed: "সম্পন্ন",
    cancelled: "বাতিল",
    provider_booking_pending: "সরবরাহকারীর নিশ্চয়তার অপেক্ষায়",
    pending_payment: "পেমেন্ট অপেক্ষায়",
    payment_failed: "পেমেন্ট ব্যর্থ",
    sandbox_complete: "পরীক্ষামূলক পেমেন্ট · বুকিং নয়",
  };
  return labels[status] ?? status;
}

export function AdminDashboard() {
  const [data, setData] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const isProduction = process.env.NODE_ENV === "production";

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/bookings?limit=6&includeStats=true").then((response) =>
        readAdminResponse<{
          bookings: AdminStats["bookings"];
          stats: Pick<
            AdminStats,
            | "bookingCount"
            | "totalBookings"
            | "revenue"
            | "verifiedBookingCount"
            | "grossMarkupINR"
            | "grossMarkupBDT"
            | "operatingCostINR"
            | "netProfitINR"
            | "netProfitBDT"
            | "bdtMarkupBookingCount"
            | "hotelMarkup"
          >;
        }>(response, "বুকিং লোড হয়নি।"),
      ),
      fetch("/api/admin/hotels").then((response) =>
        readAdminResponse<{ hotels: unknown[] }>(response, "হোটেল লোড হয়নি।"),
      ),
      fetch("/api/admin/users").then((response) =>
        readAdminResponse<{ users: unknown[] }>(response, "ব্যবহারকারীর তথ্য লোড হয়নি।"),
      ),
    ]).then(([bookingData, hotelData, userData]) => {
      setData({
        bookings: bookingData.bookings,
        ...bookingData.stats,
        hotelCount: hotelData.hotels.length,
        userCount: userData.users.length,
      });
    }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "ড্যাশবোর্ড ডেটা লোড হয়নি।"));
  }, []);

  return (
    <>
      <div className="admin-title">
        <div><h1>ড্যাশবোর্ড</h1><p>India Hotel BD-এর বুকিং ও কার্যক্রম এক নজরে।</p></div>
        <span className="status-pill">{isProduction ? "লাইভ ম্যানুয়াল পেমেন্ট" : "পরীক্ষামূলক মোড"}</span>
      </div>
      {error && <div className="notice" role="alert">{error}</div>}
      {!data ? <div className="admin-card">{error ? "ড্যাশবোর্ডের তথ্য পাওয়া যায়নি।" : "ডেটা লোড হচ্ছে…"}</div> : (
        <>
          <div className="admin-stats">
            <div className="admin-stat"><span>আজকের বুকিং</span><strong>{data.bookingCount}</strong></div>
            <div className="admin-stat"><span>মোট বুকিং</span><strong>{data.totalBookings}</strong></div>
            <div className="admin-stat"><span>হোটেল</span><strong>{data.hotelCount}</strong></div>
            <div className="admin-stat"><span>ব্যবহারকারী</span><strong>{data.userCount}</strong></div>
            <div className="admin-stat">
              <span>গ্রস লাভ · BDT বুকিং: {formatAdminAmount(data.bdtMarkupBookingCount)}টি</span>
              <strong>৳ {formatAdminAmount(data.grossMarkupBDT)}</strong>
            </div>
            <div className="admin-stat">
              <span>নেট লাভ · যাচাইকৃত BDT বুকিং</span>
              <strong>৳ {formatAdminAmount(data.netProfitBDT)}</strong>
            </div>
          </div>
          <div className="admin-card">
            <div className="admin-title" style={{ marginBottom: 15 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>সাম্প্রতিক বুকিং</h2>
                <p style={{ marginTop: 5 }}>
                  বাতিল নয় এমন বুকিংয়ের মোট মূল্য: ৳ {formatAdminAmount(data.revenue)}
                  {" · "}গ্রস লাভ: INR {formatAdminAmount(data.grossMarkupINR)}
                  {" · "}নথিভুক্ত খরচ: INR {formatAdminAmount(data.operatingCostINR)}
                  {" · "}নেট লাভ: INR {formatAdminAmount(data.netProfitINR)}
                  {" ("}{formatAdminAmount(data.verifiedBookingCount)}টি পেমেন্ট-যাচাইকৃত নিশ্চিত/সম্পন্ন বুকিং)
                </p>
              </div>
              <Link className="btn btn-outline" href="/admin/bookings">সব বুকিং</Link>
            </div>
            {!data.bookings.length ? <div className="empty-state">এখনো কোনো বুকিং নেই।</div> : (
              <div className="table-wrap">
                <table className="booking-table">
                  <thead><tr><th>রেফারেন্স</th><th>অতিথি</th><th>হোটেল</th><th>মোট</th><th>গ্রস / নেট লাভ</th><th>স্ট্যাটাস</th></tr></thead>
                  <tbody>{data.bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td><strong>{booking.bookingRef}</strong></td>
                      <td>{booking.user.name}</td>
                      <td>{booking.hotel.name}</td>
                      <td>{booking.displayCurrency} {new Intl.NumberFormat("bn-BD").format(booking.displayPrice)}</td>
                      <td>
                        <strong>{booking.displayCurrency} {formatAdminAmount(markupInDisplayCurrency(booking.markupINR, booking.exchangeRate))}</strong>
                        <br /><span className="hotel-location">গ্রস</span>
                        <br /><span className="hotel-location">{booking.displayCurrency} {formatAdminAmount(markupInDisplayCurrency(booking.markupINR - booking.operatingCostINR, booking.exchangeRate))} নেট</span>
                      </td>
                      <td><span className={`status-pill ${booking.status}`}>{getBookingStatusLabel(booking.status)}</span></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
          <div className="admin-card admin-section">
            <div className="admin-title">
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>হোটেলভিত্তিক লাভ</h2>
                <p style={{ marginTop: 5 }}>
                  শুধু পেমেন্ট-যাচাইকৃত নিশ্চিত/সম্পন্ন বুকিং। নেট লাভ = গ্রস markup − অ্যাডমিন-নথিভুক্ত খরচ; BDT মোট শুধু BDT বুকিংয়ের।
                </p>
              </div>
              <Link className="btn btn-outline" href="/admin/inventory">রুম ইনভেন্টরি</Link>
            </div>
            {!data.hotelMarkup.length ? (
              <div className="empty-state">এখনো নিশ্চিত পেমেন্টসহ কোনো লাভ নেই।</div>
            ) : (
              <div className="table-wrap">
                <table className="booking-table">
                  <thead><tr><th>হোটেল</th><th>যাচাইকৃত বুকিং</th><th>BDT বুকিং</th><th>গ্রস লাভ (INR)</th><th>গ্রস লাভ (BDT)</th><th>নথিভুক্ত খরচ (INR)</th><th>নেট লাভ (INR)</th><th>নেট লাভ (BDT)</th></tr></thead>
                  <tbody>{data.hotelMarkup.map((hotel) => (
                    <tr key={hotel.hotelId}>
                      <td>{hotel.hotelName}</td>
                      <td>{formatAdminAmount(hotel.bookingCount)}</td>
                      <td>{formatAdminAmount(hotel.bdtBookingCount)}</td>
                      <td>INR {formatAdminAmount(hotel.markupINR)}</td>
                      <td>৳ {formatAdminAmount(hotel.markupBDT)}</td>
                      <td>INR {formatAdminAmount(hotel.operatingCostINR)}</td>
                      <td>INR {formatAdminAmount(hotel.netProfitINR)}</td>
                      <td>৳ {formatAdminAmount(hotel.netProfitBDT)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

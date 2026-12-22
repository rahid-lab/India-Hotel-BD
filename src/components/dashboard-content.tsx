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
  hotel: { name: string; city: string; image: string; source: string };
  room: { name: string };
};
type DashboardData = {
  user: { name: string; phone: string | null; email: string | null };
  bookings: DashboardBooking[];
};

function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

const bookingStatusPresentation: Record<string, { label: string; tone: string }> = {
  confirmed: { label: "নিশ্চিত", tone: "confirmed" },
  completed: { label: "সম্পন্ন", tone: "completed" },
  pending: { label: "অপেক্ষমাণ", tone: "pending" },
  cancelled: { label: "বাতিল", tone: "cancelled" },
  canceled: { label: "বাতিল", tone: "cancelled" },
  pending_payment: { label: "পেমেন্ট অপেক্ষায়", tone: "pending" },
  provider_booking_pending: { label: "অনুরোধ প্রক্রিয়াধীন", tone: "pending" },
  payment_failed: { label: "পেমেন্ট ব্যর্থ", tone: "cancelled" },
  failed: { label: "ব্যর্থ", tone: "cancelled" },
  sandbox_complete: { label: "পরীক্ষামূলক পেমেন্ট · হোটেল বুকিং নয়", tone: "neutral" },
};

function getBookingStatus(status: string) {
  const normalizedStatus = status.trim().toLowerCase();
  return bookingStatusPresentation[normalizedStatus] ?? {
    label: normalizedStatus.replaceAll("_", " ") || "অবস্থা অজানা",
    tone: "neutral",
  };
}

function getBookingSourceLabel(source: string) {
  if (source === "custom") return "নিজস্ব রেট";
  if (source === "api") return "StayingAPI rate";
  if (source.startsWith("StayAPI:")) return `${source.slice("StayAPI:".length).trim()} rate`;
  return source || "রেটের তথ্য নেই";
}

type BookingHistoryRowProps = {
  booking: DashboardBooking;
  downloading: boolean;
  refreshing: boolean;
  refreshError: string;
  onDownloadReceipt: (booking: DashboardBooking) => void;
  onRefreshPaymentStatus: () => void;
};

function BookingHistoryRow({
  booking,
  downloading,
  refreshing,
  refreshError,
  onDownloadReceipt,
  onRefreshPaymentStatus,
}: BookingHistoryRowProps) {
  const normalizedStatus = booking.status.trim().toLowerCase();
  const status = getBookingStatus(normalizedStatus);
  const canDownloadReceipt =
    (normalizedStatus === "confirmed" || normalizedStatus === "completed") &&
    booking.paymentStatus === PaymentStatus.VERIFIED;
  const canRefreshPaymentStatus =
    manualPaymentMethods.includes(booking.paymentMethod) &&
    (booking.paymentStatus === PaymentStatus.PENDING ||
      normalizedStatus === "provider_booking_pending");
  const reference = booking.bookingRef.startsWith("#")
    ? booking.bookingRef
    : `#${booking.bookingRef}`;
  const formattedAmount = new Intl.NumberFormat("bn-BD", {
    maximumFractionDigits: 2,
  }).format(Number(booking.displayPrice));
  const nights = new Intl.NumberFormat("bn-BD").format(booking.nights);
  const guests = new Intl.NumberFormat("bn-BD").format(booking.guests);
  const sourceAndRoom = `${getBookingSourceLabel(booking.hotel.source)} · ${booking.room.name}`;
  const receiptButton = canDownloadReceipt ? (
    <button
      type="button"
      onClick={() => onDownloadReceipt(booking)}
      disabled={downloading}
      className="btn btn-outline booking-receipt-button"
    >
      {downloading ? "রিসিট তৈরি হচ্ছে…" : "📥 রিসিট ডাউনলোড"}
    </button>
  ) : null;
  const paymentStatusButton = canRefreshPaymentStatus ? (
    <div className="booking-payment-action">
      <button
        type="button"
        onClick={onRefreshPaymentStatus}
        disabled={refreshing}
        className="btn btn-outline booking-receipt-button"
      >
        {refreshing ? "অবস্থা দেখা হচ্ছে…" : "পেমেন্টের অবস্থা দেখুন"}
      </button>
      {refreshError && <p className="error-text" role="alert">{refreshError}</p>}
    </div>
  ) : null;
  const bookingActions = receiptButton || paymentStatusButton;

  return (
    <tr className="booking-history-row">
      <td className="booking-desktop-cell">
        <strong className="booking-reference">{reference}</strong>
        <span className="booking-cell-subtitle">{paymentStatusLabels[booking.paymentStatus]}</span>
      </td>
      <td className="booking-desktop-cell">
        <strong className="booking-hotel-name">{booking.hotel.name}</strong>
        <span className="booking-cell-subtitle">{booking.hotel.city}</span>
      </td>
      <td className="booking-desktop-cell">
        <span className="booking-date-range">{formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}</span>
        <span className="booking-cell-subtitle">{nights} রাত</span>
      </td>
      <td className="booking-desktop-cell">
        <span className="booking-room-source">{sourceAndRoom}</span>
        <span className="booking-cell-subtitle">{guests} জন</span>
      </td>
      <td className="booking-desktop-cell">
        <strong className="booking-total">{booking.displayCurrency} {formattedAmount}</strong>
      </td>
      <td className="booking-desktop-cell">
        <span className={`booking-status-badge booking-status-${status.tone}`}>{status.label}</span>
        {bookingActions}
      </td>
      <td className="booking-mobile-cell" colSpan={6}>
        <article className="booking-history-card">
          <div className="booking-card-header">
            <div className="booking-card-reference">
              <strong className="booking-reference">{reference}</strong>
              <span className="booking-cell-subtitle">{paymentStatusLabels[booking.paymentStatus]}</span>
            </div>
            <span className={`booking-status-badge booking-status-${status.tone}`}>{status.label}</span>
          </div>
          <div className="booking-card-hotel">
            <strong className="booking-hotel-name">{booking.hotel.name}</strong>
            <span className="booking-cell-subtitle">{booking.hotel.city}</span>
          </div>
          <div className="booking-stay-grid">
            <div className="booking-stay-detail">
              <span>চেক-ইন</span>
              <strong>{formatDate(booking.checkIn)}</strong>
            </div>
            <div className="booking-stay-detail">
              <span>চেক-আউট</span>
              <strong>{formatDate(booking.checkOut)}</strong>
            </div>
            <div className="booking-stay-detail">
              <span>মোট রাত</span>
              <strong>{nights} রাত</strong>
            </div>
            <div className="booking-stay-detail">
              <span>রুম / অতিথি</span>
              <strong>{sourceAndRoom} · {guests} জন</strong>
            </div>
          </div>
          <div className="booking-card-footer">
            <strong className="booking-total">{booking.displayCurrency} {formattedAmount}</strong>
            {bookingActions}
          </div>
        </article>
      </td>
    </tr>
  );
}

export function DashboardContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState("");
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

  async function downloadReceipt(booking: DashboardBooking) {
    setDownloadingReceiptId(booking.id);
    setReceiptError("");
    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(booking.id)}/receipt`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const result = await parseApiResponse<{ error?: string }>(
          response,
          "রিসিট ডাউনলোড করা যায়নি।",
        );
        throw new Error(result.error || "রিসিট ডাউনলোড করা যায়নি।");
      }
      if (!response.headers.get("content-type")?.toLowerCase().includes("application/pdf")) {
        throw new Error("সার্ভার PDF রিসিট পাঠায়নি। পরে আবার চেষ্টা করুন।");
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `receipt-${booking.bookingRef.replace(/[^A-Z0-9_-]/gi, "_")}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      setReceiptError(caught instanceof Error ? caught.message : "রিসিট ডাউনলোড করা যায়নি।");
    } finally {
      setDownloadingReceiptId(null);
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
    <div className="container dashboard-page" style={{ paddingBottom: 76 }}>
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
      {receiptError && <div className="notice" role="alert" style={{ marginBottom: 18 }}>{receiptError}</div>}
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
      <div className="section-heading dashboard-bookings-heading" id="booking-history">
        <div>
          <span className="kicker">আপনার যাত্রা</span>
          <h2>বুকিং ইতিহাস</h2>
        </div>
        <Link className="btn btn-primary dashboard-find-hotels" href="/hotels">আরও হোটেল খুঁজুন</Link>
      </div>
      {!data.bookings.length ? (
        <div className="empty-state dashboard-bookings-empty">
          <h2>কোনো বুকিং পাওয়া যায়নি</h2>
          <p>আপনার পরের ভ্রমণের জন্য হোটেল খুঁজে নিন।</p>
        </div>
      ) : (
        <div className="table-wrap dashboard-bookings-wrap">
          <table className="booking-table dashboard-bookings-table">
            <thead><tr><th>রেফারেন্স</th><th>হোটেল</th><th>তারিখ</th><th>রুম / অতিথি</th><th>মোট</th><th>স্ট্যাটাস</th></tr></thead>
            <tbody>
              {data.bookings.map((booking) => (
                <BookingHistoryRow
                  key={booking.id}
                  booking={booking}
                  downloading={downloadingReceiptId === booking.id}
                  refreshing={refreshing}
                  refreshError={refreshError}
                  onDownloadReceipt={(selectedBooking) => void downloadReceipt(selectedBooking)}
                  onRefreshPaymentStatus={() => void refreshPaymentStatus()}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

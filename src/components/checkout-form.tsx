"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Hotel } from "@/components/hotel-card";
import { useCurrency } from "@/components/currency-provider";
import type { ManualPaymentMethod, PaymentMethodInfo } from "@/lib/payment-config";
import { createManualBooking } from "@/app/actions/manual-bookings";
import { BrandIcon } from "@/components/brand-icon";

type BookingProfile = { name: string; phone: string | null; email: string | null };
type ManualMfsQuote = { displayPrice: number; nights: number };
const manualPaymentMethodByProvider: Record<"bkash" | "nagad" | "rocket", ManualPaymentMethod> = {
  bkash: "BKASH",
  nagad: "NAGAD",
  rocket: "ROCKET",
};

type CheckoutFormProps = {
  demoPaymentEnabled: boolean;
  sandboxPaymentEnabled: boolean;
  manualMfsEnabled: boolean;
  mfsPaymentMethods?: Record<ManualPaymentMethod, PaymentMethodInfo>;
  manualMfsSetupMessage?: string;
};

const mfsProviders = [
  { id: "bkash", label: "bKash" },
  { id: "nagad", label: "Nagad" },
  { id: "rocket", label: "Rocket" },
] as const;

export function CheckoutForm({
  demoPaymentEnabled,
  sandboxPaymentEnabled,
  manualMfsEnabled,
  mfsPaymentMethods,
  manualMfsSetupMessage,
}: CheckoutFormProps) {
  const params = useSearchParams();
  const router = useRouter();
  const { currency, formatPrice, rateStatus } = useCurrency();
  const slug = params.get("hotel") || "";
  const roomId = params.get("room") || "";
  const checkIn = params.get("checkIn") || "";
  const checkOut = params.get("checkOut") || "";
  const guests = Number(params.get("guests") || 2);
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [profile, setProfile] = useState<BookingProfile | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [mfsProvider, setMfsProvider] = useState<"bkash" | "nagad" | "rocket">("bkash");
  const [transactionId, setTransactionId] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [providerRequestAccepted, setProviderRequestAccepted] = useState(false);
  const [mfsQuoteResult, setMfsQuoteResult] = useState<{
    key: string;
    quote?: ManualMfsQuote;
    error?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/hotels/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("হোটেলের তথ্য পাওয়া যায়নি।");
        const data = await response.json();
        setHotel(data.hotel as Hotel);
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "হোটেল লোড হয়নি।"));
    fetch("/api/me/bookings")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setProfile(data.user);
        setGuestName(data.user.name);
        setGuestPhone(data.user.phone || "");
      })
      .catch(() => undefined);
  }, [slug]);

  const room = hotel?.rooms.find((item) => item.id === roomId);
  const isProviderSnapshot = Boolean(hotel && hotel.source !== "custom" && hotel.source !== "demo");
  const isManualMfsFlow =
    manualMfsEnabled && (hotel?.source === "custom" || isProviderSnapshot);
  const isProviderManualFlow = isManualMfsFlow && isProviderSnapshot;
  const quoteHotelId = hotel?.id;
  const quoteRequestKey =
    isManualMfsFlow && quoteHotelId && roomId && checkIn && checkOut
      ? JSON.stringify([quoteHotelId, roomId, checkIn, checkOut])
      : "";
  useEffect(() => {
    if (!quoteRequestKey || !quoteHotelId) return;
    const key = quoteRequestKey;
    const controller = new AbortController();
    fetch("/api/bookings/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotelId: quoteHotelId, roomId, checkIn, checkOut }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "BDT price quote পাওয়া যায়নি।");
        if (
          typeof data.displayPrice !== "number" ||
          !Number.isFinite(data.displayPrice) ||
          data.displayPrice <= 0 ||
          typeof data.nights !== "number" ||
          !Number.isInteger(data.nights) ||
          data.nights < 1
        ) {
          throw new Error("BDT price quote সঠিক নয়।");
        }
        setMfsQuoteResult({ key, quote: { displayPrice: data.displayPrice, nights: data.nights } });
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setMfsQuoteResult({
            key,
            error: caught instanceof Error ? caught.message : "BDT মূল্যের তথ্য পাওয়া যায়নি।",
          });
        }
      });
    return () => controller.abort();
  }, [quoteRequestKey, quoteHotelId, roomId, checkIn, checkOut]);

  const currentQuoteResult =
    mfsQuoteResult?.key === quoteRequestKey ? mfsQuoteResult : null;
  const mfsQuote = currentQuoteResult?.quote ?? null;
  const mfsQuoteState = !quoteRequestKey
    ? "idle"
    : !currentQuoteResult
      ? "loading"
      : currentQuoteResult.error
        ? "error"
        : "ready";

  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0;
    return Math.max(0, Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000));
  }, [checkIn, checkOut]);
  const totalINR = (room?.basePriceINR || 0) * nights;
  const canTestSnapshot = demoPaymentEnabled || sandboxPaymentEnabled;
  const checkoutUnavailable =
    !isManualMfsFlow && !demoPaymentEnabled && !sandboxPaymentEnabled;
  const checkoutMode = isManualMfsFlow
    ? "ওয়ালেট পেমেন্ট"
    : demoPaymentEnabled
      ? "পরীক্ষামূলক পেমেন্ট"
      : sandboxPaymentEnabled
        ? "পরীক্ষামূলক পেমেন্ট"
        : "ওয়ালেট পেমেন্ট";
  const selectedReceiverNumber =
    mfsPaymentMethods?.[mfsProvider.toUpperCase() as ManualPaymentMethod]?.receivingNumber;
  const selectedPaymentMethod =
    mfsPaymentMethods?.[mfsProvider.toUpperCase() as ManualPaymentMethod];

  function formatCheckoutPrice(amount: number) {
    if (demoPaymentEnabled || rateStatus !== "ready") {
      return `₹ ${new Intl.NumberFormat("en-IN").format(amount)}`;
    }
    return formatPrice(amount);
  }

  function formatBdt(amount: number) {
    return `৳ ${new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(amount)}`;
  }

  async function placeBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!profile) {
      const next = `/checkout?${params.toString()}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (!hotel || !room || nights < 1) {
      setError("হোটেল, রুম অথবা তারিখ যাচাই করুন।");
      return;
    }
    if (hotel.source !== "custom" && !canTestSnapshot && !isManualMfsFlow) {
      setError("সংরক্ষিত হোটেল-তথ্যের জন্য পরীক্ষামূলক পেমেন্ট চালু থাকতে হবে। এতে হোটেল বুকিং নিশ্চিত হবে না।");
      return;
    }
    if (isProviderManualFlow && !providerRequestAccepted) {
      setError("হোটেল সরবরাহকারীর কাছে বুকিং অনুরোধ ও টাকা ফেরতের শর্তটি মেনে নিন।");
      return;
    }
    if (isManualMfsFlow && (!mfsQuote || rateStatus !== "ready" || !guestPhone.trim() || !transactionId.trim() || !payerPhone.trim())) {
      setError("অতিথির ফোন, সঠিক BDT পরিমাণ, ওয়ালেট নম্বর এবং TrxID দিন।");
      return;
    }
    if (hotel.source === "custom" && !demoPaymentEnabled && !sandboxPaymentEnabled && !isManualMfsFlow) {
      setError("এখন কোনো পেমেন্ট পদ্ধতি প্রস্তুত নেই।");
      return;
    }
    setBusy(true);
    try {
      if (isManualMfsFlow) {
        const result = await createManualBooking({
          hotelId: hotel.id,
          roomId: room.id,
          checkIn,
          checkOut,
          guests,
          guestName,
          guestPhone: guestPhone.trim(),
          ...(profile.email ? { guestEmail: profile.email } : {}),
          paymentMethod: manualPaymentMethodByProvider[mfsProvider],
          senderNumber: payerPhone.trim(),
          transactionId: transactionId.trim(),
        });
        if (!result.ok) throw new Error(result.error);
        router.push(`/dashboard?booking=${encodeURIComponent(result.bookingRef)}&payment=mfs_pending`);
        return;
      }

      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotelId: hotel.id,
          roomId: room.id,
          checkIn,
          checkOut,
          guests,
          guestName,
          ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
          currency: isManualMfsFlow ? "BDT" : currency,
          ...(isManualMfsFlow
            ? { paymentMethod: mfsProvider, transactionId: transactionId.trim(), payerPhone: payerPhone.trim() }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          router.push(`/login?next=${encodeURIComponent(`/checkout?${params.toString()}`)}`);
          return;
        }
        throw new Error(data.error || "বুকিং তৈরি করা যায়নি।");
      }
      if (data.sandboxSnapshotTest === true) {
        router.push(
          `/dashboard?booking=${encodeURIComponent(data.booking.bookingRef)}&payment=demo_snapshot`,
        );
        return;
      }
      if (data.manualPaymentPending === true) {
        router.push(
          `/dashboard?booking=${encodeURIComponent(data.booking.bookingRef)}&payment=${data.providerManualBookingRequest === true ? "mfs_provider_pending" : "mfs_pending"}`,
        );
        return;
      }
      if (typeof data.paymentUrl === "string") {
        window.location.assign(data.paymentUrl);
        return;
      }
      router.push(
        `/dashboard?booking=${encodeURIComponent(data.booking.bookingRef)}&payment=demo`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "বুকিং তৈরি করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container" style={{ paddingBottom: 72 }}>
      <div className="page-head">
        <div className="breadcrumbs"><Link href="/">হোম</Link><span>›</span><Link href="/hotels">হোটেল</Link><span>›</span><span>চেকআউট</span></div>
        <h1>{checkoutMode}</h1>
        {!isProviderManualFlow && <p>
          {isManualMfsFlow
            ? "আপনি ওয়ালেট থেকে টাকা পাঠিয়ে TrxID দেবেন; অ্যাডমিন লেনদেনের বিবরণ মিলিয়ে পেমেন্ট যাচাই করবেন।"
            : demoPaymentEnabled
              ? "এটি পরীক্ষামূলক পেমেন্ট; কোনো বাস্তব লেনদেন বা হোটেল বুকিং হবে না।"
              : sandboxPaymentEnabled
                ? "SSLCommerz-এর পরীক্ষামূলক পরিবেশে পেমেন্ট হবে; বাস্তব টাকা কাটা বা হোটেল বুকিং নিশ্চিত হবে না।"
                : "ওয়ালেট পেমেন্টের সেটআপ সম্পূর্ণ হয়নি; সেটআপ শেষ না হওয়া পর্যন্ত টাকা পাঠাবেন না।"}
        </p>}
      </div>
      {error && <div className="notice" role="alert">{error}</div>}
      {!hotel ? <div className="loading-box">বুকিংয়ের তথ্য লোড হচ্ছে…</div> : (
        <div className="detail-content" style={{ paddingTop: 0 }}>
          <form className="checkout-form form-stack" onSubmit={placeBooking}>
            <div>
              <span className="kicker">১ · অতিথির তথ্য</span>
              <h2 style={{ margin: "8px 0 0" }}>কে থাকবেন?</h2>
            </div>
            {!profile && <div className="notice">বুকিং করতে আগে প্রবেশ করুন। <Link href={`/login?next=${encodeURIComponent(`/checkout?${params.toString()}`)}`}><strong>প্রবেশ করুন</strong></Link></div>}
            <div className="field"><label htmlFor="guest-name">অতিথির পূর্ণ নাম</label><input id="guest-name" value={guestName} onChange={(event) => setGuestName(event.target.value)} minLength={2} maxLength={80} required={Boolean(profile)} /></div>
            {isManualMfsFlow && (
              <div className="field">
                <label htmlFor="guest-phone">অতিথির বাংলাদেশি ফোন নম্বর</label>
                <input
                  id="guest-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={guestPhone}
                  onChange={(event) => setGuestPhone(event.target.value)}
                  pattern="01[3-9][0-9]{8}"
                  minLength={11}
                  maxLength={11}
                  required
                />
              </div>
            )}
            {profile && sandboxPaymentEnabled && !demoPaymentEnabled && !profile.phone && (
              <div className="field">
                <label htmlFor="contact-phone">যোগাযোগের ফোন নম্বর</label>
                <input
                  id="contact-phone"
                  type="tel"
                  autoComplete="tel"
                  value={contactPhone}
                  onChange={(event) => setContactPhone(event.target.value)}
                  minLength={9}
                  maxLength={20}
                  required
                />
              </div>
            )}
            <div className="detail-section" style={{ paddingBottom: 0 }}>
              <span className="kicker">২ · {isManualMfsFlow ? "bKash / Nagad / Rocket" : demoPaymentEnabled ? "পরীক্ষামূলক পেমেন্ট" : sandboxPaymentEnabled ? "SSLCommerz পরীক্ষামূলক পেমেন্ট" : "ওয়ালেট পেমেন্ট"}</span>
              {!isProviderManualFlow && <p className="hotel-location" style={{ lineHeight: 1.6 }}>
                {isManualMfsFlow
                  ? "সাইট থেকে টাকা পাঠানো হয় না। আপনি নিজে ওয়ালেট থেকে টাকা পাঠাবেন; TrxID জমা দিলে অ্যাডমিন যাচাই করা পর্যন্ত বুকিং অপেক্ষমাণ থাকবে।"
                  : demoPaymentEnabled
                  ? "শুধু পরীক্ষামূলক ব্যবহারের জন্য; কোনো পেমেন্ট ব্যবস্থা দিয়ে টাকা লেনদেন হবে না।"
                  : sandboxPaymentEnabled
                    ? "শুধু পরীক্ষামূলক চেকআউট। সফল পরীক্ষামূলক পেমেন্ট হলেও এই সাইট বা StayAPI হোটেল বুকিং নিশ্চিত করে না।"
                    : "ওয়ালেট পেমেন্টের সেটআপ সম্পূর্ণ হয়নি; টাকা পাঠাবেন না।"}
              </p>}
            </div>
            {isProviderManualFlow && (
              <div className="notice">
                <label className="field" style={{ display: "flex", alignItems: "flex-start", gap: 10, marginTop: 12 }}>
                  <input
                    type="checkbox"
                    checked={providerRequestAccepted}
                    onChange={(event) => setProviderRequestAccepted(event.target.checked)}
                    required={Boolean(profile)}
                    style={{ width: "auto", marginTop: 3 }}
                  />
                  <span>আমি বুঝেছি—হোটেল সরবরাহকারীর নিশ্চয়তা না আসা পর্যন্ত বুকিং নিশ্চিত নয়; না হলে টাকা ফেরত দেওয়া হবে।</span>
                </label>
              </div>
            )}
            {isManualMfsFlow && (
              <div className="detail-section" style={{ paddingBottom: 0 }}>
                {mfsQuoteState === "ready" && rateStatus === "ready" && selectedReceiverNumber ? (
                  <>
                    <div className="booking-total">
                      <span>{selectedPaymentMethod?.label || mfsProvider} নম্বরে পাঠাবেন</span>
                      <strong>{selectedReceiverNumber}</strong>
                    </div>
                    <p className="hotel-location">{selectedPaymentMethod?.instruction}</p>
                    <div className="booking-total">
                      <span>ঠিক এই পরিমাণ পাঠান</span>
                      <strong>{mfsQuote ? formatBdt(mfsQuote.displayPrice) : "—"}</strong>
                    </div>
                    <div className="field">
                      <span className="field-label" id="mfs-provider-label">পেমেন্টের ওয়ালেট</span>
                      <div className="mfs-provider-options" role="group" aria-labelledby="mfs-provider-label">
                        {mfsProviders.map((provider) => (
                          <button
                            key={provider.id}
                            className="mfs-provider-option"
                            type="button"
                            aria-pressed={mfsProvider === provider.id}
                            onClick={() => setMfsProvider(provider.id)}
                          >
                            <BrandIcon brand={provider.id} size={20} />
                            <span>{provider.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="mfs-transaction-id">লেনদেন নম্বর (TrxID)</label>
                      <input
                        id="mfs-transaction-id"
                        value={transactionId}
                        onChange={(event) => setTransactionId(event.target.value)}
                        minLength={6}
                        maxLength={64}
                        required
                        autoComplete="off"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="mfs-payer-phone">যে ওয়ালেট নম্বর থেকে টাকা পাঠিয়েছেন</label>
                      <input
                        id="mfs-payer-phone"
                        type="tel"
                        inputMode="numeric"
                        value={payerPhone}
                        onChange={(event) => setPayerPhone(event.target.value)}
                        pattern="01[3-9][0-9]{8}"
                        minLength={11}
                        maxLength={11}
                        required
                        autoComplete="tel"
                      />
                    </div>
                    {!isProviderManualFlow && <p className="hotel-location">তথ্য জমা দিলেই পেমেন্ট সম্পন্ন হবে না। অ্যাডমিন লেনদেনের বিবরণের সঙ্গে পরিমাণ, নম্বর ও TrxID মিলিয়ে বুকিং নিশ্চিত করবেন।</p>}
                  </>
                ) : (
                  <div className="notice" role="status">
                    {mfsQuoteState === "loading" || rateStatus === "loading"
                      ? "নিরাপদ BDT পরিমাণ তৈরি হচ্ছে… পরিমাণ না দেখা পর্যন্ত টাকা পাঠাবেন না।"
                      : `${currentQuoteResult?.error || "নির্ভরযোগ্য BDT পরিমাণ পাওয়া যায়নি।"} টাকা পাঠাবেন না; পরে আবার চেষ্টা করুন।`}
                  </div>
                )}
              </div>
            )}
            {manualMfsSetupMessage && hotel.source !== "demo" && (
              <div className="notice" role="status">{manualMfsSetupMessage}</div>
            )}
            {error && <p className="error-text" role="alert">{error}</p>}
            <button className="btn btn-primary btn-booking btn-block" type="submit" disabled={
              busy ||
              (hotel.source !== "custom" && !canTestSnapshot && !isManualMfsFlow) ||
              (hotel.source === "custom" && !demoPaymentEnabled && !sandboxPaymentEnabled && !isManualMfsFlow) ||
              (Boolean(profile) && isManualMfsFlow && (mfsQuoteState !== "ready" || rateStatus !== "ready" || !guestPhone.trim() || !transactionId.trim() || !payerPhone.trim() || (isProviderManualFlow && !providerRequestAccepted)))
            }>
              {busy ? "চেকআউট শুরু হচ্ছে…" : profile
                ? isManualMfsFlow ? "TrxID জমা দিন →"
                  : demoPaymentEnabled ? "পরীক্ষামূলক পেমেন্ট করুন →"
                    : sandboxPaymentEnabled ? "পরীক্ষামূলক পেমেন্টে যান →" : "পেমেন্ট সেটআপ প্রয়োজন"
                : checkoutUnavailable && hotel.source !== "custom"
                  ? "পেমেন্ট সেটআপ প্রয়োজন"
                  : "প্রবেশ করে এগিয়ে যান →"}
            </button>
          </form>
          <aside className="booking-card">
            <span className="kicker">বুকিং সারাংশ</span>
            <h2 style={{ marginTop: 12 }}>{hotel.name}</h2>
            <p>{hotel.city} · {room?.name || "রুম নির্বাচন"}</p>
            {hotel.source === "demo" && <div className="notice">এই হোটেলটি পরীক্ষামূলক তালিকা।</div>}
            <div className="detail-section">
              <div className="booking-total"><span>চেক-ইন</span><strong>{checkIn || "—"}</strong></div>
              <div className="booking-total"><span>চেক-আউট</span><strong>{checkOut || "—"}</strong></div>
              <div className="booking-total"><span>অতিথি / রাত</span><strong>{guests} জন · {nights}</strong></div>
              <div className="booking-total"><span>রুমের দাম</span><strong>              {room ? formatCheckoutPrice(room.basePriceINR) : "—"}</strong></div>
              <div className="booking-total"><span>{isProviderManualFlow ? "বুকিং অনুরোধের পরিমাণ (BDT)" : isManualMfsFlow ? "সঠিক মোট (BDT)" : `আনুমানিক মোট (${demoPaymentEnabled || rateStatus !== "ready" ? "INR" : currency})`}</span><strong>
                {isManualMfsFlow
                  ? mfsQuote && rateStatus === "ready" ? formatBdt(mfsQuote.displayPrice) : "—"
                  : room && nights ? formatCheckoutPrice(totalINR) : "—"}
              </strong></div>
            </div>
            {!isProviderManualFlow && <div className="demo-note">
              {isManualMfsFlow
                ? "ওয়ালেট থেকে টাকা পাঠানোর পরে অ্যাডমিন যাচাই না করা পর্যন্ত বুকিং নিশ্চিত হবে না।"
                : sandboxPaymentEnabled
                  ? "শুধু পরীক্ষামূলক পেমেন্ট; এখানে বাস্তব টাকা নেওয়া বা হোটেল বুক করা হয় না।"
                  : checkoutUnavailable
                    ? "ওয়ালেট পেমেন্টের সেটআপ সম্পূর্ণ হয়নি; টাকা পাঠাবেন না।"
                    : "শুধু পরীক্ষামূলক ব্যবহার; কোনো বাস্তব পেমেন্ট বা হোটেল বুকিং হবে না।"}
            </div>}
          </aside>
        </div>
      )}
    </div>
  );
}

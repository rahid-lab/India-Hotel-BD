"use client";

import { FormEvent, useEffect, useState } from "react";
import { readAdminResponse } from "@/lib/admin-response";

type Rule = { id: string; applyTo: string; targetId: string | null; markupType: string; value: number; isActive: boolean };
type HotelOption = { id: string; name: string; city: string };

export function AdminMarkups() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [hotels, setHotels] = useState<HotelOption[]>([]);
  const [applyTo, setApplyTo] = useState<"all" | "source" | "district" | "hotel">("all");
  const [targetId, setTargetId] = useState("");
  const [markupType, setMarkupType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [hotelMarkupValues, setHotelMarkupValues] = useState<Record<string, string>>({});

  async function load() {
    const response = await fetch("/api/admin/markups");
    const data = await readAdminResponse<{ rules: Rule[] }>(response, "মূল্য সমন্বয়ের তথ্য লোড হয়নি।");
    setRules(data.rules);
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/markups")
      .then((response) =>
        readAdminResponse<{ rules: Rule[] }>(response, "মূল্য সমন্বয়ের তথ্য লোড হয়নি।"),
      )
      .then((data) => data.rules)
      .then((items) => { if (active) setRules(items); })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "মূল্য সমন্বয়ের তথ্য লোড হয়নি।");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/hotels")
      .then((response) =>
        readAdminResponse<{ hotels: HotelOption[] }>(response, "হোটেলের তালিকা লোড হয়নি।"),
      )
      .then(({ hotels: items }) => { if (active) setHotels(items); })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "হোটেলের তালিকা লোড হয়নি।");
      });
    return () => { active = false; };
  }, []);

  function currentHotelMarkup(hotelId: string) {
    if (hotelMarkupValues[hotelId] !== undefined) return hotelMarkupValues[hotelId];
    const rule = rules.find((item) =>
      item.applyTo === "hotel" &&
      item.targetId === hotelId &&
      item.isActive,
    );
    return String(rule?.value ?? 10);
  }

  async function saveHotelMarkup(hotelId: string) {
    const numericValue = Number(currentHotelMarkup(hotelId));
    if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 100000) {
      setError("Markup ০ থেকে ১,০০,০০০ শতাংশের মধ্যে দিন।");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/markups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applyTo: "hotel",
          targetId: hotelId,
          markupType: "percentage",
          value: numericValue,
          isActive: true,
        }),
      });
      await readAdminResponse<{ rule: Rule }>(response, "হোটেলের markup সংরক্ষণ হয়নি।");
      await load();
      setSuccess("হোটেলভিত্তিক markup সংরক্ষণ হয়েছে।");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "হোটেলের markup সংরক্ষণ হয়নি।");
    } finally {
      setBusy(false);
    }
  }

  async function addRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/markups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applyTo, targetId: applyTo === "all" ? undefined : targetId, markupType, value: Number(value), isActive: true }),
      });
      await readAdminResponse<{ rule: Rule }>(response, "মূল্য সমন্বয় যোগ হয়নি।");
      setTargetId(""); setValue("10"); await load();
      setSuccess(applyTo === "hotel" ? "হোটেলের markup সংরক্ষণ হয়েছে।" : "মূল্য সমন্বয় যোগ হয়েছে।");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "মূল্য সমন্বয় যোগ হয়নি।"); }
    finally { setBusy(false); }
  }

  async function removeRule(id: string) {
    setError("");
    try {
      const response = await fetch(`/api/admin/markups/${id}`, { method: "DELETE" });
      await readAdminResponse<Record<string, unknown>>(response, "মূল্য সমন্বয় মুছতে পারেনি।");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "মূল্য সমন্বয় মুছতে পারেনি।");
    }
  }

  return (
    <>
      <div className="admin-title"><div><h1>মূল্য নির্ধারণ ও সমন্বয়</h1><p>হোটেলভিত্তিক default markup ১০%; এখান থেকে যেকোনো হোটেলের শতাংশ আলাদা করে বদলান।</p></div></div>
      {error && <div className="notice" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      {success && <div className="notice notice-success" role="status" style={{ marginBottom: 16 }}>{success}</div>}
      <section className="admin-card admin-section">
        <h2 style={{ marginTop: 0 }}>প্রতিটি হোটেলের markup</h2>
        {!hotels.length ? <div className="empty-state">কোনো হোটেল পাওয়া যায়নি।</div> : (
          <div className="table-wrap">
            <table className="booking-table">
              <thead><tr><th>হোটেল</th><th>শহর</th><th>Markup (%)</th><th>করণীয়</th></tr></thead>
              <tbody>{hotels.map((hotel) => (
                <tr key={hotel.id}>
                  <td><strong>{hotel.name}</strong></td>
                  <td>{hotel.city}</td>
                  <td>
                    <input
                      className="markup-hotel-input"
                      type="number"
                      min="0"
                      max="100000"
                      step=".01"
                      value={currentHotelMarkup(hotel.id)}
                      onChange={(event) => setHotelMarkupValues((current) => ({ ...current, [hotel.id]: event.target.value }))}
                    />
                  </td>
                  <td><button className="small-btn" type="button" disabled={busy} onClick={() => void saveHotelMarkup(hotel.id)}>সংরক্ষণ</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      <section className="admin-card">
        <h2 style={{ marginTop: 0 }}>markup সমন্বয় যোগ / সম্পাদনা</h2>
        <form className="admin-form-grid" onSubmit={addRule}>
          <div className="field"><label htmlFor="rule-scope">প্রযোজ্য ক্ষেত্র</label><select id="rule-scope" value={applyTo} onChange={(event) => { const scope = event.target.value as typeof applyTo; setApplyTo(scope); setTargetId(""); if (scope === "hotel") setMarkupType("percentage"); }}><option value="all">সব হোটেল</option><option value="hotel">নির্দিষ্ট হোটেল</option><option value="source">হোটেল উৎস</option><option value="district">এলাকা</option></select></div>
          {applyTo === "hotel" ? (
            <div className="field"><label htmlFor="rule-hotel">হোটেল নির্বাচন</label><select id="rule-hotel" value={targetId} onChange={(event) => setTargetId(event.target.value)} required><option value="">হোটেল নির্বাচন করুন</option>{hotels.map((hotel) => <option key={hotel.id} value={hotel.id}>{hotel.name} — {hotel.city}</option>)}</select></div>
          ) : applyTo !== "all" ? (
            <div className="field"><label htmlFor="rule-target">{applyTo === "district" ? "এলাকার নাম" : "উৎসের মান (যেমন custom বা StayAPI: Booking.com)"}</label><input id="rule-target" value={targetId} onChange={(event) => setTargetId(event.target.value)} required /></div>
          ) : null}
          {applyTo === "hotel" ? (
            <div className="field"><label>সমন্বয়ের ধরন</label><input value="শতাংশ (%)" readOnly /></div>
          ) : (
            <div className="field"><label htmlFor="rule-type">সমন্বয়ের ধরন</label><select id="rule-type" value={markupType} onChange={(event) => setMarkupType(event.target.value as typeof markupType)}><option value="percentage">শতাংশ (%)</option><option value="fixed">নির্দিষ্ট INR/রাত</option></select></div>
          )}
          <div className="field"><label htmlFor="rule-value">{markupType === "percentage" ? "markup (%)" : "পরিমাণ (INR/রাত)"}</label><input id="rule-value" type="number" min={markupType === "percentage" ? "0" : ".01"} max="100000" step=".01" value={value} onChange={(event) => setValue(event.target.value)} required /></div>
          <div className="full"><button className="btn btn-primary" type="submit" disabled={busy || (applyTo === "hotel" && hotels.length === 0)}>{busy ? "সংরক্ষণ…" : "সমন্বয় সংরক্ষণ করুন"}</button></div>
        </form>
      </section>
      <section className="admin-card admin-section">
        <h2>সক্রিয় ও আগের নিয়ম</h2>
        {!rules.length ? <div className="empty-state">কোনো markup নিয়ম যোগ করা হয়নি।</div> : (
          <div className="table-wrap">
            <table className="booking-table">
              <thead><tr><th>প্রযোজ্য ক্ষেত্র</th><th>লক্ষ্য</th><th>মূল্য সমন্বয়</th><th>অবস্থা</th><th>করণীয়</th></tr></thead>
              <tbody>{rules.map((rule) => (
                <tr key={rule.id}>
                  <td>{rule.applyTo === "all" ? "সব হোটেল" : rule.applyTo === "hotel" ? "নির্দিষ্ট হোটেল" : rule.applyTo === "district" ? "এলাকা" : "উৎস"}</td>
                  <td>{rule.applyTo === "hotel"
                    ? hotels.find((hotel) => hotel.id === rule.targetId)?.name ?? rule.targetId
                    : rule.targetId || "সকল"}</td>
                  <td>{rule.markupType === "percentage" ? `${rule.value}%` : `₹ ${rule.value} /রাত`}</td>
                  <td><span className="status-pill">{rule.isActive ? "সক্রিয়" : "বন্ধ"}</span></td>
                  <td><button className="small-btn danger" onClick={() => void removeRule(rule.id)}>মুছুন</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

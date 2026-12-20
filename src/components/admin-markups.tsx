"use client";

import { FormEvent, useEffect, useState } from "react";
import { readAdminResponse } from "@/lib/admin-response";

type Rule = { id: string; applyTo: string; targetId: string | null; markupType: string; value: number; isActive: boolean };

export function AdminMarkups() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [applyTo, setApplyTo] = useState<"all" | "source" | "district">("all");
  const [targetId, setTargetId] = useState("");
  const [markupType, setMarkupType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  async function addRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/markups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applyTo, targetId: applyTo === "all" ? undefined : targetId, markupType, value: Number(value), isActive: true }),
      });
      await readAdminResponse<{ rule: Rule }>(response, "মূল্য সমন্বয় যোগ হয়নি।");
      setTargetId(""); setValue("10"); await load();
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
      <div className="admin-title"><div><h1>মূল্য নির্ধারণ ও সমন্বয়</h1><p>নতুন বুকিংয়ের মূল্যে কী পরিমাণ সমন্বয় যোগ হবে তা নির্ধারণ করুন।</p></div></div>
      {error && <div className="notice" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      <section className="admin-card">
        <h2 style={{ marginTop: 0 }}>নতুন নিয়ম</h2>
        <form className="admin-form-grid" onSubmit={addRule}>
          <div className="field"><label htmlFor="rule-scope">প্রযোজ্য ক্ষেত্র</label><select id="rule-scope" value={applyTo} onChange={(event) => setApplyTo(event.target.value as typeof applyTo)}><option value="all">সব হোটেল</option><option value="source">হোটেল উৎস</option><option value="district">এলাকা</option></select></div>
          {applyTo !== "all" && <div className="field"><label htmlFor="rule-target">{applyTo === "district" ? "এলাকার নাম" : "উৎসের মান (যেমন custom বা StayAPI: Booking.com)"}</label><input id="rule-target" value={targetId} onChange={(event) => setTargetId(event.target.value)} required /></div>}
          <div className="field"><label htmlFor="rule-type">সমন্বয়ের ধরন</label><select id="rule-type" value={markupType} onChange={(event) => setMarkupType(event.target.value as typeof markupType)}><option value="percentage">শতাংশ (%)</option><option value="fixed">নির্দিষ্ট INR/রাত</option></select></div>
          <div className="field"><label htmlFor="rule-value">পরিমাণ</label><input id="rule-value" type="number" min=".01" step=".01" value={value} onChange={(event) => setValue(event.target.value)} required /></div>
          <div className="full"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "সংরক্ষণ…" : "মূল্য সমন্বয় যোগ করুন"}</button></div>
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
                  <td>{rule.applyTo === "all" ? "সব হোটেল" : rule.applyTo === "district" ? "এলাকা" : "উৎস"}</td>
                  <td>{rule.targetId || "সকল"}</td>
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

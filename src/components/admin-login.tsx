"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { readAdminResponse } from "@/lib/admin-response";

export function AdminLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await readAdminResponse<{ success: boolean }>(response, "লগইন করা যায়নি।");
      if (!data.success) throw new Error("সার্ভার থেকে বৈধ প্রতিক্রিয়া পাওয়া যায়নি।");
      const next = params.get("next");
      router.replace(next?.startsWith("/admin") && next !== "/admin/login" ? next : "/admin");
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "লগইন করা যায়নি।"); }
    finally { setBusy(false); }
  }

  return (
    <div className="admin-login">
      <span className="kicker">অ্যাডমিন প্রবেশ</span>
      <h1>অ্যাডমিন লগইন</h1>
      <p>পরিচালনা প্যানেলে প্রবেশ করতে অ্যাডমিন পাসওয়ার্ড দিন।</p>
      <form className="form-stack" onSubmit={submit}>
        <div className="field">
          <label htmlFor="admin-password">পাসওয়ার্ড</label>
          <div className="password-field">
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
              title={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? "যাচাই হচ্ছে…" : "লগইন করুন →"}</button>
      </form>
      <div className="demo-note">অ্যাডমিন পাসওয়ার্ড সার্ভারের <code>ADMIN_PASSWORD</code> মান থেকে যাচাই হয়।</div>
      <Link className="btn btn-ghost" href="/">← মূল সাইটে ফিরুন</Link>
    </div>
  );
}

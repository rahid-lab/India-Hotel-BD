"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

const resetCallbackPath = `/auth/callback?next=${encodeURIComponent("/reset-password")}`;

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { error: resetError } = await createClient().auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        {
          redirectTo: `${window.location.origin}${resetCallbackPath}`,
        },
      );
      if (resetError) {
        console.error("Supabase password reset email request failed:", resetError.message);
        throw new Error("রিসেট ইমেইল পাঠানো যায়নি। ইমেইল/SMTP সেটিংস যাচাই করুন।");
      }
      setMessage(
        "যদি এই ইমেইলে অ্যাকাউন্ট থাকে, পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।",
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি। আবার চেষ্টা করুন।",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page container">
      <div className="auth-art">
        <div>
          <span className="eyebrow">অ্যাকাউন্ট পুনরুদ্ধার</span>
          <h1>আপনার অ্যাকাউন্টে আবার প্রবেশ করুন।</h1>
          <p>ইমেইলে পাঠানো নিরাপদ লিংক দিয়ে নতুন পাসওয়ার্ড সেট করুন।</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <span className="kicker">পাসওয়ার্ড রিসেট</span>
        <h2>রিসেট লিংক নিন</h2>
        <p>আপনার অ্যাকাউন্টের ইমেইল দিন।</p>
        <form className="form-stack" onSubmit={submit}>
          <div className="field">
            <label htmlFor="reset-email">ইমেইল</label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? "পাঠানো হচ্ছে…" : "রিসেট লিংক পাঠান"}
          </button>
        </form>
        {message && <p className="demo-note" role="status">{message}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
        <p className="auth-switch">
          <Link href="/login">লগইনে ফিরে যান</Link>
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordForm() {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const { data, error: sessionError } = await createClient().auth.getUser();
        if (sessionError) throw sessionError;
        if (active) setHasSession(Boolean(data.user));
      } catch (caught) {
        if (caught instanceof Error && caught.name !== "AuthSessionMissingError") {
          console.error("Could not verify password recovery session:", caught.message);
        }
        if (active) setHasSession(false);
      }
    }

    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    if (password !== confirmPassword) {
      setError("দুটি পাসওয়ার্ড মিলছে না।");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      setUpdated(true);
      setPassword("");
      setConfirmPassword("");
    } catch (caught) {
      console.error(
        "Supabase password update failed:",
        caught instanceof Error ? caught.message : "Unknown password update error.",
      );
      setError(
        caught instanceof Error
          ? caught.message
          : "পাসওয়ার্ড আপডেট করা যায়নি। নতুন রিসেট লিংক নিন।",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page container">
      <div className="auth-art">
        <div>
          <span className="eyebrow">নিরাপদ অ্যাকাউন্ট</span>
          <h1>নতুন পাসওয়ার্ড সেট করুন।</h1>
          <p>আপনার অ্যাকাউন্ট সুরক্ষিত রাখতে নতুন পাসওয়ার্ডটি গোপন রাখুন।</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <span className="kicker">পাসওয়ার্ড রিসেট</span>
        <h2>নতুন পাসওয়ার্ড</h2>
        {hasSession === null ? (
          <p>রিসেট লিংক যাচাই হচ্ছে…</p>
        ) : !hasSession ? (
          <>
            <p className="error-text" role="alert">
              রিসেট লিংকটি মেয়াদোত্তীর্ণ বা অবৈধ। নতুন লিংক নিন।
            </p>
            <Link className="btn btn-primary btn-block" href="/forgot-password">
              নতুন রিসেট লিংক নিন
            </Link>
          </>
        ) : updated ? (
          <>
            <p className="demo-note" role="status">
              পাসওয়ার্ড আপডেট হয়েছে। এখন ইমেইল ও নতুন পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।
            </p>
            <Link className="btn btn-primary btn-block" href="/login">
              লগইনে যান
            </Link>
          </>
        ) : (
          <>
            <p>কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড দিন।</p>
            <form className="form-stack" onSubmit={submit}>
              <div className="field">
                <label htmlFor="new-password">নতুন পাসওয়ার্ড</label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="confirm-new-password">পাসওয়ার্ড নিশ্চিত করুন</label>
                <input
                  id="confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? "আপডেট হচ্ছে…" : "নতুন পাসওয়ার্ড সংরক্ষণ করুন"}
              </button>
            </form>
            {error && <p className="error-text" role="alert">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}

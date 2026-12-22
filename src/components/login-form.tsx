"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, MessageSquareText, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BrandIcon } from "@/components/brand-icon";

type LoginFormProps = {
  mode?: "login" | "register";
};

type AuthMethod = "phone" | "email";

function getCallbackError(code: string | null) {
  if (code === "profile_failed") {
    return "অ্যাকাউন্ট তৈরি করা যায়নি। একই ইমেইলে একাধিক পুরোনো অ্যাকাউন্ট থাকলে সহায়তার সাথে যোগাযোগ করুন।";
  }
  if (code === "auth_failed") {
    return "Google লগইন যাচাই করা যায়নি। Chrome বা Safari-তে সাইটটি খুলে আবার চেষ্টা করুন।";
  }
  if (code) return "লগইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।";
  return "";
}

export function LoginForm({ mode = "login" }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isRegister = mode === "register";
  const next = searchParams.get("next");
  const destination =
    next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
      ? next
      : "/dashboard";
  const callbackPath = `/auth/callback?next=${encodeURIComponent(destination)}`;
  const accountSwitchHref = next
    ? `${isRegister ? "/login" : "/register"}?next=${encodeURIComponent(next)}`
    : isRegister
      ? "/login"
      : "/register";
  const [method, setMethod] = useState<AuthMethod>("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"details" | "otp">("details");
  const [busy, setBusy] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [message, setMessage] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [error, setError] = useState(() =>
    getCallbackError(searchParams.get("error")),
  );

  async function sendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: isRegister ? "register" : "login",
          ...(isRegister ? { name } : {}),
          phone,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "OTP পাঠানো যায়নি।");
      setStep("otp");
      setDemoMode(data.demoMode === true);
      setMessage(
        data.demoMode
          ? `পরীক্ষার OTP: ${data.demoCode}`
          : data.message || "আপনার ফোনে OTP পাঠানো হয়েছে।",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "OTP পাঠানো যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: isRegister ? "register" : "login",
          phone,
          code,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "OTP যাচাই করা যায়নি।");
      router.replace(destination);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "OTP যাচাই করা যায়নি।");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      const normalizedEmail = email.trim().toLowerCase();
      if (isRegister) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { name: name.trim() },
            emailRedirectTo: `${window.location.origin}${callbackPath}`,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          router.replace(callbackPath);
          router.refresh();
          return;
        }
        setMessage("নিবন্ধন শুরু হয়েছে। ইমেইলে পাঠানো লিংক খুলে অ্যাকাউন্ট নিশ্চিত করুন।");
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) throw signInError;
        if (!data.session) {
          throw new Error("লগইন সেশন তৈরি হয়নি। আবার চেষ্টা করুন।");
        }
        router.replace(callbackPath);
        router.refresh();
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "ইমেইল দিয়ে লগইন বা নিবন্ধন করা যায়নি।",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    setGooglePending(true);
    setError("");
    let timedOut = false;
    const requestTimeout = window.setTimeout(() => {
      timedOut = true;
      setBusy(false);
      setGooglePending(false);
      setError("Google-এ সংযোগ পেতে দেরি হচ্ছে। নেটওয়ার্ক দেখে Chrome বা Safari-তে আবার চেষ্টা করুন।");
    }, 20_000);
    try {
      const { data, error: signInError } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: new URL(
            callbackPath,
            process.env.NEXT_PUBLIC_APP_URL?.trim() || window.location.origin,
          ).toString(),
          queryParams: { prompt: "select_account" },
          skipBrowserRedirect: true,
        },
      });
      if (signInError) throw signInError;
      window.clearTimeout(requestTimeout);
      if (timedOut) return;
      if (!data.url) throw new Error("Google লগইন লিংক তৈরি হয়নি। আবার চেষ্টা করুন।");

      window.setTimeout(() => {
        const loginPath = isRegister ? "/register" : "/login";
        if (document.visibilityState === "visible" && window.location.pathname === loginPath) {
          setBusy(false);
          setGooglePending(false);
          setError("Google লগইন শুরু হয়নি। পপ-আপ/রিডাইরেক্ট অনুমতি দিয়ে Chrome বা Safari-তে আবার চেষ্টা করুন।");
        }
      }, 20_000);
      window.location.assign(data.url);
    } catch (caught) {
      window.clearTimeout(requestTimeout);
      if (timedOut) return;
      setError(
        caught instanceof Error
          ? caught.message
          : "Google দিয়ে লগইন শুরু করা যায়নি।",
      );
      setBusy(false);
      setGooglePending(false);
    }
  }

  return (
    <div className="auth-page container">
      <div className="auth-art">
        <div>
          <span className="eyebrow">
            {isRegister ? "নতুন অ্যাকাউন্ট" : "আপনার যাত্রা এখান থেকে শুরু"}
          </span>
          <h1>
            {isRegister
              ? "আপনার ভ্রমণের অ্যাকাউন্ট তৈরি করুন।"
              : "ভ্রমণের সব বুকিং, এক জায়গায়।"}
          </h1>
          <p>
            {isRegister
              ? "Google, ইমেইল অথবা ফোন নম্বর দিয়ে সহজে অ্যাকাউন্ট খুলুন।"
              : "Google, ইমেইল অথবা ফোন নম্বর দিয়ে নিরাপদে লগইন করুন।"}
          </p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <span className="kicker">
          {step === "details"
            ? isRegister
              ? "নিবন্ধন"
              : "স্বাগতম"
            : "নম্বর যাচাই"}
        </span>
        <h2>
          {step === "details"
            ? isRegister
              ? "নতুন অ্যাকাউন্ট তৈরি করুন"
              : "আপনার অ্যাকাউন্টে প্রবেশ করুন"
            : "OTP কোড লিখুন"}
        </h2>
        <p>
          {step === "otp"
            ? `${phone} নম্বরে পাঠানো ৬ সংখ্যার কোড দিন।`
            : "পাসপোর্ট ছাড়াই অ্যাকাউন্ট ব্যবহার করতে পারবেন।"}
        </p>

        {step === "details" && (
          <>
            <div className="form-stack">
              <button
                className="btn btn-outline btn-block"
                type="button"
                disabled={busy}
                onClick={() => void signInWithGoogle()}
              >
                <BrandIcon brand="google" size={19} />
                {googlePending
                  ? "Google-এ সংযোগ করা হচ্ছে…"
                  : `Google দিয়ে ${isRegister ? "নিবন্ধন" : "লগইন"} করুন`}
              </button>
              <div className="auth-method-switch" role="group" aria-label="লগইন পদ্ধতি">
                <button
                  className={`btn ${method === "phone" ? "btn-primary" : "btn-ghost"}`}
                  type="button"
                  aria-pressed={method === "phone"}
                  onClick={() => { setMethod("phone"); setError(""); setMessage(""); }}
                >
                  <Phone size={16} aria-hidden="true" />
                  ফোন নম্বর
                </button>
                <button
                  className={`btn ${method === "email" ? "btn-primary" : "btn-ghost"}`}
                  type="button"
                  aria-pressed={method === "email"}
                  onClick={() => { setMethod("email"); setError(""); setMessage(""); }}
                >
                  <Mail size={16} aria-hidden="true" />
                  ইমেইল
                </button>
              </div>
            </div>

            {method === "phone" ? (
              <form className="form-stack" onSubmit={sendOtp}>
                {isRegister && (
                  <div className="field">
                    <label htmlFor="login-name">পূর্ণ নাম</label>
                    <input
                      id="login-name"
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="আপনার নাম"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="login-phone">ফোন নম্বর</label>
                  <div className="phone-input-wrap">
                    <Phone className="phone-input-icon" size={18} aria-hidden="true" />
                    <input
                      id="login-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="01XXXXXXXXX"
                      minLength={9}
                      maxLength={20}
                      required
                    />
                  </div>
                  <p className="field-hint">বাংলাদেশি নম্বর: 01XXXXXXXXX অথবা +880 1XXXXXXXXX</p>
                </div>
                <button className="btn btn-primary btn-block" disabled={busy} type="submit">
                  {busy ? "অপেক্ষা করুন…" : <><MessageSquareText size={17} aria-hidden="true" />{isRegister ? "নিবন্ধন শুরু করুন" : "OTP পাঠান"}</>}
                </button>
              </form>
            ) : (
              <form className="form-stack" onSubmit={submitEmail}>
                {isRegister && (
                  <div className="field">
                    <label htmlFor="email-name">পূর্ণ নাম</label>
                    <input
                      id="email-name"
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="account-email">ইমেইল ঠিকানা</label>
                  <input
                    id="account-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={254}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="account-password">পাসওয়ার্ড</label>
                  <input
                    id="account-password"
                    type="password"
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={6}
                    maxLength={72}
                    required
                  />
                </div>
                <button className="btn btn-primary btn-block" disabled={busy} type="submit">
                  {busy
                    ? "অপেক্ষা করুন…"
                    : isRegister
                      ? "ইমেইল দিয়ে নিবন্ধন করুন →"
                      : "ইমেইল দিয়ে লগইন করুন →"}
                </button>
                {!isRegister && (
                  <p className="auth-switch">
                    <Link href="/forgot-password">পাসওয়ার্ড ভুলে গেছেন?</Link>
                  </p>
                )}
              </form>
            )}
          </>
        )}

        {step === "otp" && (
          <form className="form-stack" onSubmit={verifyOtp}>
            <div className="field">
              <label htmlFor="otp-code">৬ সংখ্যার OTP</label>
              <input
                className="otp-input"
                id="otp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                minLength={6}
                maxLength={6}
                required
              />
            </div>
            <button
              className="btn btn-primary btn-block"
              disabled={busy || code.length !== 6}
              type="submit"
            >
              {busy ? "যাচাই হচ্ছে…" : isRegister ? "OTP যাচাই করে নিবন্ধন করুন" : "যাচাই করে এগিয়ে যান"}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => { setStep("details"); setCode(""); setMessage(""); setDemoMode(false); }}
            >
              তথ্য পরিবর্তন করুন
            </button>
          </form>
        )}

        {message && <div className="demo-note">{message}{demoMode ? " · এই সাইটটি পরীক্ষামূলক পরিবেশে চলছে।" : ""}</div>}
        {error && <p className="error-text" role="alert">{error}</p>}
        {step === "details" && (
          <p className="auth-switch">
            {isRegister ? "আগে থেকেই অ্যাকাউন্ট আছে?" : "নতুন ব্যবহারকারী?"}{" "}
            <Link href={accountSwitchHref}>{isRegister ? "লগইন করুন" : "নিবন্ধন করুন"}</Link>
          </p>
        )}
      </div>
    </div>
  );
}

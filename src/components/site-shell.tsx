"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
} from "framer-motion";
import { Menu, X } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";

type HeaderUser = { name: string; avatarUrl: string | null };
type HeaderAuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: HeaderUser }
  | { status: "error" };

function parseHeaderUser(payload: unknown): HeaderUser | null {
  if (typeof payload !== "object" || payload === null || !("user" in payload)) {
    throw new Error("Session response has an invalid shape.");
  }

  const user = payload.user;
  if (user === null) return null;
  if (
    typeof user !== "object" ||
    user === null ||
    !("name" in user) ||
    typeof user.name !== "string" ||
    !("avatarUrl" in user) ||
    (user.avatarUrl !== null && typeof user.avatarUrl !== "string")
  ) {
    throw new Error("Session response has an invalid user.");
  }

  return { name: user.name, avatarUrl: user.avatarUrl };
}

async function requestHeaderUser() {
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Session request failed with status ${response.status}.`);
  }
  return parseHeaderUser(await response.json());
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { currency, setCurrency } = useCurrency();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [authState, setAuthState] = useState<HeaderAuthState>({
    status: "loading",
  });
  const { scrollY } = useScroll();
  const adminPage = pathname.startsWith("/admin");
  const headerClassName = [
    "site-header sticky top-0 z-50 transition-shadow duration-300 ease-smooth",
    isScrolled ? "bg-white/95 backdrop-blur-sm shadow-card" : "bg-white shadow-none",
  ].join(" ");

  const refreshSession = useCallback(async () => {
    setAuthState({ status: "loading" });
    try {
      const user = await requestHeaderUser();
      setAuthState(user ? { status: "signed-in", user } : { status: "signed-out" });
    } catch (error) {
      console.error("Could not verify the current session.", error);
      setAuthState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    let active = true;
    requestHeaderUser()
      .then((user) => {
        if (active) {
          setAuthState(user ? { status: "signed-in", user } : { status: "signed-out" });
        }
      })
      .catch((error: unknown) => {
        console.error("Could not verify the current session.", error);
        if (active) setAuthState({ status: "error" });
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    const handleProfileUpdated = () => {
      void refreshSession();
    };
    window.addEventListener("profile-updated", handleProfileUpdated);
    return () =>
      window.removeEventListener("profile-updated", handleProfileUpdated);
  }, [refreshSession]);

  async function logout() {
    setLogoutPending(true);
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error(`Logout request failed with status ${response.status}.`);
      }
      setAuthState({ status: "signed-out" });
      setAccountMenuOpen(false);
      router.replace("/");
      router.refresh();
    } catch (error) {
      console.error("Could not log out.", error);
      setLogoutError(true);
    } finally {
      setLogoutPending(false);
    }
  }

  useMotionValueEvent(scrollY, "change", (latest) => {
    setIsScrolled(latest > 10);
  });

  if (adminPage) {
    return (
      <header className={headerClassName}>
        <div className="container nav-inner">
          <Link className="brand" href="/" onClick={() => setAccountMenuOpen(false)}>
            <span className="brand-mark">🏨</span>
            <span>India Hotel BD</span>
          </Link>
          <span className="kicker">অ্যাডমিন প্যানেল</span>
          <Link className="btn btn-outline" href="/">
            সাইট দেখুন
          </Link>
        </div>
      </header>
    );
  }
  return (
    <header className={headerClassName}>
      <div className="container nav-inner">
        <Link
          className="brand"
          href="/"
          onClick={() => {
            setMenuOpen(false);
            setAccountMenuOpen(false);
          }}
        >
          <span className="brand-mark">🏨</span>
          <span>India Hotel BD</span>
        </Link>
        <button
          className="mobile-menu btn btn-outline"
          type="button"
          aria-label={menuOpen ? "মেনু বন্ধ করুন" : "মেনু খুলুন"}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav id="primary-navigation" className={`nav-links${menuOpen ? " nav-links-open" : ""}`} aria-label="মূল নেভিগেশন">
          <Link href="/" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>হোম</Link>
          <Link href="/hotels" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>হোটেল</Link>
          <Link href="/about" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>আমাদের সম্পর্কে</Link>
          <Link href="/register" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>নিবন্ধন</Link>
          <Link href="/#destinations" onClick={() => { setMenuOpen(false); setAccountMenuOpen(false); }}>গন্তব্য</Link>
          <div className="nav-currency">
            <label className="sr-only" htmlFor="currency-select">মুদ্রা</label>
            <select
              id="currency-select"
              className="select-small"
              value={currency}
              onChange={(event) => {
                setCurrency(event.target.value as typeof currency);
                setMenuOpen(false);
              }}
            >
              <option value="BDT">BDT ৳</option>
              <option value="INR">INR ₹</option>
              <option value="USD">USD $</option>
            </select>
          </div>
        </nav>
        <div className="nav-actions">
          {authState.status === "loading" ? (
            <span className="nav-auth-checking" role="status">অ্যাকাউন্ট যাচাই…</span>
          ) : authState.status === "signed-out" ? (
            <Link className="btn btn-primary" href="/login">লগইন</Link>
          ) : authState.status === "error" ? (
            <button className="btn btn-outline" type="button" onClick={refreshSession}>
              আবার চেষ্টা করুন
            </button>
          ) : (
            <div className="account-menu">
              <button
                className="btn btn-primary account-menu-trigger"
                type="button"
                aria-expanded={accountMenuOpen}
                aria-controls="account-menu-dropdown"
                aria-label={`অ্যাকাউন্ট মেনু: ${authState.user.name}`}
                onClick={() => {
                  setLogoutError(false);
                  setAccountMenuOpen((open) => !open);
                }}
              >
                {authState.user.avatarUrl ? (
                  <Image
                    src={authState.user.avatarUrl}
                    alt=""
                    aria-hidden="true"
                    width={32}
                    height={32}
                    className="account-avatar-image"
                  />
                ) : (
                  <span className="account-avatar-fallback" aria-hidden="true">
                    {authState.user.name.trim().slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="account-menu-name">{authState.user.name}</span>
              </button>
              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    className="account-menu-dropdown"
                    id="account-menu-dropdown"
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                  >
                    <motion.div whileHover={{ x: 3 }}>
                      <Link
                        href="/profile"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        প্রোফাইল
                      </Link>
                    </motion.div>
                    <motion.div whileHover={{ x: 3 }}>
                      <Link
                        href="/dashboard"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        ড্যাশবোর্ড
                      </Link>
                    </motion.div>
                    <motion.div whileHover={{ x: 3 }}>
                      <Link
                        href="/dashboard#booking-history"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        আমার বুকিং
                      </Link>
                    </motion.div>
                    <motion.div whileHover={{ x: 3 }}>
                      <button
                        type="button"
                        onClick={logout}
                        disabled={logoutPending}
                      >
                        {logoutPending ? "লগআউট হচ্ছে…" : "লগআউট"}
                      </button>
                    </motion.div>
                    {logoutError && (
                      <p className="account-menu-error" role="alert">
                        লগআউট করা যায়নি। আবার চেষ্টা করুন।
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function ExchangeRateTopbar() {
  const { exchangeRates, rateStatus } = useCurrency();
  const rate = exchangeRates?.BDT;
  const rateText =
    rateStatus === "ready" && rate !== undefined
      ? `১ INR ≈ ${new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(rate)} BDT`
      : rateStatus === "loading"
        ? "মুদ্রার হার দেখা হচ্ছে…"
        : "মুদ্রার হার অনুপলব্ধ";

  return <span className="topbar-rate" aria-live="polite">{rateText}</span>;
}

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link className="brand" href="/">
              <span className="brand-mark">🏨</span>
              <span>India Hotel BD</span>
            </Link>
            <p>বাংলাদেশ থেকে ভারত ভ্রমণের জন্য হোটেল খোঁজা, মূল্য তুলনা ও বুকিং সহায়তা—এক জায়গায়।</p>
            <Link className="footer-explore" href="/hotels">
              হোটেল খুঁজুন <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="footer-col">
            <h4>জনপ্রিয় গন্তব্য</h4>
            <div className="footer-links">
              <Link href="/hotels">সব হোটেল</Link>
              <Link href="/hotels?city=Kolkata">কলকাতা</Link>
              <Link href="/hotels?city=Jaipur">জয়পুর</Link>
            </div>
          </div>
          <div className="footer-col">
            <h4>সহায়তা</h4>
            <div className="footer-links">
              <Link href="/about">যোগাযোগ</Link>
              <Link href="/#about">বুকিং সহায়তা</Link>
              <Link href="/about">আমাদের সম্পর্কে</Link>
            </div>
          </div>
          <div className="footer-col">
            <h4>সেবার সুবিধা</h4>
            <div className="footer-links">
              <span>বুকিংয়ের আগে স্পষ্ট মূল্য</span>
              <span>সহজে হোটেল খোঁজা ও তুলনা</span>
              <span>ড্যাশবোর্ডে বুকিং পরিচালনা</span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} India Hotel BD. সর্বস্বত্ব সংরক্ষিত।</span>
          <span>বাংলাদেশি ভ্রমণকারীদের জন্য ভারত ভ্রমণ সহায়তা</span>
        </div>
      </div>
    </footer>
  );
}

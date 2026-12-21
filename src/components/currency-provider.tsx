"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type Currency = "BDT" | "INR" | "USD";
const currencySymbols: Record<Currency, string> = { BDT: "৳", INR: "₹", USD: "$" };

type CurrencyContextValue = {
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  exchangeRates: Record<Currency, number> | null;
  formatPrice: (inr: number, maximumFractionDigits?: number) => string;
  formatInrPrice: (amount: number, maximumFractionDigits?: number) => string;
  rateStatus: "loading" | "ready" | "error";
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>("BDT");
  const [exchangeRates, setExchangeRates] = useState<Record<Currency, number> | null>(null);
  const [rateStatus, setRateStatus] = useState<CurrencyContextValue["rateStatus"]>("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/exchange-rates", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Exchange rates are unavailable.");
        const rates = data.rates as Record<Currency, number>;
        if (
          !Number.isFinite(rates.BDT) || rates.BDT <= 0 ||
          !Number.isFinite(rates.INR) || rates.INR !== 1 ||
          !Number.isFinite(rates.USD) || rates.USD <= 0
        ) {
          throw new Error("ExchangeRate-API returned invalid rates.");
        }
        setExchangeRates({ BDT: rates.BDT, INR: rates.INR, USD: rates.USD });
        setRateStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setRateStatus("error");
      });
    return () => controller.abort();
  }, []);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      rateStatus,
      exchangeRates,
      setCurrency(next) {
        setCurrencyState(next);
      },
      formatInrPrice(amount, maximumFractionDigits = 0) {
        const formatted = new Intl.NumberFormat("en-IN", {
          maximumFractionDigits,
        }).format(amount);
        return `₹ ${formatted}`;
      },
      formatPrice(inr, maximumFractionDigits = 0) {
        const rate = exchangeRates?.[currency];
        if (rate === undefined) return `${currencySymbols[currency]} —`;
        const amount = inr * rate;
        const formatted = new Intl.NumberFormat(
          currency === "BDT" ? "bn-BD" : "en-IN",
          { maximumFractionDigits },
        ).format(amount);
        return `${currencySymbols[currency]} ${formatted}`;
      },
    }),
    [currency, exchangeRates, rateStatus],
  );
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (!context) throw new Error("useCurrency must be used inside CurrencyProvider.");
  return context;
}

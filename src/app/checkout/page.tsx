import { Suspense } from "react";
import { CheckoutForm } from "@/components/checkout-form";
import { getMfsPaymentMethods, isManualMfsConfigured } from "@/lib/manual-mfs";
import { isPaymentMethodConfigured } from "@/lib/payment-config";
import { isSSLCommerzSandboxConfigured } from "@/lib/sslcommerz";

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  const demoPaymentEnabled =
    process.env.NODE_ENV !== "production" && process.env.DEMO_PAYMENT_ENABLED === "true";
  const manualMfsRequested = process.env.MFS_MANUAL_PAYMENTS_ENABLED === "true";
  const mfsPaymentMethods = getMfsPaymentMethods();
  const manualMfsEnabled = isManualMfsConfigured();
  const manualMfsSetupMessage = manualMfsRequested && !manualMfsEnabled
    ? !(["BKASH", "NAGAD", "ROCKET"] as const).every(isPaymentMethodConfigured)
      ? "সেটিংসে bKash, Nagad ও Rocket-এর সঠিক গ্রহণকারী নম্বর না বসানো পর্যন্ত টাকা পাঠাবেন না।"
      : "EXCHANGERATE_API_KEY সেট না হওয়া পর্যন্ত নির্ভরযোগ্য BDT পরিমাণ দেখানো যাবে না।"
    : undefined;
  return (
    <Suspense fallback={<div className="container loading-box">চেকআউট লোড হচ্ছে…</div>}>
      <CheckoutForm
        demoPaymentEnabled={demoPaymentEnabled}
        sandboxPaymentEnabled={isSSLCommerzSandboxConfigured()}
        manualMfsEnabled={manualMfsEnabled}
        mfsPaymentMethods={manualMfsEnabled ? mfsPaymentMethods : undefined}
        manualMfsSetupMessage={manualMfsSetupMessage}
      />
    </Suspense>
  );
}

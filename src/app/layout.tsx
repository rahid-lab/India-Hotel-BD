import type { Metadata } from "next";
import { Inter, Noto_Sans_Bengali, Playfair_Display } from "next/font/google";
import "./globals.css";
import { ExchangeRateTopbar, SiteFooter, SiteHeader } from "@/components/site-shell";
import { CurrencyProvider } from "@/components/currency-provider";
import { RevealOnScroll } from "@/components/reveal-on-scroll";
import PageTransition from "@/components/ui/PageTransition";
import { Toaster } from "@/components/ui/Toaster";

const notoSansBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-noto-sans-bengali",
});

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-playfair-display",
});

export const metadata: Metadata = {
  title: "India Hotel BD | ভারত ভ্রমণের নির্ভরযোগ্য বুকিং",
  description:
    "বাংলাদেশি ভ্রমণকারীদের জন্য ভারতের হোটেল খুঁজুন, তুলনা করুন এবং সহজে বুক করুন।",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn">
      <body
        className={`${notoSansBengali.variable} ${inter.variable} ${playfairDisplay.variable}`}
        suppressHydrationWarning
      >
        <CurrencyProvider>
          <div className="topbar">
            <div className="container topbar-inner">
              <span className="topbar-tagline">বাংলাদেশি ভ্রমণকারীদের জন্য বিশ্বস্ত ভারত হোটেল বুকিং</span>
              <ExchangeRateTopbar />
            </div>
          </div>
          <SiteHeader />
          <main>
            <PageTransition>{children}</PageTransition>
          </main>
          <Toaster />
          <SiteFooter />
          <RevealOnScroll />
        </CurrencyProvider>
      </body>
    </html>
  );
}

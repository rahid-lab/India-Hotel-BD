import Link from "next/link";
import { redirect } from "next/navigation";
import { SearchForm } from "@/components/search-form";
import { FeaturedHotels } from "@/components/featured-hotels";

const destinations = [
  {
    name: "কলকাতা",
    count: "৪২+ থাকার জায়গা",
    city: "Kolkata",
    image: "https://images.unsplash.com/photo-1558431382-27e303142255?auto=format&fit=crop&w=800&q=85",
  },
  {
    name: "জয়পুর",
    count: "২৮+ থাকার জায়গা",
    city: "Jaipur",
    image: "https://images.unsplash.com/photo-1599661046827-dacff0c0f09a?auto=format&fit=crop&w=800&q=85",
  },
  {
    name: "উদয়পুর",
    count: "১৯+ থাকার জায়গা",
    city: "Udaipur",
    image: "https://images.unsplash.com/photo-1602643163983-ed0babc39797?auto=format&fit=crop&w=800&q=85",
  },
  {
    name: "দিল্লি",
    count: "৫৬+ থাকার জায়গা",
    city: "Delhi",
    image: "https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=800&q=85",
  },
];

const features = [
  { icon: "🛂", title: "বাংলাদেশি ভ্রমণকারীদের জন্য", body: "ভারত ভ্রমণের জন্য হোটেল তথ্য ও বুকিং সহায়তা।" },
  { icon: "৳", title: "স্বচ্ছ মূল্য", body: "আগেই দাম দেখুন—কোনো লুকানো চার্জ নয়।" },
  { icon: "✓", title: "নির্ভরযোগ্য হোটেল", body: "যাচাইকৃত তথ্য ও অতিথিদের রেটিং দেখে বেছে নিন।" },
  { icon: "↗", title: "সহজ বুকিং", body: "সহজ ধাপে বুকিং করুন এবং ড্যাশবোর্ডে পরিচালনা করুন।" },
];

type HomeProps = {
  searchParams: Promise<{
    code?: string | string[];
    next?: string | string[];
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  if (typeof params.code === "string") {
    const callbackParams = new URLSearchParams({ code: params.code });
    if (typeof params.next === "string") {
      callbackParams.set("next", params.next);
    }
    redirect(`/auth/callback?${callbackParams.toString()}`);
  }

  return (
    <>
      <section className="hero">
        <div className="hero-image" />
        <div className="container hero-content">
          <span className="eyebrow hero-animate hero-delay-1">আপনার ভারত ভ্রমণ, আরও নিশ্চিন্ত</span>
          <h1 className="hero-animate hero-delay-2">ভারত ঘুরুন,<br />থাকুন নিজের মতো।</h1>
          <p className="hero-animate hero-delay-3">কলকাতা থেকে কাশ্মীর—আপনার ভ্রমণের জন্য সঠিক হোটেল খুঁজুন, তুলনা করুন এবং সহজে বুক করুন।</p>
          <div className="hero-animate hero-delay-4"><SearchForm /></div>
        </div>
      </section>

      <section className="section" id="destinations">
        <div className="container">
          <div className="section-heading" data-reveal>
            <div>
              <span className="kicker">জনপ্রিয় গন্তব্য</span>
              <h2>আপনার পরের গল্প, কোন শহরে?</h2>
              <p>পরিচিত শহর থেকে নতুন আবিষ্কার—বাংলাদেশি ভ্রমণকারীদের পছন্দের গন্তব্যে খুঁজে নিন স্বাচ্ছন্দ্যের থাকার ঠিকানা।</p>
            </div>
          </div>
          <div className="destination-grid">
            {destinations.map((destination, index) => (
              <Link
                className="destination"
                href={`/hotels?city=${destination.city}`}
                key={destination.city}
                data-reveal
                data-reveal-delay={index * 90}
              >
                <span
                  className="destination-art"
                  style={{ backgroundImage: `url("${destination.image}")` }}
                  aria-hidden="true"
                />
                <div className="destination-copy">
                  <strong>{destination.name}</strong>
                  <span>{destination.count}</span>
                  <span className="destination-action">ঘুরে দেখুন <span aria-hidden="true">→</span></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-soft">
        <div className="container"><FeaturedHotels /></div>
      </section>

      <section className="section" id="about">
        <div className="container">
          <div className="section-heading" data-reveal>
            <div>
              <span className="kicker">কেন India Hotel BD</span>
              <h2>ভ্রমণের শুরু হোক নিশ্চিন্তে</h2>
            </div>
          </div>
          <div className="feature-grid">
            {features.map((feature, index) => (
              <article className="feature-card" key={feature.title} data-reveal data-reveal-delay={index * 90}>
                <div className="feature-icon">{feature.icon}</div>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
          <div className="trust-strip" style={{ marginTop: 24 }} data-reveal>
            <div><strong>আপনার পরের যাত্রার জন্য প্রস্তুত?</strong><p>পছন্দের শহর খুঁজে আজই হোটেল দেখুন।</p></div>
            <div className="trust-points"><span>✓ সহজে অ্যাকাউন্ট খোলা</span><span>✓ সহজ বুকিং পরিচালনা</span></div>
            <Link className="btn btn-primary" href="/hotels">হোটেল খুঁজুন →</Link>
          </div>
        </div>
      </section>
    </>
  );
}

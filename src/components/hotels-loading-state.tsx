import Link from "next/link";
import HotelCardSkeleton from "@/components/ui/HotelCardSkeleton";

const skeletonItems = Array.from({ length: 6 }, (_, index) => index);
const amenityLabels = ["ওয়াই-ফাই", "সুইমিং পুল", "রেস্তোরাঁ", "জিম", "পার্কিং", "সকালের নাশতা"];

export default function HotelsLoadingState() {
  return (
    <>
      <div className="page-head container">
        <div className="breadcrumbs">
          <Link href="/">হোম</Link>
          <span>›</span>
          <span>হোটেল</span>
        </div>
        <h1>সব হোটেল</h1>
        <p>পছন্দের থাকার জায়গাটি বেছে নিন—সব দাম প্রতি রাতের।</p>
      </div>
      <section className="container results-layout" aria-busy="true">
        <aside className="filter-panel" aria-label="হোটেল ফিল্টার লোড হচ্ছে">
          <h2>⌕&nbsp; ফিল্টার</h2>
          <form className="filter-group" aria-label="অবস্থান ফিল্টার">
            <h3>📍 অবস্থান</h3>
            <div className="field">
              <label htmlFor="loading-filter-state">রাজ্য</label>
              <select id="loading-filter-state" disabled defaultValue="">
                <option value="">লোড হচ্ছে…</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="loading-filter-district">জেলা</label>
              <select id="loading-filter-district" disabled defaultValue="">
                <option value="">লোড হচ্ছে…</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="loading-filter-city">শহর</label>
              <select id="loading-filter-city" disabled defaultValue="">
                <option value="">লোড হচ্ছে…</option>
              </select>
            </div>
            <button className="btn btn-outline btn-block" type="button" disabled>
              অবস্থান ফিল্টার করুন
            </button>
          </form>
          <div className="filter-group">
            <h3>⭐ হোটেলের রেটিং</h3>
            {[5, 4, 3].map((rating) => (
              <label className="check-row" key={rating}>
                <input type="radio" name="loading-stars" disabled />
                {"★".repeat(rating)}{"☆".repeat(5 - rating)} {rating} স্টার
              </label>
            ))}
            <label className="check-row">
              <input type="radio" name="loading-stars" disabled />
              সব রেটিং
            </label>
          </div>
          <div className="filter-group">
            <h3>🏨 সুবিধা</h3>
            {amenityLabels.map((amenity) => (
              <label className="check-row" key={amenity}>
                <input type="radio" name="loading-amenity" disabled />
                {amenity}
              </label>
            ))}
            <label className="check-row">
              <input type="radio" name="loading-amenity" disabled />
              সব সুবিধা
            </label>
          </div>
          <button className="btn btn-ghost" type="button" disabled>
            ↺ ফিল্টার রিসেট করুন
          </button>
        </aside>
        <div>
          <div className="results-top">
            <p><strong>হোটেল লোড হচ্ছে…</strong></p>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              সাজান:
              <select className="sort-select" disabled defaultValue="popular">
                <option value="popular">জনপ্রিয়</option>
              </select>
            </label>
          </div>
          <div className="hotel-list" aria-label="হোটেল লোড হচ্ছে">
            {skeletonItems.map((item) => <HotelCardSkeleton key={item} />)}
          </div>
        </div>
      </section>
    </>
  );
}

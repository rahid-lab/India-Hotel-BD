import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, ShieldCheck } from "lucide-react";
import { ensureSeeded, serializeHotel } from "@/lib/hotels";
import { prisma } from "@/lib/prisma";
import { HotelBookingPanel } from "@/components/hotel-booking-panel";
import { HotelImageGallery } from "@/components/hotel-image-gallery";
import { getAmenityLabel } from "@/lib/hotel-amenities";

export const dynamic = "force-dynamic";

export default async function HotelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await ensureSeeded();
  const hotelRecord = await prisma.hotel.findFirst({
    where: {
      OR: [{ slug }, { id: slug }],
      ...(process.env.NODE_ENV === "production" || process.env.DEMO_HOTELS_ENABLED !== "true"
        ? { source: { not: "demo" } }
        : {}),
    },
    include: { rooms: true },
  });
  if (!hotelRecord) notFound();
  const hotel = serializeHotel(hotelRecord);

  return (
    <>
      <div className="container page-head">
        <div className="breadcrumbs"><Link href="/">হোম</Link><span>›</span><Link href="/hotels">হোটেল</Link><span>›</span><span>{hotel.name}</span></div>
      </div>
      <HotelImageGallery images={hotel.images} hotelName={hotel.name} />
      <div className="container detail-content">
        <div className="detail-main">
          {hotel.verified && (
            <span className="verified-badge" style={{ position: "static" }}><ShieldCheck size={14} /> যাচাইকৃত হোটেল</span>
          )}
          <h1>{hotel.name}</h1>
          <div className="hotel-location"><MapPin size={14} style={{ verticalAlign: "middle" }} /> {hotel.district ? `${hotel.district}, ` : ""}{hotel.city}{hotel.state ? `, ${hotel.state}` : ""}</div>
          <div className="stars">
            {"★".repeat(hotel.starRating)}{"☆".repeat(5 - hotel.starRating)} &nbsp;
            {hotel.rating > 0
              ? `${hotel.rating.toFixed(1)} / 10 · ${hotel.reviewCount} অতিথির মতামত`
              : "রেটিং পাওয়া যায়নি"}
          </div>
          {hotel.source === "custom" && <p className="lead">{hotel.description}</p>}
          <section className="detail-section">
            <h2>ঠিকানা</h2>
            <p className="hotel-location" style={{ lineHeight: 1.8 }}>
              {[hotel.address, hotel.city, hotel.state].filter(Boolean).join(", ")}
            </p>
          </section>
          <section className="detail-section">
            <h2>হোটেলের সুবিধা</h2>
            <div className="amenity-grid">{hotel.amenities.map((amenity) => <div className="amenity-chip" key={amenity}>✓ &nbsp;{getAmenityLabel(amenity)}</div>)}</div>
          </section>
          <section className="detail-section">
            <h2>রুম নির্বাচন করুন</h2>
            {hotel.rooms.map((room) => (
              <div className="room-row" key={room.id}>
                <div>
                  <h3>{room.name}</h3>
                  <p>{hotel.source === "custom" ? `${room.description} · ` : ""}সর্বোচ্চ {room.maxGuests} জন</p>
                </div>
                <div className="room-price"><strong>₹ {new Intl.NumberFormat("en-IN").format(room.basePriceINR)}</strong><span className="hotel-location">প্রতি রাত</span></div>
              </div>
            ))}
          </section>
        </div>
        <HotelBookingPanel hotel={hotel} />
      </div>
    </>
  );
}

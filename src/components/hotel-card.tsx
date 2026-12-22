"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { MapPin, ShieldCheck, Wifi, Utensils, Waves, Dumbbell, CarFront, Sparkles } from "lucide-react";
import { useCurrency } from "@/components/currency-provider";
import { HOTEL_IMAGE_PLACEHOLDER, shouldUnoptimizeImage } from "@/lib/hotel-images";
import { getAmenityLabel } from "@/lib/hotel-amenities";

export type HotelRoom = {
  id: string;
  name: string;
  description: string;
  basePriceINR: number;
  maxGuests: number;
  totalRooms: number;
};

export type Hotel = {
  id: string;
  slug: string;
  name: string;
  nameBn: string;
  state: string;
  district: string;
  city: string;
  address: string;
  description: string;
  starRating: number;
  rating: number;
  reviewCount: number;
  image: string;
  images?: string[];
  amenities: string[];
  verified: boolean;
  source?: string;
  markupPercent?: number;
  snapshotIsCached?: boolean;
  createdAt?: Date | string;
  rooms: HotelRoom[];
};

export type HotelCardData = Pick<
  Hotel,
  | "id"
  | "slug"
  | "name"
  | "district"
  | "city"
  | "starRating"
  | "rating"
  | "reviewCount"
  | "image"
  | "amenities"
  | "verified"
  | "source"
  | "snapshotIsCached"
> & {
  rooms: Pick<HotelRoom, "basePriceINR">[];
};

const amenityIcons = {
  WiFi: Wifi,
  "ওয়াই-ফাই": Wifi,
  Pool: Waves,
  Restaurant: Utensils,
  "রেস্তোরাঁ": Utensils,
  Gym: Dumbbell,
  "জিম": Dumbbell,
  Parking: CarFront,
  "পার্কিং": CarFront,
  Spa: Sparkles,
  "স্পা": Sparkles,
};

export function HotelCard({ hotel, priority = false }: { hotel: HotelCardData; priority?: boolean }) {
  const { formatPrice, formatInrPrice, rateStatus } = useCurrency();
  const router = useRouter();
  const lowestPrice = Math.min(...hotel.rooms.map((room) => room.basePriceINR));
  const sourceLabel = hotel.snapshotIsCached || (hotel.source && hotel.source !== "custom")
    ? "দাম যাচাই করুন"
    : "অতিথিদের জন্য উপযোগী";
  const displayPrice = rateStatus === "ready"
    ? formatPrice(lowestPrice)
    : formatInrPrice(lowestPrice);
  const coverImage = hotel.image || HOTEL_IMAGE_PLACEHOLDER;
  return (
    <article className="hotel-card">
      <Link
        className="hotel-photo"
        href={`/hotels/${hotel.slug}`}
        aria-label={`${hotel.name} – বিস্তারিত`}
      >
        <div className="hotel-photo-image">
          <Image
            src={coverImage}
            alt={hotel.name}
            fill
            sizes="(max-width: 760px) 100vw, 250px"
            preload={priority}
            unoptimized={shouldUnoptimizeImage(coverImage)}
            style={{ objectFit: "cover" }}
          />
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
        {hotel.verified && <span className="verified-badge"><ShieldCheck size={14} /> যাচাইকৃত</span>}
      </Link>
      <div className="hotel-info">
        <div className="hotel-info-main">
          <div className="hotel-info-top">
            <div className="hotel-title-block">
              <Link href={`/hotels/${hotel.slug}`}><h3>{hotel.name}</h3></Link>
              <div className="hotel-location"><MapPin size={13} style={{ verticalAlign: "middle" }} /> {hotel.district ? `${hotel.district}, ` : ""}{hotel.city}</div>
              <div className="stars" aria-label={`${hotel.starRating} তারকা হোটেল`}>{"★".repeat(hotel.starRating)}{"☆".repeat(5 - hotel.starRating)}</div>
            </div>
            <div className="rating-pill">
              {hotel.rating > 0 ? hotel.rating.toFixed(1) : "—"}
              <small>{hotel.rating > 0 ? `চমৎকার · ${hotel.reviewCount} অতিথির মতামত` : "রেটিং পাওয়া যায়নি"}</small>
            </div>
          </div>
          <div className="amenity-list">
            {hotel.amenities.slice(0, 4).map((amenity) => {
              const Icon = amenityIcons[amenity as keyof typeof amenityIcons];
              return <span className="amenity-chip" key={amenity}>{Icon ? <Icon size={13} /> : "✓"} {getAmenityLabel(amenity)}</span>;
            })}
          </div>
        </div>
        <div className="hotel-bottom">
          <div className="hotel-source">{sourceLabel}</div>
          <div className="hotel-offer">
            <div className="price">
              <span className="price-label">প্রতি রাত থেকে</span>
              <strong>{displayPrice}</strong>
              <small>{rateStatus === "ready"
                ? `করসহ · ≈ ₹ ${new Intl.NumberFormat("en-IN").format(lowestPrice)}`
                : "মূল মূল্য INR-এ"}</small>
            </div>
            <div className="price-actions">
              <Link className="btn btn-outline" href={`/hotels/${hotel.slug}`}>বিস্তারিত</Link>
              <button className="btn btn-primary btn-booking" onClick={() => router.push(`/hotels/${hotel.slug}`)}>
                বুক করুন →
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

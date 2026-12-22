import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import type { Hotel, HotelCardData } from "@/components/hotel-card";
import { ExchangeRateError, getExchangeRates } from "@/lib/exchange-rates";
import {
  isStayApiFreeTierLimitError,
  HotelSearchError,
  searchStayApiHotels,
  searchStayingApiHotels,
} from "@/lib/hotel-api";
import { applyMarkupToHotel } from "@/lib/markup";
import { prisma } from "@/lib/prisma";
import { getPrismaErrorDetails } from "@/lib/prisma-diagnostics";
import { ensureSeeded, serializeHotel } from "@/lib/hotels";
import { withPerformanceTiming } from "@/lib/performance";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type CachedHotelPage = {
  hotels: Hotel[] | HotelCardData[];
  total: number;
  warning?: string;
};

const hotelPageCache = new Map<string, { expiresAt: number; data: CachedHotelPage }>();
const HOTEL_PAGE_CACHE_TTL_MS = 15_000;
const HOTEL_PAGE_CACHE_MAX_ENTRIES = 100;

function getCachedHotelPage(key: string) {
  const cached = hotelPageCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    hotelPageCache.delete(key);
    return null;
  }
  hotelPageCache.delete(key);
  hotelPageCache.set(key, cached);
  return cached.data;
}

function setCachedHotelPage(key: string, data: CachedHotelPage) {
  const now = Date.now();
  for (const [cacheKey, entry] of hotelPageCache) {
    if (entry.expiresAt <= now) hotelPageCache.delete(cacheKey);
  }
  while (hotelPageCache.size >= HOTEL_PAGE_CACHE_MAX_ENTRIES) {
    const oldestKey = hotelPageCache.keys().next().value;
    if (oldestKey === undefined) break;
    hotelPageCache.delete(oldestKey);
  }
  hotelPageCache.set(key, { expiresAt: now + HOTEL_PAGE_CACHE_TTL_MS, data });
}

const querySchema = z.object({
  city: z.string().trim().min(1).max(80).optional(),
  state: z.string().trim().min(1).max(80).optional(),
  district: z.string().trim().min(1).max(80).optional(),
  source: z.enum(["custom"]).optional(),
  maxPrice: z.coerce.number().finite().min(0).max(100_000_000).default(0),
  stars: z.coerce.number().int().min(0).max(5).default(0),
  minRating: z.coerce.number().finite().min(0).max(10).default(0),
  amenity: z.string().trim().min(1).max(40).optional(),
  sort: z.enum(["popular", "newest", "rating", "price-low"]).default("popular"),
  checkIn: z.string().date().optional(),
  checkOut: z.string().date().optional(),
  guests: z.coerce.number().int().min(1).max(8).default(2),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
});

function includeDemoHotels() {
  return process.env.NODE_ENV !== "production" &&
    process.env.DEMO_HOTELS_ENABLED === "true";
}

function matchesLocation(value: string, filter: string) {
  return value.toLocaleLowerCase().includes(filter.toLocaleLowerCase());
}

function lowestPrice(hotel: Hotel) {
  return hotel.rooms.length
    ? Math.min(...hotel.rooms.map((room) => room.basePriceINR))
    : Number.POSITIVE_INFINITY;
}

function toHotelCardData(hotel: Hotel): HotelCardData {
  return {
    id: hotel.id,
    slug: hotel.slug,
    name: hotel.name,
    district: hotel.district,
    city: hotel.city,
    starRating: hotel.starRating,
    rating: hotel.rating,
    reviewCount: hotel.reviewCount,
    image: hotel.images?.[0] || hotel.image,
    amenities: hotel.amenities,
    verified: hotel.verified,
    source: hotel.source,
    snapshotIsCached: hotel.snapshotIsCached,
    rooms: hotel.rooms.map(({ basePriceINR }) => ({ basePriceINR })),
  };
}

function filterAndSortHotels(
  hotels: Hotel[],
  filters: {
    city?: string;
    state?: string;
    district?: string;
    maxPriceINR: number;
    stars: number;
    minRating: number;
    amenity?: string;
    sort: string;
  },
) {
  const matched = hotels.filter((hotel) =>
    (!filters.city || matchesLocation(hotel.city, filters.city)) &&
    (!filters.state || matchesLocation(hotel.state, filters.state)) &&
    (!filters.district || matchesLocation(hotel.district, filters.district)) &&
    (!filters.stars || hotel.starRating >= filters.stars) &&
    (!filters.minRating || hotel.rating >= filters.minRating) &&
    (!filters.amenity || hotel.amenities.includes(filters.amenity)) &&
    (!filters.maxPriceINR || lowestPrice(hotel) <= filters.maxPriceINR),
  );

  if (filters.sort === "rating") matched.sort((a, b) => b.rating - a.rating);
  else if (filters.sort === "price-low") matched.sort((a, b) => lowestPrice(a) - lowestPrice(b));
  else if (filters.sort === "newest") {
    matched.sort((a, b) =>
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    );
  }
  else matched.sort((a, b) => b.reviewCount - a.reviewCount);
  return matched;
}

async function saveSearchSnapshots(hotels: Hotel[]) {
  return prisma.$transaction(async (transaction) => {
    const savedHotels: Hotel[] = [];

    for (const hotel of hotels) {
      if (!hotel.rooms.length) continue;

      const hotelData = {
        name: hotel.name,
        nameBn: hotel.nameBn,
        state: hotel.state,
        district: hotel.district,
        city: hotel.city,
        address: hotel.address,
        description: hotel.description,
        starRating: hotel.starRating,
        rating: hotel.rating,
        reviewCount: hotel.reviewCount,
        image: hotel.image,
        images: JSON.stringify(hotel.images || (hotel.image ? [hotel.image] : [])),
        amenities: JSON.stringify(hotel.amenities),
        verified: false,
        source: hotel.source || "api",
      };
      const existingHotel = await transaction.hotel.findUnique({
        where: { slug: hotel.slug },
        include: { rooms: true },
      });
      const preserveAdminMetadata = Boolean(
        existingHotel && existingHotel.source !== "custom" && existingHotel.verified,
      );
      const savedHotel = await transaction.hotel.upsert({
        where: { slug: hotel.slug },
        create: { id: hotel.id, slug: hotel.slug, ...hotelData },
        update: preserveAdminMetadata ? { source: hotelData.source } : hotelData,
      });

      const savedRooms: Hotel["rooms"] = [];
      for (const offer of hotel.rooms) {
        const roomData = {
          name: offer.name,
          description: offer.description,
          basePriceINR: offer.basePriceINR,
          maxGuests: offer.maxGuests,
          totalRooms: offer.totalRooms,
        };
        const savedRoom = await transaction.roomType.upsert({
          where: { id: offer.id },
          create: { id: offer.id, hotelId: savedHotel.id, ...roomData },
          update: { hotelId: savedHotel.id, ...roomData },
        });
        savedRooms.push({ ...offer, id: savedRoom.id });
      }

      savedHotels.push({
        ...(preserveAdminMetadata && existingHotel ? serializeHotel(existingHotel) : hotel),
        id: savedHotel.id,
        source: savedHotel.source,
        rooms: savedRooms,
      });
    }

    return savedHotels;
  }, { maxWait: 10_000, timeout: 60_000 });
}

async function getHotels(request: Request) {
  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "হোটেল অনুসন্ধানের তথ্য সঠিক নয়।" }, { status: 400 });
  }
  const { city, state, district, source, maxPrice, stars, minRating, amenity, sort, checkIn, checkOut, guests, limit, offset = 0 } = parsed.data;
  if (Boolean(checkIn) !== Boolean(checkOut) || (checkIn && checkOut && checkOut <= checkIn)) {
    return NextResponse.json(
      { error: "চেক-ইন ও চেক-আউটের তারিখ সঠিকভাবে দিন।" },
      { status: 400 },
    );
  }
  if (checkIn && source !== "custom" && !city && !district && !state) {
    return NextResponse.json(
      { error: "লাইভ হোটেল খুঁজতে শহর, জেলা অথবা রাজ্য নির্বাচন করুন।" },
      { status: 400 },
    );
  }
  const cacheHeaders = checkIn && source !== "custom"
    ? { "Cache-Control": "private, no-store" }
    : { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120" };
  const cacheable = limit !== undefined && !(checkIn && source !== "custom");
  const cacheKey = JSON.stringify(parsed.data);
  if (cacheable) {
    const cachedPage = getCachedHotelPage(cacheKey);
    if (cachedPage) return NextResponse.json(cachedPage, { headers: cacheHeaders });
  }
  await ensureSeeded();

  let maxPriceINR = 0;
  if (maxPrice > 0) {
    try {
      maxPriceINR = maxPrice / (await withPerformanceTiming(
        "external.exchange-rates",
        getExchangeRates,
      )).BDT;
    } catch (error) {
      if (!(error instanceof ExchangeRateError)) throw error;
      return NextResponse.json(
        { error: "মূল্য ফিল্টারের জন্য বর্তমান মুদ্রার হার পাওয়া যায়নি।" },
        { status: error.status },
      );
    }
  }

  if (checkIn && checkOut && source !== "custom") {
    const customHotels = (await withPerformanceTiming(
      "db.hotel.custom-list",
      () => prisma.hotel.findMany({
        where: { source: "custom" },
        include: { rooms: true },
      }),
    )).map((hotel) => serializeHotel(hotel));

    let apiHotels: Hotel[] = [];
    let warning: string | undefined;
    let shouldSaveApiHotels = false;
    const useStayApi = Boolean(process.env.STAYAPI_KEY?.trim());
    const providerName = useStayApi ? "StayAPI" : "StayingAPI";
    try {
      const searchHotels = useStayApi ? searchStayApiHotels : searchStayingApiHotels;
      apiHotels = await withPerformanceTiming(
        `external.${providerName}.hotel-search`,
        () => searchHotels(city || district || state || "India", checkIn, checkOut, guests),
      );
      shouldSaveApiHotels = true;
    } catch (error) {
      if (error instanceof HotelSearchError && error.status === 400) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error(
        `${providerName} hotel search failed; checking saved provider snapshots:`,
        error instanceof Error ? error.message : "Unknown error",
      );
      const freeTierLimitReached = isStayApiFreeTierLimitError(error);
      const cachedHotels = (await withPerformanceTiming(
        "db.hotel.provider-snapshots",
        () => prisma.hotel.findMany({
          where: {
            source: useStayApi ? { startsWith: "StayAPI:" } : "api",
            ...(city ? { city: { contains: city } } : {}),
            ...(state ? { state: { contains: state } } : {}),
            ...(district ? { district: { contains: district } } : {}),
          },
          include: { rooms: true },
          orderBy: { reviewCount: "desc" },
          take: 100,
        }),
      )).map((hotel) => ({
        ...serializeHotel(hotel),
        snapshotIsCached: true,
      }));
      if (cachedHotels.length) {
        const markupRules = await prisma.markupRule.findMany({ where: { isActive: true } });
        apiHotels = cachedHotels.map((hotel) => applyMarkupToHotel(hotel, markupRules));
        warning = freeTierLimitReached
          ? "StayAPI-এর বিনামূল্যের অনুসন্ধান সীমা শেষ। আগের সংরক্ষিত ফল দেখানো হচ্ছে; সরাসরি দাম ও প্রাপ্যতা বদলে যেতে পারে। সীমা পুনরায় চালু হওয়া পর্যন্ত অপেক্ষা করুন বা পরিকল্পনা উন্নীত করুন।"
          : `লাইভ ${providerName} অনুসন্ধান এখন পাওয়া যাচ্ছে না; আগের সংরক্ষিত হোটেল ও মূল্যের তথ্য দেখানো হচ্ছে। দাম ও প্রাপ্যতা বদলে যেতে পারে।`;
      } else {
        warning = freeTierLimitReached
          ? "StayAPI-এর বিনামূল্যের অনুসন্ধান সীমা শেষ এবং এই এলাকার কোনো সংরক্ষিত হোটেল নেই। সীমা পুনরায় চালু হওয়া পর্যন্ত অপেক্ষা করুন বা StayAPI পরিকল্পনা উন্নীত করুন।"
          : `লাইভ ${providerName} অনুসন্ধান পাওয়া যায়নি এবং এই এলাকার কোনো সংরক্ষিত হোটেল নেই।`;
      }
    }

    if (apiHotels.length && shouldSaveApiHotels) {
      const savedApiHotels = await withPerformanceTiming(
        "db.hotel.save-snapshots",
        () => saveSearchSnapshots(apiHotels),
      );
      const markupRules = await prisma.markupRule.findMany({ where: { isActive: true } });
      apiHotels = savedApiHotels.map((hotel) => applyMarkupToHotel(hotel, markupRules));
    }

    const hotels = filterAndSortHotels(
      [...apiHotels, ...customHotels],
      { city, state, district, maxPriceINR, stars, minRating, amenity, sort },
    );
    const responseData: CachedHotelPage = {
      hotels: limit
        ? hotels.slice(offset, offset + limit).map(toHotelCardData)
        : hotels,
      total: hotels.length,
      ...(warning ? { warning } : {}),
    };
    if (cacheable) setCachedHotelPage(cacheKey, responseData);
    return NextResponse.json(responseData, { headers: cacheHeaders });
  }

  const baseWhere = {
    ...(city ? { city: { contains: city } } : {}),
    ...(state ? { state: { contains: state } } : {}),
    ...(district ? { district: { contains: district } } : {}),
  };
  const sourceFilters: Prisma.HotelWhereInput[] = source
    ? [{ source }]
    : [
        {
          source: process.env.NODE_ENV === "production"
            ? "custom"
            : includeDemoHotels()
              ? { in: ["custom", "demo"] }
              : "custom",
        },
        { source: "api" },
        { source: { startsWith: "StayAPI:" } },
      ];
  const orderBy = sort === "newest"
    ? { createdAt: "desc" as const }
    : sort === "rating"
      ? { rating: "desc" as const }
      : { reviewCount: "desc" as const };
  const hotelWhere = {
    OR: sourceFilters,
    ...baseWhere,
    ...(stars ? { starRating: { gte: stars } } : {}),
    ...(minRating ? { rating: { gte: minRating } } : {}),
    ...(amenity ? { amenities: { contains: amenity } } : {}),
    ...(maxPriceINR
      ? { rooms: { some: { basePriceINR: { lte: maxPriceINR } } } }
      : {}),
  };
  const hotels = await withPerformanceTiming(
    "db.hotel.list",
    () => prisma.hotel.findMany({
      where: hotelWhere,
      include: { rooms: true },
      orderBy,
    }),
  );
  const listedHotels = filterAndSortHotels(
    hotels.map((hotel) => ({
      ...serializeHotel(hotel),
      ...(hotel.source === "custom" || hotel.source === "demo"
        ? {}
        : { snapshotIsCached: true }),
    })),
    { city, state, district, maxPriceINR, stars, minRating, amenity, sort },
  );
  if (sort === "price-low") {
    listedHotels.sort((a, b) => lowestPrice(a) - lowestPrice(b));
  }
  const responseData: CachedHotelPage = {
    hotels: limit
      ? listedHotels.slice(offset, offset + limit).map(toHotelCardData)
      : listedHotels,
    total: listedHotels.length,
  };
  if (cacheable) setCachedHotelPage(cacheKey, responseData);
  return NextResponse.json(responseData, { headers: cacheHeaders });
}

export async function GET(request: Request) {
  try {
    return await getHotels(request);
  } catch (error) {
    console.error("Could not load hotel listings:", getPrismaErrorDetails(error));
    return NextResponse.json(
      { error: "হোটেলের তালিকা লোড করা যায়নি। সার্ভারের ডেটাবেস সংযোগ পরীক্ষা করুন।" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

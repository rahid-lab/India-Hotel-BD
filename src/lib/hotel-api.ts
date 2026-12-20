import { createHash } from "node:crypto";
import type { Hotel, HotelRoom } from "@/components/hotel-card";

type JsonRecord = Record<string, unknown>;

const STAYING_API_SEARCH_TIMEOUT_MS = 20_000;
const STAYING_API_REQUEST_TIMEOUT_MS = 8_000;
const STAYING_API_POLL_TIMEOUT_MS = 5_000;
const STAYAPI_REQUEST_TIMEOUT_MS = 8_000;

export class HotelSearchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "HotelSearchError";
  }
}

export function isStayApiFreeTierLimitError(error: unknown) {
  return error instanceof Error && error.message.includes("free_tier_limit_reached");
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readIdentifier(value: unknown) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function readNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  const parsed = Number(value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)?.[0]);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function makeSlug(hotelId: string, name: string, prefix = "stayapi") {
  const readableName = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const suffix = createHash("sha256").update(hotelId).digest("hex").slice(0, 12);
  return `${prefix}-${readableName || "hotel"}-${suffix}`;
}

function mapReviewScore(value: unknown) {
  const score = readNumber(value);
  if (score === undefined) return 0;
  const tenPointScore = score > 5 ? score : score * 2;
  return Math.round(Math.max(0, Math.min(10, tenPointScore)) * 10) / 10;
}

function mapReviewCount(value: unknown) {
  const count = readNumber(value);
  return count === undefined ? 0 : Math.max(0, Math.floor(count));
}

export function normalizeStayApiHotels(
  response: unknown,
  city: string,
  adults: number,
  nights: number,
): Hotel[] {
  if (
    !isRecord(response) ||
    response.success !== true ||
    !isRecord(response.data) ||
    !Array.isArray(response.data.hotels)
  ) {
    throw new HotelSearchError("StayAPI returned an unexpected hotel response.", 502);
  }

  const hotels: Hotel[] = [];
  for (const value of response.data.hotels) {
    if (!isRecord(value) || value.is_sold_out === true) continue;

    const name = readString(value.name);
    const hotelId = readIdentifier(value.hotel_id);
    const price = isRecord(value.price) ? value.price : {};
    const totalPrice = readNumber(price.amount);
    if (!name || !hotelId || totalPrice === undefined || totalPrice <= 0) continue;

    const currency = readString(price.currency) || readString(value.currency_code);
    if (!currency) {
      throw new HotelSearchError("StayAPI did not include a currency for a hotel price.", 502);
    }
    if (currency.toUpperCase() !== "INR") {
      throw new HotelSearchError(
        `StayAPI returned ${currency}; only INR prices are supported for these hotel listings.`,
        502,
      );
    }

    const rating = isRecord(value.rating) ? value.rating : {};
    const ratingScore = readNumber(rating.score);
    const reviewCount = readNumber(rating.review_count);
    const room: HotelRoom = {
      id: `${makeSlug(hotelId, name)}-room`,
      name: readString(value.room_name) || "StayAPI মূল্য",
      description: value.free_cancellation === true
        ? "StayAPI-তে বিনামূল্যে বাতিলের সুবিধা দেখানো হয়েছে।"
        : "StayAPI-তে প্রদর্শিত মূল্য।",
      basePriceINR: Math.round((totalPrice / nights) * 100) / 100,
      maxGuests: adults,
      totalRooms: 1,
    };

    hotels.push({
      id: makeSlug(hotelId, name),
      slug: makeSlug(hotelId, name),
      name,
      nameBn: name,
      state: readString(value.state) || readString(value.state_name) || "",
      district: readString(value.district) || readString(value.district_name) ||
        readString(value.area) || readString(value.display_location) || "",
      city: readString(value.city) || city,
      address: readString(value.address) || readString(value.city) || city,
      description: `Booking.com-এ ${nights} রাতের জন্য দেখানো মূল্য।`,
      starRating: Math.max(0, Math.min(5, Math.round(readNumber(value.star_rating) || 0))),
      rating: mapReviewScore(ratingScore),
      reviewCount: mapReviewCount(reviewCount),
      image: readString(value.image_url) || "",
      amenities: [],
      verified: false,
      source: "StayAPI: Booking.com",
      rooms: [room],
    });
  }

  return hotels;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function apiOrigin() {
  const configuredUrl = process.env.STAYAPI_BASE_URL?.trim() || "https://api.stayapi.com";
  try {
    const url = new URL(configuredUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "api.stayapi.com" ||
      url.port ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error("Invalid StayAPI origin");
    }
    return url.origin;
  } catch {
    throw new HotelSearchError(
      "STAYAPI_BASE_URL must use the official HTTPS api.stayapi.com origin.",
      503,
    );
  }
}

function providerMessage(payload: unknown) {
  if (!isRecord(payload)) return undefined;
  if (isRecord(payload.error)) {
    return readString(payload.error.message) || readString(payload.error.detail);
  }
  return readString(payload.error) || readString(payload.message) || readString(payload.detail);
}

async function requestStayApi(url: URL, apiKey: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "x-api-key": apiKey,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(STAYAPI_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new HotelSearchError("StayAPI request timed out.", 504);
    }
    throw new HotelSearchError("Could not reach StayAPI.", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new HotelSearchError("StayAPI returned an invalid response.", 502);
  }

  if (!response.ok) {
    const status = response.status === 429 ? 429 : 502;
    throw new HotelSearchError(
      providerMessage(payload) || `StayAPI request failed with status ${response.status}.`,
      status,
    );
  }
  return payload;
}

export async function searchStayApiHotels(
  city: string,
  checkIn: string,
  checkOut: string,
  adults: number,
): Promise<Hotel[]> {
  const normalizedCity = city.trim();
  if (!normalizedCity) throw new HotelSearchError("হোটেল খুঁজতে শহর নির্বাচন করুন।", 400);
  if (!isValidDate(checkIn) || !isValidDate(checkOut) || checkOut <= checkIn) {
    throw new HotelSearchError("সঠিক চেক-ইন ও চেক-আউটের তারিখ দিন।", 400);
  }
  if (checkIn < new Date().toISOString().slice(0, 10)) {
    throw new HotelSearchError("চেক-ইনের তারিখ পেরিয়ে যাওয়া যাবে না।", 400);
  }
  if (!Number.isInteger(adults) || adults < 1 || adults > 8) {
    throw new HotelSearchError("অতিথির সংখ্যা ১ থেকে ৮-এর মধ্যে হতে হবে।", 400);
  }

  const apiKey = process.env.STAYAPI_KEY?.trim();
  if (!apiKey) throw new HotelSearchError("STAYAPI_KEY is not configured.", 503);

  const origin = apiOrigin();
  const destinationUrl = new URL("/v1/booking/destinations/lookup", origin);
  destinationUrl.search = new URLSearchParams({
    query: normalizedCity,
    language: "en-us",
  }).toString();
  const destination = await requestStayApi(destinationUrl, apiKey);
  if (!isRecord(destination) || destination.success !== true) {
    throw new HotelSearchError(
      providerMessage(destination) || `StayAPI could not find a destination for ${normalizedCity}.`,
      404,
    );
  }
  const destinationId = readIdentifier(destination.dest_id);
  if (!destinationId) {
    throw new HotelSearchError("StayAPI did not return a destination ID.", 502);
  }

  const checkInTime = new Date(`${checkIn}T00:00:00.000Z`).getTime();
  const checkOutTime = new Date(`${checkOut}T00:00:00.000Z`).getTime();
  const nights = (checkOutTime - checkInTime) / 86_400_000;
  const searchUrl = new URL("/v1/booking/search", origin);
  searchUrl.search = new URLSearchParams({
    dest_id: destinationId,
    dest_type: readString(destination.dest_type) || "CITY",
    checkin: checkIn,
    checkout: checkOut,
    adults: String(adults),
    rooms: "1",
    rows_per_page: "25",
    market: "IN",
    language: "en-us",
    currency: "INR",
  }).toString();
  const response = await requestStayApi(searchUrl, apiKey);
  return normalizeStayApiHotels(response, normalizedCity, adults, nights);
}

function getStayingApiHotels(response: unknown): unknown[] {
  if (Array.isArray(response)) return response;
  if (!isRecord(response)) {
    throw new HotelSearchError("StayingAPI returned an unexpected hotel response.", 502);
  }
  if (response.success === false || response.error) {
    throw new HotelSearchError(
      providerMessage(response) || "StayingAPI hotel search failed.",
      502,
    );
  }

  const data = isRecord(response.data) ? response.data : undefined;
  const candidates = [
    response.data,
    response.hotels,
    response.results,
    response.properties,
    data?.hotels,
    data?.results,
    data?.properties,
    data?.data,
  ];
  const hotels = candidates.find(Array.isArray);
  if (!Array.isArray(hotels)) {
    throw new HotelSearchError("StayingAPI returned an unexpected hotel response.", 502);
  }
  return hotels;
}

function mapScaledRating(value: unknown, scale: unknown) {
  const score = readNumber(value);
  const maxScore = readNumber(scale);
  if (score === undefined) return 0;
  if (maxScore === undefined || maxScore <= 0) return mapReviewScore(score);
  return Math.round(Math.max(0, Math.min(10, (score / maxScore) * 10)) * 10) / 10;
}

export function normalizeStayingApiHotels(
  response: unknown,
  city: string,
  guests: number,
  nights: number,
): Hotel[] {
  if (!Number.isInteger(nights) || nights < 1) {
    throw new HotelSearchError("সঠিক চেক-ইন ও চেক-আউটের তারিখ দিন।", 400);
  }

  const hotels: Hotel[] = [];
  for (const value of getStayingApiHotels(response)) {
    if (!isRecord(value)) continue;
    const name = readString(value.name);
    if (!name) continue;

    const location = isRecord(value.location) ? value.location : {};
    const cityName = readString(value.city) || readString(location.city) || city;
    const platform = readString(value.platform) || "booking";
    const providerId = readIdentifier(value.id) ||
      `${platform}-${readIdentifier(value.platformListingId) || `${name}:${cityName}`}`;
    const slug = makeSlug(providerId, name, "stayingapi");
    const price = isRecord(value.price) ? value.price : {};
    const totalPrice = readNumber(price.totalPrice);
    const nightlyPrice = readNumber(price.nightlyPrice) ??
      (totalPrice === undefined ? undefined : totalPrice / nights);
    if (nightlyPrice === undefined || nightlyPrice <= 0) continue;

    const currency = readString(price.currency);
    if (!currency) {
      throw new HotelSearchError("StayingAPI did not include a currency for a hotel price.", 502);
    }
    if (currency.toUpperCase() !== "INR") {
      throw new HotelSearchError(
        `StayingAPI returned ${currency}; only INR prices are supported for these hotel listings.`,
        502,
      );
    }

    const images = Array.isArray(value.images)
      ? value.images.filter((image): image is string => typeof image === "string" && Boolean(image.trim()))
      : [];
    const amenities = Array.isArray(value.amenities)
      ? value.amenities.flatMap((item) => {
          if (typeof item === "string" && item.trim()) return [item.trim()];
          return [];
        })
      : [];
    const amenityLabels: Record<string, string> = {
      air_conditioning: "Air conditioning",
      breakfast: "Breakfast",
      gym: "Gym",
      parking_free: "Parking",
      pool: "Pool",
      spa: "Spa",
      wifi: "WiFi",
    };
    const normalizedAmenities = amenities.map((amenity) =>
      amenityLabels[amenity] || amenity,
    );
    const region = readString(location.region) || "";
    const room: HotelRoom = {
      id: `${slug}-room`,
      name: `${platform === "booking" ? "Booking.com" : platform} মূল্য`,
      description: `${platform === "booking" ? "Booking.com" : platform}-এ দেখানো রুমের মূল্য।`,
      basePriceINR: Math.round(nightlyPrice * 100) / 100,
      maxGuests: Math.max(1, Math.min(8, Math.floor(readNumber(value.maxOccupancy) || guests))),
      totalRooms: 1,
    };

    hotels.push({
      id: slug,
      slug,
      name,
      nameBn: name,
      state: region,
      district: "",
      city: cityName,
      address: [cityName, region, readString(location.country)].filter(Boolean).join(", "),
      description: `${platform === "booking" ? "Booking.com" : platform}-এ ${nights} রাতের জন্য দেখানো মূল্য।`,
      starRating: Math.max(0, Math.min(5, Math.round(
        readNumber(value.starRating) || 0,
      ))),
      rating: mapScaledRating(value.guestRating, value.ratingScale),
      reviewCount: mapReviewCount(value.reviewCount),
      image: images[0] || "",
      images,
      amenities: normalizedAmenities,
      verified: false,
      source: "api",
      rooms: [room],
    });
  }

  return hotels;
}

async function requestStayingApi(
  url: URL,
  apiKey: string,
  timeoutMs = STAYING_API_REQUEST_TIMEOUT_MS,
): Promise<{ response: Response; payload: unknown }> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new HotelSearchError("হোটেলের তথ্য পেতে সময় বেশি লাগছে। পরে আবার চেষ্টা করুন।", 504);
    }
    throw new HotelSearchError("হোটেল অনুসন্ধান সেবায় সংযোগ করা যায়নি। পরে আবার চেষ্টা করুন।", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new HotelSearchError("হোটেল অনুসন্ধান সেবা থেকে সঠিক তথ্য পাওয়া যায়নি।", 502);
  }
  return { response, payload };
}

function getStayingApiRetryDelay(response: Response, fallbackMs: number) {
  const retryAfter = readNumber(response.headers.get("retry-after"));
  return retryAfter === undefined
    ? fallbackMs
    : Math.max(250, retryAfter * 1000);
}

async function resolveStayingApiSearch(
  initial: { response: Response; payload: unknown },
  apiKey: string,
  deadline: number,
): Promise<unknown> {
  let { response, payload } = initial;
  if (!response.ok) {
    throw new HotelSearchError(
      providerMessage(payload) || `হোটেল অনুসন্ধান সেবা অনুরোধটি গ্রহণ করেনি (ত্রুটি ${response.status})।`,
      response.status === 429 ? 429 : 502,
    );
  }
  if (response.status !== 202) return payload;

  const job = isRecord(payload) && isRecord(payload.data) ? payload.data : undefined;
  const jobId = readString(job?.jobId);
  const pollPath = readString(job?.pollUrl) ||
    (jobId ? `/v1/jobs/${encodeURIComponent(jobId)}` : undefined);
  if (!pollPath) {
    throw new HotelSearchError("হোটেল অনুসন্ধান সেবার ফল সংগ্রহ করা যাচ্ছে না।", 502);
  }
  const pollUrl = new URL(pollPath, "https://api.stayingapi.com");
  if (
    pollUrl.origin !== "https://api.stayingapi.com" ||
    !pollUrl.pathname.startsWith("/v1/jobs/")
  ) {
    throw new HotelSearchError("হোটেল অনুসন্ধান সেবা থেকে সঠিক ফলের ঠিকানা পাওয়া যায়নি।", 502);
  }

  let delayMs = getStayingApiRetryDelay(response, 2_000);
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, deadline - Date.now())));
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    ({ response, payload } = await requestStayingApi(
      pollUrl,
      apiKey,
      Math.min(STAYING_API_POLL_TIMEOUT_MS, remainingMs),
    ));
    if (!response.ok) {
      throw new HotelSearchError(
        providerMessage(payload) || `হোটেল অনুসন্ধান সেবা থেকে ফল পাওয়া যায়নি (ত্রুটি ${response.status})।`,
        response.status === 429 ? 429 : 502,
      );
    }

    const pollData = isRecord(payload) && isRecord(payload.data) ? payload.data : undefined;
    const status = readString(pollData?.status);
    if (status === "completed" && pollData && "result" in pollData) {
      return { data: pollData.result };
    }
    if (status === "failed") {
      const jobError = pollData && isRecord(pollData.error) ? pollData.error : undefined;
      throw new HotelSearchError(
        readString(jobError?.message) || "হোটেল অনুসন্ধান সম্পন্ন করা যায়নি।",
        502,
      );
    }
    if (status !== "pending" && status !== "running") {
      throw new HotelSearchError("হোটেল অনুসন্ধান সেবা থেকে অপ্রত্যাশিত অবস্থা পাওয়া গেছে।", 502);
    }
    delayMs = getStayingApiRetryDelay(response, 2_000);
  }
  throw new HotelSearchError("হোটেলের অনুসন্ধান ফল পেতে সময় বেশি লাগছে। পরে আবার চেষ্টা করুন।", 504);
}

export async function searchStayingApiHotels(
  city: string,
  checkIn: string,
  checkOut: string,
  guests: number,
): Promise<Hotel[]> {
  const normalizedCity = city.trim();
  if (!normalizedCity) throw new HotelSearchError("হোটেল খুঁজতে শহর নির্বাচন করুন।", 400);
  if (!isValidDate(checkIn) || !isValidDate(checkOut) || checkOut <= checkIn) {
    throw new HotelSearchError("সঠিক চেক-ইন ও চেক-আউটের তারিখ দিন।", 400);
  }
  if (checkIn < new Date().toISOString().slice(0, 10)) {
    throw new HotelSearchError("চেক-ইনের তারিখ পেরিয়ে যাওয়া যাবে না।", 400);
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 8) {
    throw new HotelSearchError("অতিথির সংখ্যা ১ থেকে ৮-এর মধ্যে হতে হবে।", 400);
  }

  const apiKey = process.env.STAYINGAPI_KEY?.trim();
  if (!apiKey) throw new HotelSearchError("STAYINGAPI_KEY is not configured.", 503);

  const checkInTime = new Date(`${checkIn}T00:00:00.000Z`).getTime();
  const checkOutTime = new Date(`${checkOut}T00:00:00.000Z`).getTime();
  const nights = (checkOutTime - checkInTime) / 86_400_000;
  const url = new URL("https://api.stayingapi.com/v1/search");
  const deadline = Date.now() + STAYING_API_SEARCH_TIMEOUT_MS;
  url.search = new URLSearchParams({
    location: normalizedCity,
    checkIn,
    checkOut,
    adults: String(guests),
    platforms: "booking",
    "propertyType[]": "hotel",
    limit: "10",
    currency: "INR",
  }).toString();
  const initial = await requestStayingApi(
    url,
    apiKey,
    Math.min(STAYING_API_REQUEST_TIMEOUT_MS, deadline - Date.now()),
  );
  const payload = await resolveStayingApiSearch(initial, apiKey, deadline);
  return normalizeStayingApiHotels(payload, normalizedCity, guests, nights);
}

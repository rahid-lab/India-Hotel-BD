import assert from "node:assert/strict";
import { loadEnvConfig } from "@next/env";
import {
  normalizeStayApiHotels,
  normalizeStayingApiHotels,
  searchStayApiHotels,
  searchStayingApiHotels,
} from "../src/lib/hotel-api";
import {
  applyMarkupToHotel,
  calculateMarkupINR,
  selectMarkupRule,
} from "../src/lib/markup";

loadEnvConfig(process.cwd());

const useLiveApi = process.argv.includes("--live");
const originalFetch = globalThis.fetch;
const originalApiKey = process.env.STAYAPI_KEY;
const originalBaseUrl = process.env.STAYAPI_BASE_URL;
const originalStayingApiKey = process.env.STAYINGAPI_KEY;

function dateOffset(days: number) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

async function testStayingApi() {
  process.env.STAYINGAPI_KEY = "stay_live_fixture_key";
  const originalMockFetch = globalThis.fetch;
  const properties = [
    {
      id: "stays_booking_test-1",
      platform: "booking",
      platformListingId: "test-1",
      name: "Kolkata StayingAPI Hotel",
      propertyType: "hotel",
      location: { city: "Kolkata", region: "West Bengal", country: "IN" },
      starRating: 4,
      guestRating: 8.6,
      ratingScale: 10,
      reviewCount: 21,
      maxOccupancy: 2,
      amenities: ["wifi", "pool"],
      images: ["https://example.com/stayingapi-hotel.jpg"],
      price: { currency: "INR", nightlyPrice: 2000, totalPrice: 6000, nights: 3 },
    },
    {
      id: "stays_booking_test-2",
      platform: "booking",
      platformListingId: "test-2",
      name: "Total Price Hotel",
      propertyType: "hotel",
      location: { city: "Kolkata", region: "West Bengal", country: "IN" },
      guestRating: 4.5,
      ratingScale: 5,
      reviewCount: 8,
      price: { currency: "INR", totalPrice: 10500, nights: 3 },
    },
  ];
  let searchCount = 0;
  let pollCount = 0;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input.toString());
    assert.equal(url.origin, "https://api.stayingapi.com");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer stay_live_fixture_key",
    );
    assert.equal(init?.cache, "no-store");

    if (url.pathname === "/v1/search") {
      assert.equal(url.searchParams.get("location"), "Kolkata");
      assert.equal(url.searchParams.get("checkIn"), dateOffset(14));
      assert.equal(url.searchParams.get("checkOut"), dateOffset(17));
      assert.equal(url.searchParams.get("adults"), "2");
      assert.equal(url.searchParams.get("platforms"), "booking");
      assert.equal(url.searchParams.get("propertyType[]"), "hotel");
      assert.equal(url.searchParams.get("limit"), "10");
      assert.equal(url.searchParams.get("currency"), "INR");
      searchCount += 1;
      if (searchCount === 1) return Response.json({ data: properties, meta: { currency: "INR" } });
      return Response.json({
        data: { jobId: "job_fixture", status: "pending", pollUrl: "/v1/jobs/job_fixture" },
      }, { status: 202, headers: { "retry-after": "0" } });
    }

    assert.equal(url.pathname, "/v1/jobs/job_fixture");
    pollCount += 1;
    if (pollCount === 1) {
      return Response.json({ data: { jobId: "job_fixture", status: "running" } }, {
        headers: { "retry-after": "0" },
      });
    }
    return Response.json({
      data: { jobId: "job_fixture", status: "completed", result: properties },
      meta: { currency: "INR" },
    });
  };

  try {
    const hotels = await searchStayingApiHotels(
      " Kolkata ",
      dateOffset(14),
      dateOffset(17),
      2,
    );
    assert.equal(hotels.length, 2);
    assert.equal(hotels[0].source, "api");
    assert.equal(hotels[0].rooms[0].basePriceINR, 2000);
    assert.equal(hotels[0].image, "https://example.com/stayingapi-hotel.jpg");
    assert.equal(hotels[1].rooms[0].basePriceINR, 3500);
    assert.equal(hotels[1].rating, 9);

    const asyncHotels = await searchStayingApiHotels(
      "Kolkata",
      dateOffset(14),
      dateOffset(17),
      2,
    );
    assert.equal(asyncHotels.length, 2);
    assert.equal(searchCount, 2);
    assert.equal(pollCount, 2);

    const rules = [
      { applyTo: "all", targetId: null, markupType: "fixed", value: 100 },
      { applyTo: "source", targetId: "api", markupType: "percentage", value: 5 },
      { applyTo: "district", targetId: "Kolkata", markupType: "percentage", value: 10 },
    ];
    const selectedRule = selectMarkupRule(rules, { id: "test-hotel", source: "api", district: "kolkata" });
    assert.equal(selectedRule?.applyTo, "district");
    assert.equal(calculateMarkupINR(2000, 3, selectedRule), 600);
    assert.equal(calculateMarkupINR(2000, 3, rules[0]), 300);
    const markedHotel = applyMarkupToHotel(hotels[0], rules.slice(0, 2));
    assert.equal(markedHotel.rooms[0].basePriceINR, 2100);
    assert.equal(hotels[0].rooms[0].basePriceINR, 2000);
  } finally {
    globalThis.fetch = originalMockFetch;
  }
}

async function main() {
  if (!useLiveApi) {
    process.env.STAYAPI_KEY = "fixture-only-key";
    process.env.STAYAPI_BASE_URL = "https://api.stayapi.com";
    let requestCount = 0;
    globalThis.fetch = async (input, init) => {
      const url = new URL(input.toString());
      assert.equal(new Headers(init?.headers).get("x-api-key"), "fixture-only-key");
      assert.equal(init?.cache, "no-store");
      requestCount += 1;

      if (url.pathname === "/v1/booking/destinations/lookup") {
        assert.equal(url.searchParams.get("query"), "Kolkata");
        return Response.json({
          success: true,
          dest_id: -123456,
          dest_type: "CITY",
        });
      }

      assert.equal(url.pathname, "/v1/booking/search");
      assert.equal(url.searchParams.get("dest_id"), "-123456");
      assert.equal(url.searchParams.get("dest_type"), "CITY");
      assert.equal(url.searchParams.get("checkin"), dateOffset(14));
      assert.equal(url.searchParams.get("checkout"), dateOffset(17));
      assert.equal(url.searchParams.get("adults"), "2");
      assert.equal(url.searchParams.get("rooms"), "1");
      assert.equal(url.searchParams.get("market"), "IN");
      assert.equal(url.searchParams.get("currency"), "INR");

      return Response.json({
        success: true,
        data: {
          hotels: [
            {
              hotel_id: "STAYAPI-TEST-1",
              name: "Kolkata Test Hotel",
              city: "Kolkata",
              state: "West Bengal",
              district: "Alipore",
              address: "Test Road, Kolkata",
              star_rating: 4,
              price: { amount: 25200, currency: "INR" },
              rating: { score: 8.6, review_count: 124 },
              image_url: "https://example.com/hotel.jpg",
              room_name: "Deluxe Room",
              free_cancellation: true,
              is_sold_out: false,
            },
            {
              hotel_id: "STAYAPI-TEST-2",
              name: "Second Kolkata Hotel",
              city: "Kolkata",
              star_rating: 3,
              price: { amount: 21300, currency: "INR" },
              rating: { score: 4.2, review_count: 45 },
              room_name: "Standard Room",
              is_sold_out: false,
            },
            {
              hotel_id: "STAYAPI-TEST-3",
              name: "Sold Out Hotel",
              price: { amount: 9000, currency: "INR" },
              is_sold_out: true,
            },
          ],
        },
      });
    };

    const originalMockFetch = globalThis.fetch;
    try {
      const hotels = await searchStayApiHotels(
        "Kolkata",
        dateOffset(14),
        dateOffset(17),
        2,
      );
      assert.equal(requestCount, 2);
      assert.equal(hotels.length, 2);
      assert.equal(hotels[0].name, "Kolkata Test Hotel");
      assert.equal(hotels[0].source, "StayAPI: Booking.com");
      assert.equal(hotels[0].state, "West Bengal");
      assert.equal(hotels[0].district, "Alipore");
      assert.equal(hotels[0].starRating, 4);
      assert.equal(hotels[0].reviewCount, 124);
      assert.equal(hotels[0].rooms[0].basePriceINR, 8400);
      assert.equal(hotels[0].rating, 8.6);
      assert.equal(hotels[0].rooms[0].name, "Deluxe Room");
      assert.equal(hotels[1].rooms[0].basePriceINR, 7100);

      const requestCountBeforeInvalidOrigin = requestCount;
      process.env.STAYAPI_BASE_URL = "http://api.stayapi.com";
      await assert.rejects(
        searchStayApiHotels("Kolkata", dateOffset(14), dateOffset(17), 2),
        /official HTTPS api\.stayapi\.com origin/,
      );
      process.env.STAYAPI_BASE_URL = "https://attacker.example";
      await assert.rejects(
        searchStayApiHotels("Kolkata", dateOffset(14), dateOffset(17), 2),
        /official HTTPS api\.stayapi\.com origin/,
      );
      assert.equal(requestCount, requestCountBeforeInvalidOrigin);

      assert.throws(
        () => normalizeStayApiHotels({
          success: true,
          data: {
            hotels: [{
              hotel_id: "missing-currency",
              name: "Missing Currency Hotel",
              price: { amount: 1000 },
            }],
          },
        }, "Kolkata", 2, 1),
        /did not include a currency/,
      );
    } finally {
      globalThis.fetch = originalMockFetch;
    }

    await testStayingApi();
  }

  try {
    assert.throws(
      () => normalizeStayingApiHotels({
        data: [{
          name: "Missing Currency Hotel",
          price: { nightlyPrice: 1000 },
        }],
      }, "Kolkata", 2, 1),
      /did not include a currency/,
    );

    if (useLiveApi && !originalApiKey) {
      throw new Error("Set STAYAPI_KEY in .env before running the live smoke test.");
    }

    if (useLiveApi) {
      const hotels = await searchStayApiHotels(
        "Kolkata",
        dateOffset(14),
        dateOffset(17),
        2,
      );
      assert.ok(hotels.length > 0, "Expected at least one hotel result.");
      console.log(`Live StayAPI test passed: ${hotels.length} hotel result(s).`);
      for (const hotel of hotels.slice(0, 3)) {
        console.log(`${hotel.name} — ₹${hotel.rooms[0].basePriceINR} — ${hotel.source}`);
      }
    } else {
      console.log("Mock StayAPI and StayingAPI tests passed.");
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.STAYAPI_KEY;
    else process.env.STAYAPI_KEY = originalApiKey;
    if (originalBaseUrl === undefined) delete process.env.STAYAPI_BASE_URL;
    else process.env.STAYAPI_BASE_URL = originalBaseUrl;
    if (originalStayingApiKey === undefined) delete process.env.STAYINGAPI_KEY;
    else process.env.STAYINGAPI_KEY = originalStayingApiKey;
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

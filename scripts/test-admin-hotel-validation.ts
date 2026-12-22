import assert from "node:assert/strict";
import { hotelUpdateSchema } from "../src/lib/admin-hotel-validation";

const locationOnly = hotelUpdateSchema.safeParse({
  state: "West Bengal",
  district: "Kolkata",
});
assert.equal(locationOnly.success, true);

const completeEdit = hotelUpdateSchema.safeParse({
  name: "Test Hotel",
  nameBn: "পরীক্ষা হোটেল",
  state: "West Bengal",
  district: "Kolkata",
  city: "Kolkata",
  address: "10 Park Street, Kolkata",
  description: "A hotel used for validation tests.",
  starRating: 0,
  rating: 0,
  reviewCount: 0,
  verified: false,
  images: [],
  amenities: ["WiFi"],
  rooms: [
    { id: "room-1", basePriceINR: 3500, maxGuests: 2, totalRooms: 5 },
  ],
});
assert.equal(completeEdit.success, true);

assert.equal(
  hotelUpdateSchema.safeParse({ starRating: 6 }).success,
  false,
);
assert.equal(
  hotelUpdateSchema.safeParse({
    rooms: [
      { id: "room-1", basePriceINR: 3500, maxGuests: 2, totalRooms: 5 },
      { id: "room-1", basePriceINR: 4000, maxGuests: 2, totalRooms: 4 },
    ],
  }).success,
  false,
);

console.log("Admin hotel edit validation tests passed.");

import assert from "node:assert/strict";
import {
  calculateRoomInventory,
  type InventoryBooking,
} from "../src/lib/admin-inventory";
import {
  markupInDisplayCurrency,
  summarizeHotelMarkup,
} from "../src/lib/admin-financials";

const now = new Date("2026-12-23T00:00:00.000Z");
const date = (value: string) => new Date(`${value}T00:00:00.000Z`);
const bookings: InventoryBooking[] = [
  {
    checkIn: date("2027-01-01"),
    checkOut: date("2027-01-03"),
    createdAt: now,
    status: "confirmed",
  },
  {
    checkIn: date("2027-01-02"),
    checkOut: date("2027-01-04"),
    createdAt: now,
    status: "pending_payment",
  },
  {
    checkIn: date("2027-01-02"),
    checkOut: date("2027-01-03"),
    createdAt: date("2026-12-22"),
    status: "pending_payment",
  },
  {
    checkIn: date("2027-01-02"),
    checkOut: date("2027-01-03"),
    createdAt: now,
    status: "provider_booking_pending",
  },
  {
    checkIn: date("2027-01-02"),
    checkOut: date("2027-01-03"),
    createdAt: now,
    status: "cancelled",
  },
];

const localInventory = calculateRoomInventory(
  3,
  "custom",
  date("2027-01-01"),
  date("2027-01-04"),
  bookings,
  now,
);
assert.deepEqual(
  localInventory.map(({ bookedRooms, availableRooms }) => [bookedRooms, availableRooms]),
  [[1, 2], [2, 1], [1, 2]],
);
assert.deepEqual(
  localInventory.map(({ providerPendingBookings }) => providerPendingBookings),
  [0, 1, 0],
);

const supplierInventory = calculateRoomInventory(
  3,
  "StayAPI: Booking.com",
  date("2027-01-01"),
  date("2027-01-02"),
  bookings,
  now,
);
assert.equal(supplierInventory[0].availableRooms, null);
assert.equal(markupInDisplayCurrency(100, 1.35), 135);
assert.deepEqual(
  summarizeHotelMarkup(
    [
      { hotelId: "hotel-a", displayCurrency: "BDT", exchangeRate: 1.35, markupINR: 100, operatingCostINR: 20, bookingCount: 2 },
      { hotelId: "hotel-a", displayCurrency: "BDT", exchangeRate: 1.4, markupINR: 50, operatingCostINR: 10, bookingCount: 1 },
      { hotelId: "hotel-a", displayCurrency: "INR", exchangeRate: 1, markupINR: 50, operatingCostINR: 5, bookingCount: 1 },
      { hotelId: "hotel-b", displayCurrency: "BDT", exchangeRate: 1.35, markupINR: 200, operatingCostINR: 50, bookingCount: 1 },
    ],
    [
      { id: "hotel-a", name: "Hotel A" },
      { id: "hotel-b", name: "Hotel B" },
    ],
  ),
  [
    {
      hotelId: "hotel-b",
      hotelName: "Hotel B",
      bookingCount: 1,
      bdtBookingCount: 1,
      markupINR: 200,
      markupBDT: 270,
      operatingCostINR: 50,
      netProfitINR: 150,
      netProfitBDT: 202.5,
    },
    {
      hotelId: "hotel-a",
      hotelName: "Hotel A",
      bookingCount: 4,
      bdtBookingCount: 3,
      markupINR: 200,
      markupBDT: 205,
      operatingCostINR: 35,
      netProfitINR: 165,
      netProfitBDT: 164,
    },
  ],
);

console.log("Admin inventory and markup calculations passed.");

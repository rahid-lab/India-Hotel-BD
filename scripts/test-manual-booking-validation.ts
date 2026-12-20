import assert from "node:assert/strict";
import { manualBookingSchema } from "../src/lib/manual-booking-validation";

const validInput = {
  hotelId: "hotel-1",
  roomId: "room-1",
  checkIn: "2027-01-10",
  checkOut: "2027-01-12",
  guests: 2,
  guestName: "Rahid Hasan",
  guestPhone: "01712345678",
  guestEmail: "guest@example.com",
  paymentMethod: "BKASH",
  senderNumber: "01812345678",
  transactionId: "  trX12345  ",
};

const validResult = manualBookingSchema.safeParse(validInput);
assert.equal(validResult.success, true);
if (validResult.success) {
  assert.equal(validResult.data.transactionId, "TRX12345");
}

assert.equal(manualBookingSchema.safeParse({
  ...validInput,
  guestPhone: "+8801712345678",
}).success, false);
assert.equal(manualBookingSchema.safeParse({
  ...validInput,
  senderNumber: "01012345678",
}).success, false);
assert.equal(manualBookingSchema.safeParse({
  ...validInput,
  transactionId: "  ",
}).success, false);

console.log("Manual booking validation checks passed.");

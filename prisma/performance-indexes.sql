CREATE INDEX IF NOT EXISTS "RoomType_hotelId_idx"
  ON "RoomType" ("hotelId");

CREATE INDEX IF NOT EXISTS "Booking_userId_createdAt_idx"
  ON "Booking" ("userId", "createdAt");

CREATE INDEX IF NOT EXISTS "Booking_roomTypeId_status_checkIn_checkOut_idx"
  ON "Booking" ("roomTypeId", "status", "checkIn", "checkOut");

CREATE INDEX IF NOT EXISTS "Booking_hotelId_idx"
  ON "Booking" ("hotelId");

CREATE INDEX IF NOT EXISTS "Booking_createdAt_idx"
  ON "Booking" ("createdAt");

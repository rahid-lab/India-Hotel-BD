CREATE TABLE "State" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  CONSTRAINT "State_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "District" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "stateId" TEXT NOT NULL,
  CONSTRAINT "District_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "firstName" TEXT,
  "lastName" TEXT,
  "phone" TEXT NOT NULL,
  "email" TEXT,
  "address" TEXT,
  "avatarUrl" TEXT,
  "passportEncrypted" BYTEA NOT NULL,
  "passportHash" TEXT NOT NULL,
  "passportVerified" BOOLEAN NOT NULL DEFAULT false,
  "nidEncrypted" BYTEA,
  "nidHash" TEXT,
  "nidVerified" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OtpChallenge" (
  "id" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "passportHash" TEXT NOT NULL,
  "otpHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Hotel" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "nameBn" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "district" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "starRating" INTEGER NOT NULL,
  "rating" DOUBLE PRECISION NOT NULL,
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "image" TEXT NOT NULL,
  "images" TEXT NOT NULL DEFAULT '[]',
  "amenities" TEXT NOT NULL,
  "verified" BOOLEAN NOT NULL DEFAULT true,
  "source" TEXT NOT NULL DEFAULT 'custom',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Hotel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RoomType" (
  "id" TEXT NOT NULL,
  "hotelId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "basePriceINR" DECIMAL(65,30) NOT NULL,
  "maxGuests" INTEGER NOT NULL DEFAULT 2,
  "totalRooms" INTEGER NOT NULL DEFAULT 5,
  CONSTRAINT "RoomType_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Booking" (
  "id" TEXT NOT NULL,
  "bookingRef" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "hotelId" TEXT NOT NULL,
  "roomTypeId" TEXT NOT NULL,
  "checkIn" TIMESTAMP(3) NOT NULL,
  "checkOut" TIMESTAMP(3) NOT NULL,
  "guests" INTEGER NOT NULL,
  "nights" INTEGER NOT NULL,
  "guestName" TEXT NOT NULL,
  "paymentMethod" TEXT NOT NULL,
  "paymentStatus" TEXT NOT NULL DEFAULT 'demo',
  "paymentTransactionId" TEXT,
  "paymentPayerPhone" TEXT,
  "paymentVerifiedAt" TIMESTAMP(3),
  "paymentVerifiedBy" TEXT,
  "status" TEXT NOT NULL DEFAULT 'confirmed',
  "basePriceINR" DECIMAL(65,30) NOT NULL,
  "markupINR" DECIMAL(65,30) NOT NULL,
  "finalPriceINR" DECIMAL(65,30) NOT NULL,
  "displayPrice" DECIMAL(65,30) NOT NULL,
  "displayCurrency" TEXT NOT NULL DEFAULT 'BDT',
  "exchangeRate" DECIMAL(65,30) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RateLimitBucket" (
  "id" TEXT NOT NULL,
  "windowStartedAt" BIGINT NOT NULL,
  "attempts" INTEGER NOT NULL,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarkupRule" (
  "id" TEXT NOT NULL,
  "applyTo" TEXT NOT NULL,
  "targetId" TEXT,
  "markupType" TEXT NOT NULL,
  "value" DECIMAL(65,30) NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarkupRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "State_code_key" ON "State"("code");
CREATE UNIQUE INDEX "District_code_key" ON "District"("code");
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_passportHash_key" ON "User"("passportHash");
CREATE UNIQUE INDEX "User_nidHash_key" ON "User"("nidHash");
CREATE UNIQUE INDEX "OtpChallenge_phone_key" ON "OtpChallenge"("phone");
CREATE UNIQUE INDEX "Hotel_slug_key" ON "Hotel"("slug");
CREATE UNIQUE INDEX "Booking_bookingRef_key" ON "Booking"("bookingRef");
CREATE UNIQUE INDEX "Booking_paymentTransactionId_key" ON "Booking"("paymentTransactionId");
CREATE INDEX "RateLimitBucket_windowStartedAt_idx" ON "RateLimitBucket"("windowStartedAt");

ALTER TABLE "District"
  ADD CONSTRAINT "District_stateId_fkey"
  FOREIGN KEY ("stateId") REFERENCES "State"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RoomType"
  ADD CONSTRAINT "RoomType_hotelId_fkey"
  FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_hotelId_fkey"
  FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_roomTypeId_fkey"
  FOREIGN KEY ("roomTypeId") REFERENCES "RoomType"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "State" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "District" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OtpChallenge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Hotel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoomType" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Booking" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RateLimitBucket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MarkupRule" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  "State",
  "District",
  "User",
  "OtpChallenge",
  "Hotel",
  "RoomType",
  "Booking",
  "RateLimitBucket",
  "MarkupRule"
FROM anon, authenticated;

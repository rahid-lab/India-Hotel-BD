import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { PaymentMethod, PaymentStatus, BookingStatus, Prisma } from "@prisma/client";
import { renderToBuffer } from "@react-pdf/renderer";
import bwipjs from "bwip-js/node";
import QRCode from "qrcode";
import {
  createBookingReceiptDocument,
  type ReceiptBooking,
} from "../src/components/pdf/BookingReceipt";

const createdAt = new Date("2026-12-21T12:00:00.000Z");
const booking: ReceiptBooking = {
  id: "booking-test-id",
  bookingRef: "IHB-F2C849DF",
  userId: "user-test-id",
  hotelId: "hotel-test-id",
  roomTypeId: "room-test-id",
  checkIn: new Date("2027-01-04T00:00:00.000Z"),
  checkOut: new Date("2027-01-07T00:00:00.000Z"),
  guests: 2,
  nights: 3,
  guestName: "Rahid Hsan Rahi",
  guestPhone: null,
  guestEmail: "rahidhsanrahi@gmail.com",
  paymentMethod: PaymentMethod.ROCKET,
  paymentStatus: PaymentStatus.VERIFIED,
  transactionId: "TRX-RECEIPT-123",
  senderNumber: null,
  verifiedAt: createdAt,
  paymentVerifiedBy: "admin-test-id",
  bookingStatus: BookingStatus.CONFIRMED,
  adminNote: null,
  status: "confirmed",
  basePriceINR: new Prisma.Decimal("24553"),
  markupINR: new Prisma.Decimal("2455"),
  operatingCostINR: new Prisma.Decimal("0"),
  finalPriceINR: new Prisma.Decimal("27008"),
  displayPrice: new Prisma.Decimal("36521"),
  displayCurrency: "BDT",
  exchangeRate: new Prisma.Decimal("1.35"),
  createdAt,
  hotel: {
    id: "hotel-test-id",
    slug: "fairfield-kolkata-test",
    name: "Fairfield by Marriott Kolkata",
    nameBn: "Fairfield by Marriott Kolkata",
    state: "West Bengal",
    district: "Kolkata",
    city: "Kolkata",
    address: "Kolkata, West Bengal, IN",
    description: "Fixture hotel for booking receipt generation.",
    starRating: 4,
    rating: 8.6,
    reviewCount: 150,
    image: "https://example.com/hotel.jpg",
    images: "[]",
    amenities: "[]",
    verified: true,
    source: "StayAPI: Booking.com",
    createdAt,
  },
  room: {
    id: "room-test-id",
    hotelId: "hotel-test-id",
    name: "Booking.com rate",
    description: "Fixture room for booking receipt generation.",
    basePriceINR: new Prisma.Decimal("8184.33"),
    maxGuests: 2,
    totalRooms: 5,
  },
  user: {
    phone: null,
    email: "rahidhsanrahi@gmail.com",
  },
};

async function main() {
  const qrDataUrl = await QRCode.toDataURL(
    "https://india-hotel-bd.vercel.app/api/bookings/booking-test-id/verify",
  );
  const barcodeBuffer = await bwipjs.toBuffer({
    bcid: "code128",
    text: booking.bookingRef,
    scale: 2,
    height: 12,
    includetext: false,
    padding: 8,
    backgroundcolor: "FFFFFF",
    barcolor: "173D2B",
  });
  assert.equal(barcodeBuffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

  const pdfBuffer = await renderToBuffer(
    createBookingReceiptDocument(
      booking,
      qrDataUrl,
      `data:image/png;base64,${barcodeBuffer.toString("base64")}`,
    ),
  );
  if (process.env.BOOKING_RECEIPT_PREVIEW_PATH) {
    await writeFile(process.env.BOOKING_RECEIPT_PREVIEW_PATH, pdfBuffer);
  }
  const pdfSource = pdfBuffer.toString("latin1");
  const pageCount = [...pdfSource.matchAll(/\/Type\s*\/Page\b/g)].length;
  const imageCount = [...pdfSource.matchAll(/\/Subtype\s*\/Image\b/g)].length;

  assert.equal(pdfBuffer.subarray(0, 4).toString(), "%PDF");
  assert.ok(pdfSource.includes("HindSiliguri"), "The PDF must embed the Bengali font.");
  assert.equal(pageCount, 1, "The receipt must fit a single A4 page.");
  assert.ok(imageCount >= 2, "The PDF must embed both the QR and Code 128 barcode.");
  console.log("Booking receipt PDF one-page and QR/barcode checks passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

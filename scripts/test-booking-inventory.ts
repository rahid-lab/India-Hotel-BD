import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import {
  assertRoomAvailableForDates,
  RoomUnavailableError,
  withSerializableRetry,
} from "../src/lib/room-inventory";

class RollbackTestData extends Error {}

function utcDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function main() {
  try {
    await prisma.$transaction(async (transaction) => {
      const suffix = randomUUID();
      const hotel = await transaction.hotel.create({
        data: {
          slug: `inventory-test-${suffix}`,
          name: "Inventory test hotel",
          nameBn: "ইনভেন্টরি টেস্ট",
          state: "Test",
          district: "Test",
          city: "Test",
          address: "Test address",
          description: "Test hotel for inventory checks",
          starRating: 3,
          rating: 8,
          image: "https://example.com/test.jpg",
          amenities: "[]",
          source: "custom",
        },
      });
      const room = await transaction.roomType.create({
        data: {
          hotelId: hotel.id,
          name: "Test room",
          description: "Inventory test room",
          basePriceINR: 100,
          maxGuests: 2,
          totalRooms: 2,
        },
      });
      const user = await transaction.user.create({
        data: {
          name: "Inventory test user",
          phone: `test-${suffix}`,
          passportEncrypted: Buffer.from([1]),
          passportHash: `test-${suffix}`,
        },
      });

      const common = {
        userId: user.id,
        hotelId: hotel.id,
        roomTypeId: room.id,
        guests: 1,
        nights: 2,
        guestName: user.name,
        paymentMethod: PaymentMethod.CARD,
        basePriceINR: 200,
        markupINR: 0,
        finalPriceINR: 200,
        displayPrice: 280,
        displayCurrency: "BDT",
        exchangeRate: 1.4,
      };
      const currentBooking = await transaction.booking.create({
        data: {
          ...common,
          bookingRef: `IHB-${suffix}-1`,
          checkIn: utcDate("2027-01-01"),
          checkOut: utcDate("2027-01-03"),
        },
      });
      await assert.rejects(
        assertRoomAvailableForDates(
          transaction,
          room.id,
          1,
          utcDate("2027-01-01"),
          utcDate("2027-01-03"),
        ),
        RoomUnavailableError,
      );
      await assertRoomAvailableForDates(
        transaction,
        room.id,
        1,
        utcDate("2027-01-01"),
        utcDate("2027-01-03"),
        currentBooking.id,
      );
      await transaction.booking.create({
        data: {
          ...common,
          bookingRef: `IHB-${suffix}-2`,
          checkIn: utcDate("2027-01-03"),
          checkOut: utcDate("2027-01-05"),
        },
      });

      await assertRoomAvailableForDates(
        transaction,
        room.id,
        room.totalRooms,
        utcDate("2027-01-01"),
        utcDate("2027-01-05"),
      );

      await transaction.booking.create({
        data: {
          ...common,
          bookingRef: `IHB-${suffix}-3`,
          checkIn: utcDate("2027-01-02"),
          checkOut: utcDate("2027-01-03"),
        },
      });
      await assert.rejects(
        assertRoomAvailableForDates(
          transaction,
          room.id,
          room.totalRooms,
          utcDate("2027-01-02"),
          utcDate("2027-01-03"),
        ),
        RoomUnavailableError,
      );

      for (const [index, status] of ["pending_payment", "sandbox_complete"].entries()) {
        await transaction.booking.create({
          data: {
            ...common,
            bookingRef: `IHB-${suffix}-non-reservation-${index}`,
            checkIn: utcDate("2027-01-06"),
            checkOut: utcDate("2027-01-07"),
            status,
            paymentStatus: status === "pending_payment" ? PaymentStatus.PENDING : PaymentStatus.SANDBOX_PAID,
            ...(status === "pending_payment"
              ? { createdAt: new Date(Date.now() - 20 * 60 * 1000) }
              : {}),
          },
        });
      }
      await assertRoomAvailableForDates(
        transaction,
        room.id,
        room.totalRooms,
        utcDate("2027-01-06"),
        utcDate("2027-01-07"),
      );
      await transaction.booking.createMany({
        data: [1, 2].map((index) => ({
          ...common,
          bookingRef: `IHB-${suffix}-active-pending-${index}`,
          checkIn: utcDate("2027-01-06"),
          checkOut: utcDate("2027-01-07"),
          status: "pending_payment",
          paymentStatus: PaymentStatus.PENDING,
        })),
      });
      await assert.rejects(
        assertRoomAvailableForDates(
          transaction,
          room.id,
          room.totalRooms,
          utcDate("2027-01-06"),
          utcDate("2027-01-07"),
        ),
        RoomUnavailableError,
      );
      throw new RollbackTestData();
    });
  } catch (error) {
    if (!(error instanceof RollbackTestData)) throw error;
  }

  const suffix = randomUUID();
  const hotel = await prisma.hotel.create({
    data: {
      slug: `inventory-concurrent-${suffix}`,
      name: "Concurrent inventory test",
      nameBn: "কনকারেন্ট ইনভেন্টরি টেস্ট",
      state: "Test",
      district: "Test",
      city: "Test",
      address: "Test address",
      description: "Test hotel for concurrent booking checks",
      starRating: 3,
      rating: 8,
      image: "https://example.com/test.jpg",
      amenities: "[]",
      source: "custom",
      rooms: {
        create: {
          name: "Single inventory room",
          description: "Concurrency test room",
          basePriceINR: 100,
          maxGuests: 2,
          totalRooms: 1,
        },
      },
    },
    include: { rooms: true },
  });
  const room = hotel.rooms[0];
  const user = await prisma.user.create({
    data: {
      name: "Concurrent inventory user",
      phone: `test-${suffix}`,
      passportEncrypted: Buffer.from([1]),
      passportHash: `test-${suffix}`,
    },
  });

  try {
    const attemptReservation = () => withSerializableRetry(async (transaction) => {
      await assertRoomAvailableForDates(
        transaction,
        room.id,
        room.totalRooms,
        utcDate("2027-02-01"),
        utcDate("2027-02-02"),
      );
      return transaction.booking.create({
        data: {
          bookingRef: `IHB-${randomUUID()}`,
          userId: user.id,
          hotelId: hotel.id,
          roomTypeId: room.id,
          checkIn: utcDate("2027-02-01"),
          checkOut: utcDate("2027-02-02"),
          guests: 1,
          nights: 1,
          guestName: user.name,
          paymentMethod: PaymentMethod.CARD,
          basePriceINR: 100,
          markupINR: 0,
          finalPriceINR: 100,
          displayPrice: 140,
          displayCurrency: "BDT",
          exchangeRate: 1.4,
        },
      });
    });

    const results = await Promise.allSettled([attemptReservation(), attemptReservation()]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const rejected = results.find((result) => result.status === "rejected");
    assert.ok(rejected && rejected.status === "rejected");
    assert.ok(rejected.reason instanceof RoomUnavailableError);
  } finally {
    await prisma.booking.deleteMany({ where: { hotelId: hotel.id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.hotel.delete({ where: { id: hotel.id } });
  }
  console.log("Nightly booking inventory tests passed.");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});

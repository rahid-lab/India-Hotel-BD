import { prisma } from "@/lib/prisma";
import { demoHotels } from "@/lib/demo-data";
import { parseHotelImages } from "@/lib/hotel-images";
import type { Prisma } from "@prisma/client";

export async function ensureSeeded() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.DEMO_HOTELS_ENABLED !== "true"
  ) return;

  await prisma.$transaction(async (transaction) => {
    if (await transaction.hotel.count()) return;

    for (const hotel of demoHotels) {
      await transaction.hotel.create({
        data: {
          slug: hotel.slug,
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
          amenities: JSON.stringify(hotel.amenities),
          verified: hotel.verified,
          source: "demo",
          rooms: {
            create: hotel.rooms.map((room) => ({
              ...room,
              basePriceINR: room.basePriceINR,
            })),
          },
        },
      });
    }
  });
}

export function serializeHotel(
  hotel: Prisma.HotelGetPayload<{ include: { rooms: true } }>,
) {
  const { amenities, rooms, images: serializedImages, ...hotelData } = hotel;
  const images = parseHotelImages(serializedImages, hotel.image);
  return {
    ...hotelData,
    image: images[0],
    images,
    amenities: JSON.parse(amenities) as string[],
    rooms: rooms.map((room) => ({
      ...room,
      basePriceINR: Number(room.basePriceINR.toString()),
    })),
  };
}

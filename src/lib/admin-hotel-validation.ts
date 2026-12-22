import { z } from "zod";

const imageUrlSchema = z.string().max(2048).url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "ছবির URL অবশ্যই HTTPS হতে হবে।");

const roomUpdateSchema = z.object({
  id: z.string().trim().min(1),
  basePriceINR: z.number().finite().positive().max(10_000_000),
  maxGuests: z.number().int().min(1).max(8),
  totalRooms: z.number().int().min(1).max(100_000),
});

export const hotelUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  nameBn: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  district: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(5).max(200).optional(),
  description: z.string().trim().min(10).max(600).optional(),
  starRating: z.number().int().min(0).max(5).optional(),
  rating: z.number().finite().min(0).max(10).optional(),
  reviewCount: z.number().int().min(0).max(10_000_000).optional(),
  verified: z.boolean().optional(),
  markupPercent: z.number().finite().min(0).max(100_000).optional(),
  images: z.array(imageUrlSchema).max(10).optional(),
  amenities: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  rooms: z.array(roomUpdateSchema).max(30).optional(),
}).strict().superRefine((hotel, context) => {
  if (!hotel.rooms) return;
  const roomIds = new Set<string>();
  hotel.rooms.forEach((room, index) => {
    if (roomIds.has(room.id)) {
      context.addIssue({
        code: "custom",
        path: ["rooms", index, "id"],
        message: "একই রুম একাধিকবার দেওয়া যাবে না।",
      });
    }
    roomIds.add(room.id);
  });
});

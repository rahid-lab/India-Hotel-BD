import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { ensureSeeded, serializeHotel } from "@/lib/hotels";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const imageUrlSchema = z.string().max(2048).url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "ছবির URL অবশ্যই HTTPS হতে হবে।");

const hotelSchema = z.object({
  name: z.string().trim().min(2).max(100),
  nameBn: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(600),
  starRating: z.number().int().min(1).max(5),
  rating: z.number().min(0).max(10).default(8),
  markupPercent: z.number().finite().min(0).max(100_000).default(10),
  image: imageUrlSchema.optional(),
  images: z.array(imageUrlSchema).min(1).max(10).optional(),
  amenities: z.array(z.string().trim().min(1).max(40)).max(15),
  basePriceINR: z.number().positive().max(10000000),
}).refine((hotel) => Boolean(hotel.images?.length || hotel.image), {
  path: ["images"],
  message: "কমপক্ষে একটি হোটেলের ছবি দিতে হবে।",
});

const validationMessages: Record<string, string> = {
  name: "হোটেলের নাম ২–১০০ অক্ষর হতে হবে।",
  nameBn: "বাংলা নাম ২–১০০ অক্ষর হতে হবে।",
  city: "শহরের নাম ২–৮০ অক্ষর হতে হবে।",
  state: "রাজ্য নির্বাচন করুন।",
  district: "জেলা নির্বাচন করুন।",
  address: "ঠিকানা ৫–২০০ অক্ষর হতে হবে।",
  description: "বিবরণ ১০–৬০০ অক্ষর হতে হবে।",
  starRating: "স্টার রেটিং ১–৫ এর মধ্যে দিন।",
  rating: "রেটিং ০–১০ এর মধ্যে দিন।",
  image: "ছবির URL সঠিক নয়।",
  images: "অন্তত একটি ছবি আপলোড করুন।",
  amenities: "সর্বোচ্চ ১৫টি সুবিধা দিন; প্রতিটি ১–৪০ অক্ষর হতে হবে।",
  basePriceINR: "প্রতি রাতের মূল্য ১ থেকে ১,০০,০০,০০০ INR-এর মধ্যে দিন।",
  markupPercent: "হোটেলের markup ০ থেকে ১,০০,০০০ শতাংশের মধ্যে দিন।",
};

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  await ensureSeeded();
  const hotels = await prisma.hotel.findMany({
    include: { rooms: true },
    orderBy: { createdAt: "desc" },
  });
  const hotelRules = hotels.length
    ? await prisma.markupRule.findMany({
        where: {
          applyTo: "hotel",
          isActive: true,
          targetId: { in: hotels.map((hotel) => hotel.id) },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const markupByHotel = new Map<string, number>();
  for (const rule of hotelRules) {
    if (rule.targetId && !markupByHotel.has(rule.targetId)) {
      markupByHotel.set(rule.targetId, Number(rule.value.toString()));
    }
  }
  return NextResponse.json({
    hotels: hotels.map((hotel) => ({
      ...serializeHotel(hotel),
      markupPercent: markupByHotel.get(hotel.id) ?? 10,
    })),
  });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const parsed = hotelSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const errors = [...new Set(
      parsed.error.issues
        .map((issue) => {
          const field = issue.path[0];
          return typeof field === "string" ? validationMessages[field] : undefined;
        })
        .filter((message): message is string => Boolean(message)),
    )];
    return NextResponse.json(
      { error: errors.join(" ") || "হোটেলের তথ্য সঠিক নয়।" },
      { status: 400 },
    );
  }
  const input = parsed.data;
  const images = input.images?.length ? input.images : input.image ? [input.image] : [];
  if (images.length === 0) {
    return NextResponse.json({ error: "কমপক্ষে একটি হোটেলের ছবি দিতে হবে।" }, { status: 400 });
  }
  const slugBase = input.name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "hotel";
  const slug = `${slugBase}-${crypto.randomUUID().slice(0, 6)}`;
  const hotel = await prisma.$transaction(async (transaction) => {
    const created = await transaction.hotel.create({
      data: {
        slug,
        name: input.name,
        nameBn: input.nameBn,
        city: input.city,
        state: input.state,
        district: input.district,
        address: input.address,
        description: input.description,
        starRating: input.starRating,
        rating: input.rating,
        image: images[0],
        images: JSON.stringify(images),
        amenities: JSON.stringify(input.amenities),
        source: "custom",
        rooms: {
          create: {
            name: "Standard Room",
            description: "Comfortable room",
            basePriceINR: input.basePriceINR,
            maxGuests: 2,
            totalRooms: 5,
          },
        },
      },
      include: { rooms: true },
    });
    await transaction.markupRule.create({
      data: {
        applyTo: "hotel",
        targetId: created.id,
        markupType: "percentage",
        value: input.markupPercent,
        isActive: true,
      },
    });
    return created;
  });
  return NextResponse.json(
    { hotel: { ...serializeHotel(hotel), markupPercent: input.markupPercent } },
    { status: 201 },
  );
}

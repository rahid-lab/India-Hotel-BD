import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { prismaApiErrorResponse } from "@/lib/api-errors";
import { uploadImageBuffer } from "@/lib/cloudinary";
import { getSession } from "@/lib/security";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  ALLOWED_IMAGE_TYPES,
  contentLengthExceedsLimit,
  matchesImageType,
  MAX_IMAGE_FILE_SIZE,
} from "@/lib/image-upload";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "লগইন করুন।" }, { status: 401 });
  }

  const limit = await consumeRateLimit({
    scope: "profile-photo-upload",
    key: session.id,
    limit: 5,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "ছবি আপলোডের সীমা শেষ। এক ঘণ্টা পরে আবার চেষ্টা করুন।" },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  if (contentLengthExceedsLimit(request, MAX_IMAGE_FILE_SIZE + 128 * 1024)) {
    return NextResponse.json({ error: "ছবির request size সর্বোচ্চ 5 MB হতে পারবে।" }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "সঠিক ছবি নির্বাচন করে আবার চেষ্টা করুন।" },
      { status: 400 },
    );
  }

  const photo = formData.get("photo");
  if (typeof photo === "string" || !photo || photo.size === 0) {
    return NextResponse.json({ error: "একটি ছবি নির্বাচন করুন।" }, { status: 400 });
  }
  if (!ALLOWED_IMAGE_TYPES.has(photo.type.toLowerCase())) {
    return NextResponse.json(
      { error: "JPG, PNG অথবা WebP ছবি আপলোড করুন।" },
      { status: 400 },
    );
  }
  if (photo.size > MAX_IMAGE_FILE_SIZE) {
    return NextResponse.json(
      { error: "ছবির সাইজ সর্বোচ্চ 5 MB হতে পারবে।" },
      { status: 400 },
    );
  }
  const imageBuffer = Buffer.from(await photo.arrayBuffer());
  if (!matchesImageType(imageBuffer, photo.type.toLowerCase())) {
    return NextResponse.json(
      { error: "ছবির ফাইলটি বৈধ নয়। JPG, PNG অথবা WebP নির্বাচন করুন।" },
      { status: 400 },
    );
  }

  let userExists: { id: string } | null;
  try {
    userExists = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true },
    });
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }
  if (!userExists) {
    return NextResponse.json({ error: "ব্যবহারকারী পাওয়া যায়নি।" }, { status: 404 });
  }

  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    return NextResponse.json(
      { error: "ছবি সংরক্ষণের সেবা সেটআপ করা নেই।" },
      { status: 503 },
    );
  }

  let avatarUrl: string;
  try {
    const uploaded = await uploadImageBuffer(imageBuffer, {
      folder: `india-hotel-bd/profiles/${session.id}`,
      public_id: "avatar",
      overwrite: true,
      invalidate: true,
      resource_type: "image",
      transformation: [{ width: 256, height: 256, crop: "thumb", gravity: "face" }],
    });
    avatarUrl = uploaded.secure_url;
  } catch (error) {
    console.error("Profile photo upload failed:", error);
    return NextResponse.json(
      { error: "ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।" },
      { status: 500 },
    );
  }

  let user: { avatarUrl: string | null };
  try {
    user = await prisma.user.update({
      where: { id: session.id },
      data: { avatarUrl },
      select: { avatarUrl: true },
    });
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }

  return NextResponse.json({ avatarUrl: user.avatarUrl });
}

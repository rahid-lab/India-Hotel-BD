import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { uploadImageBuffer } from "@/lib/cloudinary";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";
import {
  ALLOWED_IMAGE_TYPES,
  contentLengthExceedsLimit,
  matchesImageType,
  MAX_IMAGE_FILE_SIZE,
} from "@/lib/image-upload";

export const runtime = "nodejs";

const MAX_FILE_COUNT = 10;
const MAX_TOTAL_FILE_SIZE = MAX_IMAGE_FILE_SIZE * MAX_FILE_COUNT;
const MAX_REQUEST_SIZE = MAX_TOTAL_FILE_SIZE + 512 * 1024;
const UPLOAD_FOLDER = "india-hotel-bd/hotels";

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const limit = await consumeRateLimit({
    scope: "admin-hotel-image-upload",
    key: clientAddress(request),
    limit: 30,
    windowSeconds: 60 * 60,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "ছবি আপলোডের সীমা শেষ। পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  if (contentLengthExceedsLimit(request, MAX_REQUEST_SIZE)) {
    return NextResponse.json({ error: "একবারে সর্বোচ্চ 50 MB ছবি আপলোড করা যাবে।" }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "সঠিক multipart form data পাঠান।" }, { status: 400 });
  }

  const files = formData
    .getAll("files")
    .filter((value): value is File => typeof value !== "string" && value.size > 0);

  if (files.length === 0) {
    return NextResponse.json({ error: "কমপক্ষে একটি ছবি নির্বাচন করুন।" }, { status: 400 });
  }
  if (files.length > MAX_FILE_COUNT) {
    return NextResponse.json(
      { error: `একবারে সর্বোচ্চ ${MAX_FILE_COUNT}টি ছবি আপলোড করা যাবে।` },
      { status: 400 },
    );
  }
  if (files.some((file) => !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()))) {
    return NextResponse.json({ error: "শুধু JPG, PNG অথবা WebP ছবি আপলোড করুন।" }, { status: 400 });
  }
  if (files.some((file) => file.size > MAX_IMAGE_FILE_SIZE)) {
    return NextResponse.json(
      { error: "প্রতিটি ছবির সাইজ সর্বোচ্চ 5 MB হতে পারবে।" },
      { status: 400 },
    );
  }
  if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_FILE_SIZE) {
    return NextResponse.json({ error: "একবারে সর্বোচ্চ 50 MB ছবি আপলোড করা যাবে।" }, { status: 413 });
  }
  if (
    !process.env.CLOUDINARY_CLOUD_NAME ||
    !process.env.CLOUDINARY_API_KEY ||
    !process.env.CLOUDINARY_API_SECRET
  ) {
    return NextResponse.json(
      { error: "Cloudinary সেটআপ সম্পূর্ণ নয়। সার্ভার environment variables সেট করুন।" },
      { status: 503 },
    );
  }

  try {
    const buffers = await Promise.all(
      files.map(async (file) => Buffer.from(await file.arrayBuffer())),
    );
    if (files.some((file, index) =>
      !matchesImageType(buffers[index], file.type.toLowerCase()),
    )) {
      return NextResponse.json(
        { error: "একটি বা একাধিক ছবির ফাইলটি বৈধ নয়।" },
        { status: 400 },
      );
    }
    const uploads = await Promise.all(
      buffers.map((buffer) => uploadImageBuffer(buffer, {
        folder: UPLOAD_FOLDER,
        resource_type: "image",
      })),
    );
    return NextResponse.json({ urls: uploads.map((upload) => upload.secure_url) });
  } catch (error) {
    console.error("Cloudinary image upload failed:", error);
    return NextResponse.json({ error: "ছবি আপলোড করা যায়নি।" }, { status: 500 });
  }
}

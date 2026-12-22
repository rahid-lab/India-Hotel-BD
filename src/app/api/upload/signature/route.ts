import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { cloudinary } from "@/lib/cloudinary";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPLOAD_FOLDER = "india-hotel-bd/hotels";

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "Cloudinary সেটআপ সম্পূর্ণ নয়। সার্ভার environment variables সেট করুন।" },
      { status: 503 },
    );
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

  const timestamp = Math.round(Date.now() / 1000);
  const publicId = randomUUID();
  const params = {
    folder: UPLOAD_FOLDER,
    public_id: publicId,
    timestamp,
  };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);

  return NextResponse.json(
    { signature, timestamp, folder: UPLOAD_FOLDER, publicId, apiKey, cloudName },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

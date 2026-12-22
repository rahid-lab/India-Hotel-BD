import { NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary";
import { getSession } from "@/lib/security";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "লগইন করুন।" }, { status: 401 });
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "ছবি সংরক্ষণের সেবা সেটআপ করা নেই।" },
      { status: 503 },
    );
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
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const timestamp = Math.round(Date.now() / 1000);
  const publicId = "avatar";
  const folder = `india-hotel-bd/profiles/${session.id}`;
  const params = {
    folder,
    public_id: publicId,
    timestamp,
    overwrite: true,
    invalidate: true,
    transformation: "c_thumb,g_face,h_256,w_256",
  };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);

  return NextResponse.json(
    { signature, timestamp, folder, publicId, apiKey, cloudName },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

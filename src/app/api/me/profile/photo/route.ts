import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { prismaApiErrorResponse } from "@/lib/api-errors";
import { getSession } from "@/lib/security";
import { isCloudinaryImageUrl } from "@/lib/cloudinary-image-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  avatarUrl: z.string().url().max(2048),
  publicId: z.literal("avatar"),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json({ error: "লগইন করুন।" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "প্রোফাইল ছবির URL সঠিক নয়।" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const expectedPublicId =
    `india-hotel-bd/profiles/${session.id}/${parsed.data.publicId}`;
  if (
    !cloudName ||
    !isCloudinaryImageUrl(parsed.data.avatarUrl, cloudName, expectedPublicId)
  ) {
    return NextResponse.json(
      { error: "শুধু আপনার নিজের Cloudinary প্রোফাইল ছবি ব্যবহার করুন।" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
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

  let user: { avatarUrl: string | null };
  try {
    user = await prisma.user.update({
      where: { id: session.id },
      data: { avatarUrl: parsed.data.avatarUrl },
      select: { avatarUrl: true },
    });
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }

  return NextResponse.json({ avatarUrl: user.avatarUrl });
}

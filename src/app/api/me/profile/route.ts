import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { prismaApiErrorResponse } from "@/lib/api-errors";
import {
  createSession,
  decryptNid,
  encryptNid,
  getSession,
  hashNid,
  maskNid,
  sessionCookieName,
  USER_SESSION_MAX_AGE_SECONDS,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const profileSelect = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  phone: true,
  email: true,
  address: true,
  avatarUrl: true,
  nidEncrypted: true,
  nidVerified: true,
} satisfies Prisma.UserSelect;

type ProfileRecord = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

const updateSchema = z.object({
  firstName: z.string().trim().min(1).max(50),
  lastName: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(250).optional().default(""),
  nid: z.string().trim().regex(/^(?:\d{10}|\d{13}|\d{17})$/).optional(),
});

function toProfile(user: ProfileRecord) {
  const [fallbackFirstName = "", ...fallbackLastName] = user.name
    .trim()
    .split(/\s+/);

  return {
    firstName: user.firstName ?? fallbackFirstName,
    lastName: user.lastName ?? fallbackLastName.join(" "),
    phone: user.phone,
    email: user.email,
    address: user.address ?? "",
    avatarUrl: user.avatarUrl,
    maskedNid: user.nidEncrypted ? maskNid(decryptNid(user.nidEncrypted)) : null,
    nidVerified: user.nidVerified,
  };
}

async function getProfileUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: profileSelect,
  });
}

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json(
      { error: "লগইন করুন।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let user: ProfileRecord | null;
  try {
    user = await getProfileUser(session.id);
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }
  if (!user) {
    return NextResponse.json(
      { error: "ব্যবহারকারী পাওয়া যায়নি।" },
      { status: 404, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return NextResponse.json(
    { user: toProfile(user) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "user") {
    return NextResponse.json(
      { error: "লগইন করুন।" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "নাম, ঠিকানা ও NID নম্বর যাচাই করে আবার চেষ্টা করুন।" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let existingUser: { id: string; nidHash: string | null } | null;
  try {
    existingUser = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true, nidHash: true },
    });
  } catch (error) {
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }
  if (!existingUser) {
    return NextResponse.json(
      { error: "ব্যবহারকারী পাওয়া যায়নি।" },
      { status: 404, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { firstName, lastName, address, nid } = parsed.data;
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const updateData: Prisma.UserUpdateInput = {
    name: fullName,
    firstName,
    lastName,
    address: address || null,
  };
  const normalizedNidHash = nid ? hashNid(nid) : null;

  if (nid && normalizedNidHash !== existingUser.nidHash) {
    updateData.nidEncrypted = encryptNid(nid);
    updateData.nidHash = normalizedNidHash;
    updateData.nidVerified = false;
  }

  let updatedUser: ProfileRecord;
  try {
    updatedUser = await prisma.user.update({
      where: { id: session.id },
      data: updateData,
      select: profileSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "এই NID নম্বরটি অন্য একটি অ্যাকাউন্টে ব্যবহৃত হয়েছে।" },
        { status: 409, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const response = prismaApiErrorResponse(error);
    if (response) return response;
    throw error;
  }

  const token = await createSession({
    sub: updatedUser.id,
    role: "user",
    name: updatedUser.name,
  });
  const response = NextResponse.json(
    { user: toProfile(updatedUser) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: USER_SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

import { Prisma } from "@prisma/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  createSession,
  sessionCookieName,
  USER_SESSION_MAX_AGE_SECONDS,
} from "@/lib/security";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function getDestination(request: Request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get("next");
  if (
    requested &&
    requested.startsWith("/") &&
    !requested.startsWith("//") &&
    !requested.includes("\\")
  ) {
    return requested;
  }
  return "/dashboard";
}

function getUserName(user: SupabaseUser) {
  const metadata = user.user_metadata;
  const name = [metadata.full_name, metadata.name].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  return name?.trim().slice(0, 80) || user.email?.split("@")[0] || "Guest";
}

async function syncProfile(user: SupabaseUser) {
  const email = user.email?.trim().toLowerCase();
  if (!email) throw new Error("Supabase returned an account without an email address.");

  const name = getUserName(user);
  const metadata = user.user_metadata;
  const rawAvatarUrl =
    typeof metadata.avatar_url === "string"
      ? metadata.avatar_url
      : typeof metadata.picture === "string"
        ? metadata.picture
        : null;
  const avatarUrl =
    rawAvatarUrl && /^https:\/\/lh3\.googleusercontent\.com\/[^\s]+$/.test(rawAvatarUrl)
      ? rawAvatarUrl
      : null;

  const existingByAuthId = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    select: { id: true, name: true, avatarUrl: true },
  });
  if (existingByAuthId) {
    return prisma.user.update({
      where: { id: existingByAuthId.id },
      data: { email, avatarUrl: avatarUrl ?? existingByAuthId.avatarUrl },
      select: { id: true, name: true },
    });
  }

  if (user.email_confirmed_at) {
    const existingByEmail = await prisma.user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      take: 2,
      select: { id: true, name: true, avatarUrl: true },
    });
    if (existingByEmail.length > 1) {
      throw new Error("More than one existing customer account uses this verified email.");
    }
    if (existingByEmail.length === 1) {
      return prisma.user.update({
        where: { id: existingByEmail[0].id },
        data: {
          supabaseAuthId: user.id,
          email,
          avatarUrl: avatarUrl ?? existingByEmail[0].avatarUrl,
        },
        select: { id: true, name: true },
      });
    }
  }

  try {
    return await prisma.user.create({
      data: {
        name,
        email,
        supabaseAuthId: user.id,
        avatarUrl,
      },
      select: { id: true, name: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const racedProfile = await prisma.user.findUnique({
        where: { supabaseAuthId: user.id },
        select: { id: true, name: true },
      });
      if (racedProfile) return racedProfile;
    }
    throw error;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const destination = getDestination(request);
  const supabase = await createClient();
  const code = url.searchParams.get("code");
  let user: SupabaseUser | null = null;

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Supabase auth code exchange failed:", error.message);
      return NextResponse.redirect(new URL("/login?error=auth_failed", url.origin));
    }
    user = data.user;
  }

  if (!user) {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      if (error && error.name !== "AuthSessionMissingError") {
        console.error("Supabase auth callback could not verify user:", error.message);
      }
      return NextResponse.redirect(new URL("/login?error=auth_failed", url.origin));
    }
    user = data.user;
  }

  try {
    const profile = await syncProfile(user);
    const token = await createSession({
      sub: profile.id,
      role: "user",
      name: profile.name,
    });
    const response = NextResponse.redirect(new URL(destination, url.origin));
    response.cookies.set(sessionCookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: USER_SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch (error) {
    console.error(
      "Could not link the Supabase account to a customer profile:",
      error instanceof Error ? error.message : "Unknown profile sync error.",
    );
    return NextResponse.redirect(new URL("/login?error=profile_failed", url.origin));
  }
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  getSession,
  sessionCookieName,
  USER_SESSION_MAX_AGE_SECONDS,
} from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  const record =
    session?.role === "user"
      ? await prisma.user.findUnique({
          where: { id: session.id },
          select: { name: true, avatarUrl: true },
        })
      : null;
  const user = record
    ? { name: record.name, avatarUrl: record.avatarUrl }
    : null;

  const response = NextResponse.json(
    { user },
    { headers: { "Cache-Control": "private, no-store" } },
  );
  if (user && session?.role === "user") {
    const token = await createSession({
      sub: session.id,
      role: "user",
      name: user.name,
    });
    response.cookies.set(sessionCookieName, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: USER_SESSION_MAX_AGE_SECONDS,
    });
  }
  return response;
}

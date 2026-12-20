import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, sessionCookieName } from "@/lib/security";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";

const schema = z.object({ password: z.string().min(1).max(200) });

function isPlaceholder(value: string) {
  return /^(replace[-_ ]with|change[-_ ]me|your[-_ ]|set[-_ ]me)/i.test(value.trim());
}

function passwordMatches(input: string, expected: string) {
  const inputBuffer = Buffer.from(input);
  const expectedBuffer = Buffer.from(expected);
  return (
    inputBuffer.length === expectedBuffer.length &&
    timingSafeEqual(inputBuffer, expectedBuffer)
  );
}

export async function POST(request: Request) {
  let limit: Awaited<ReturnType<typeof consumeRateLimit>>;
  try {
    limit = await consumeRateLimit({
      scope: "admin-login",
      key: clientAddress(request),
      limit: 10,
      windowSeconds: 15 * 60,
    });
  } catch (error) {
    console.error("Could not check admin login rate limit:", error);
    return NextResponse.json(
      { error: "সার্ভার ডেটাবেসে সংযোগ করতে পারছে না। DATABASE_URL ও নেটওয়ার্ক/DNS সেটিং পরীক্ষা করুন।" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "পাসওয়ার্ড দিন।" }, { status: 400 });
  }
  const configuredPassword = process.env.ADMIN_PASSWORD?.trim();
  if (
    process.env.NODE_ENV === "production" &&
    (!configuredPassword || configuredPassword.length < 16 || isPlaceholder(configuredPassword))
  ) {
    return NextResponse.json(
      { error: "Production admin password নিরাপদভাবে সেট করা নেই।" },
      { status: 503 },
    );
  }
  const expected = configuredPassword ||
    (process.env.NODE_ENV === "production" ? "" : "hoteladmin123");
  if (!expected || !passwordMatches(parsed.data.password, expected)) {
    return NextResponse.json({ error: "পাসওয়ার্ড সঠিক নয়।" }, { status: 401 });
  }

  const token = await createSession({
    sub: "admin",
    role: "admin",
    name: "India Hotel BD Admin",
  });
  const response = NextResponse.json({ success: true });
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  return response;
}

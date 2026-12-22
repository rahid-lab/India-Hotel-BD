import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { verifyOtpRequestSchema } from "@/lib/auth/otp";
import { findPhoneAccount } from "@/lib/auth/phone-account";
import { prisma } from "@/lib/prisma";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";
import {
  createSession,
  sessionCookieName,
  USER_SESSION_MAX_AGE_SECONDS,
} from "@/lib/security";
import {
  checkTwilioVerification,
  normalizePhoneNumber,
  TwilioVerifyError,
} from "@/lib/twilio-verify";

export async function POST(request: Request) {
  const ipLimit = await consumeRateLimit({
    scope: "otp-verify-ip",
    key: clientAddress(request),
    limit: 60,
    windowSeconds: 15 * 60,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }

  const parsed = verifyOtpRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "তথ্যগুলো যাচাই করে আবার চেষ্টা করুন।" }, { status: 400 });
  }

  const { intent, code } = parsed.data;
  const normalizedPhone = normalizePhoneNumber(parsed.data.phone);
  if (!normalizedPhone) {
    return NextResponse.json({ error: "ফোন নম্বরটি সঠিক নয়।" }, { status: 400 });
  }
  const phone = normalizedPhone;
  const phoneLimit = await consumeRateLimit({
    scope: "otp-verify-phone",
    key: normalizedPhone,
    limit: 10,
    windowSeconds: 15 * 60,
  });
  if (!phoneLimit.allowed) {
    return NextResponse.json(
      { error: "এই নম্বরে অনেকবার OTP যাচাই করা হয়েছে। পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) } },
    );
  }

  const challenge = await prisma.otpChallenge.findUnique({ where: { phone } });
  const now = new Date();
  if (
    !challenge ||
    challenge.expiresAt < now ||
    challenge.attempts >= 5 ||
    challenge.intent !== intent
  ) {
    return NextResponse.json({ error: "OTP মেয়াদ শেষ বা অনুরোধটি বৈধ নয়। আবার OTP নিন।" }, { status: 400 });
  }

  const demoMode =
    process.env.NODE_ENV !== "production" && process.env.DEMO_OTP_ENABLED === "true";
  let matches: boolean;
  if (demoMode) {
    const receivedHash = createHash("sha256").update(code).digest();
    const storedHash = Buffer.from(challenge.otpHash, "hex");
    matches =
      receivedHash.length === storedHash.length && timingSafeEqual(receivedHash, storedHash);
  } else {
    try {
      matches = await checkTwilioVerification(normalizedPhone, code);
    } catch (error) {
      if (!(error instanceof TwilioVerifyError)) throw error;
      console.error("Twilio Verify check failed:", error.providerCode || error.status);
      return NextResponse.json(
        { error: "OTP যাচাই করা যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
        { status: error.status },
      );
    }
  }
  if (!matches) {
    await prisma.otpChallenge.update({
      where: { phone },
      data: { attempts: { increment: 1 } },
    });
    return NextResponse.json({ error: "OTP সঠিক নয়।" }, { status: 400 });
  }

  const { user: existingUser, ambiguous } = await findPhoneAccount(normalizedPhone);
  if (ambiguous) {
    return NextResponse.json(
      { error: "এই নম্বরের সাথে মেলে এমন একাধিক পুরোনো অ্যাকাউন্ট আছে। সহায়তার সাথে যোগাযোগ করুন।" },
      { status: 409 },
    );
  }
  if (intent === "register" && existingUser) {
    return NextResponse.json(
      { error: "এই নম্বর দিয়ে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।" },
      { status: 409 },
    );
  }
  if (intent === "login" && !existingUser) {
    return NextResponse.json(
      { error: "এই নম্বরে অ্যাকাউন্ট নেই। আগে নিবন্ধন করুন।" },
      { status: 404 },
    );
  }
  const user =
    existingUser ??
    (await prisma.user.create({
      data: {
        name: challenge.name,
        phone,
      },
    }));

  await prisma.otpChallenge.delete({ where: { phone } });
  const token = await createSession({ sub: user.id, role: "user", name: user.name });
  const response = NextResponse.json({
    user: {
      name: user.name,
      phone: user.phone,
      email: user.email,
    },
  });
  response.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: USER_SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

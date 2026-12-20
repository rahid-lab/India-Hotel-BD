import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { sendOtpRequestSchema } from "@/lib/auth/otp";
import { findPhoneAccount } from "@/lib/auth/phone-account";
import { prisma } from "@/lib/prisma";
import { clientAddress, consumeRateLimit } from "@/lib/rate-limit";
import {
  normalizePhoneNumber,
  sendTwilioVerification,
  TwilioVerifyError,
} from "@/lib/twilio-verify";

export async function POST(request: Request) {
  const ipLimit = await consumeRateLimit({
    scope: "otp-send-ip",
    key: clientAddress(request),
    limit: 10,
    windowSeconds: 60 * 60,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "অনেকবার OTP চাওয়া হয়েছে। পরে আবার চেষ্টা করুন।" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
    );
  }

  const parsed = sendOtpRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "ফোন নম্বর ও প্রয়োজনীয় তথ্য যাচাই করুন।" }, { status: 400 });
  }

  const demoMode =
    process.env.NODE_ENV !== "production" && process.env.DEMO_OTP_ENABLED === "true";
  const { intent, name } = parsed.data;
  const normalizedPhone = normalizePhoneNumber(parsed.data.phone);
  if (!normalizedPhone) {
    return NextResponse.json(
      { error: "বাংলাদেশি নম্বর 01XXXXXXXXX অথবা আন্তর্জাতিক নম্বর + দিয়ে লিখুন।" },
      { status: 400 },
    );
  }
  const phone = normalizedPhone;
  if (!demoMode) {
    const phoneLimit = await consumeRateLimit({
      scope: "otp-send-phone",
      key: normalizedPhone,
      limit: 3,
      windowSeconds: 60 * 60,
    });
    if (!phoneLimit.allowed) {
      return NextResponse.json(
        { error: "এই নম্বরে OTP অনেকবার চাওয়া হয়েছে। পরে আবার চেষ্টা করুন।" },
        { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) } },
      );
    }
  }

  const { user, ambiguous } = await findPhoneAccount(normalizedPhone);
  if (ambiguous) {
    return NextResponse.json(
      { error: "এই নম্বরের সাথে মেলে এমন একাধিক পুরোনো অ্যাকাউন্ট আছে। সহায়তার সাথে যোগাযোগ করুন।" },
      { status: 409 },
    );
  }
  if (intent === "register" && user) {
    return NextResponse.json(
      { error: "এই নম্বর দিয়ে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।" },
      { status: 409 },
    );
  }
  if (intent === "login" && !user) {
    return NextResponse.json(
      { error: "এই নম্বরে অ্যাকাউন্ট নেই। আগে নিবন্ধন করুন।" },
      { status: 404 },
    );
  }
  const challengeName = name ?? user?.name;
  if (!challengeName) {
    return NextResponse.json({ error: "নাম দেওয়া হয়নি।" }, { status: 400 });
  }

  if (!demoMode) {
    try {
      await sendTwilioVerification(normalizedPhone);
    } catch (error) {
      if (!(error instanceof TwilioVerifyError)) throw error;
      console.error("Twilio Verify send failed:", error.providerCode || error.status);
      return NextResponse.json(
        { error: "OTP পাঠানো যায়নি। ফোন নম্বর ও SMS সেবার সেটিংস যাচাই করুন।" },
        { status: error.status === 429 ? 429 : error.status },
      );
    }
  }

  const code = demoMode ? "123456" : randomBytes(32).toString("hex");
  const codeHash = createHash("sha256").update(code).digest("hex");
  await prisma.otpChallenge.upsert({
    where: { phone },
    create: {
      phone,
      name: challengeName,
      intent,
      passportHash: null,
      otpHash: codeHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    },
    update: {
      name: challengeName,
      intent,
      passportHash: null,
      otpHash: codeHash,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      attempts: 0,
    },
  });

  return NextResponse.json({
    message: demoMode ? "ডেমো OTP তৈরি হয়েছে।" : "আপনার ফোনে OTP পাঠানো হয়েছে।",
    ...(demoMode ? { demoCode: code } : {}),
    demoMode,
  });
}

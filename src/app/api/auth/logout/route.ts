import { NextResponse } from "next/server";
import { sessionCookieName } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Supabase sign-out failed:", error.message);
    return NextResponse.json(
      { error: "লগআউট সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।" },
      { status: 503 },
    );
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(sessionCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

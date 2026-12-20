import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/env";

const SESSION_COOKIE = "ihbd_session";
const DEVELOPMENT_SECRET = "india-hotel-bd-local-development-session-secret";
const SUPABASE_REFRESH_PATHS = [
  "/checkout",
  "/dashboard",
  "/profile",
  "/reset-password",
  "/api/bookings",
  "/api/me",
  "/api/auth/session",
  "/auth/callback",
];

function isSupabaseRefreshPath(pathname: string) {
  return SUPABASE_REFRESH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

function decodeBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function isAdminToken(token: string) {
  const [headerPart, payloadPart, signaturePart, extra] = token.split(".");
  if (!headerPart || !payloadPart || !signaturePart || extra) return false;
  try {
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(headerPart))) as {
      alg?: string;
    };
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(payloadPart))) as {
      role?: string;
      exp?: number;
    };
    if (header.alg !== "HS256" || payload.role !== "admin" || !payload.exp || payload.exp <= Date.now() / 1000) {
      return false;
    }
    const secret = process.env.SESSION_SECRET || DEVELOPMENT_SECRET;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signaturePart),
      new TextEncoder().encode(`${headerPart}.${payloadPart}`),
    );
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
  if (hasSupabaseAuthCookie && isSupabaseRefreshPath(request.nextUrl.pathname)) {
    const { url, anonKey } = getSupabaseEnv();
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          const refreshedResponse = NextResponse.next({ request });
          response.cookies.getAll().forEach((cookie) => refreshedResponse.cookies.set(cookie));
          cookiesToSet.forEach(({ name, value, options }) => {
            refreshedResponse.cookies.set(name, value, options);
          });
          response = refreshedResponse;
        },
      },
    });
    const { error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError") {
      console.error("Supabase session refresh failed:", error.message);
    }
  }

  const isAdminPath =
    request.nextUrl.pathname === "/admin" ||
    request.nextUrl.pathname.startsWith("/admin/");
  const isLoginPage = request.nextUrl.pathname === "/admin/login";
  if (!isAdminPath || isLoginPage) return response;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token && await isAdminToken(token)) return response;

  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  const redirectResponse = NextResponse.redirect(loginUrl);
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  return redirectResponse;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/checkout",
    "/dashboard",
    "/profile",
    "/reset-password",
    "/api/bookings",
    "/api/bookings/:path*",
    "/api/me",
    "/api/me/:path*",
    "/api/auth/session",
    "/auth/callback",
  ],
};

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { createClient as createSupabaseServerClient } from "@/lib/supabase/server";

const SESSION_COOKIE = "ihbd_session";
const DEVELOPMENT_SECRET = "india-hotel-bd-local-development-session-secret";
export const USER_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function looksLikePlaceholder(value: string) {
  return /^(replace[-_ ]with|change[-_ ]me|your[-_ ]|set[-_ ]me)/i.test(value.trim());
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (
    process.env.NODE_ENV === "production" &&
    (!secret || secret.length < 32 || looksLikePlaceholder(secret))
  ) {
    throw new Error("Set SESSION_SECRET to a private random value of at least 32 characters in production.");
  }
  return secret || DEVELOPMENT_SECRET;
}

function getSecret() {
  return new TextEncoder().encode(getSessionSecret());
}

function getEncryptionKey() {
  const configured = process.env.ENCRYPTION_KEY;
  if (configured && /^[a-f0-9]{64}$/i.test(configured)) {
    return Buffer.from(configured, "hex");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set ENCRYPTION_KEY to 64 hexadecimal characters in production.");
  }
  return createHash("sha256").update(DEVELOPMENT_SECRET).digest();
}

export function hashPassport(passport: string) {
  const configured = process.env.PASSPORT_HASH_KEY;
  if (configured) {
    if (!/^[a-f0-9]{64}$/i.test(configured)) {
      throw new Error("PASSPORT_HASH_KEY must contain 64 hexadecimal characters.");
    }
    return createHmac("sha256", Buffer.from(configured, "hex"))
      .update(passport.trim().toUpperCase())
      .digest("hex");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set PASSPORT_HASH_KEY to 64 hexadecimal characters in production.");
  }
  return createHmac("sha256", createHash("sha256").update(DEVELOPMENT_SECRET).digest())
    .update(passport.trim().toUpperCase())
    .digest("hex");
}

export function hashRateLimitKey(scope: string, value: string) {
  return createHmac("sha256", getSessionSecret()).update(`${scope}\0${value}`).digest("hex");
}

function encryptSensitiveValue(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

function decryptSensitiveValue(value: Uint8Array) {
  const encrypted = Buffer.from(value);
  const iv = encrypted.subarray(0, 12);
  const authTag = encrypted.subarray(12, 28);
  const ciphertext = encrypted.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function encryptPassport(passport: string) {
  return encryptSensitiveValue(passport.trim().toUpperCase());
}

export function decryptPassport(value: Uint8Array) {
  return decryptSensitiveValue(value);
}

export function encryptNid(nid: string) {
  return encryptSensitiveValue(nid.replace(/\D/g, ""));
}

export function decryptNid(value: Uint8Array) {
  return decryptSensitiveValue(value);
}

export function hashNid(nid: string) {
  return createHmac("sha256", getEncryptionKey())
    .update("nid:v1\0")
    .update(nid.replace(/\D/g, ""))
    .digest("hex");
}

export function maskNid(nid: string) {
  if (nid.length < 5) return "••••";
  return `${"*".repeat(nid.length - 4)}${nid.slice(-4)}`;
}

export function maskPassport(passport: string) {
  if (passport.length < 5) return "••••";
  return `${passport[0]}${"*".repeat(Math.max(3, passport.length - 4))}${passport.slice(-3)}`;
}

export async function createSession(payload: {
  sub: string;
  role: "user" | "admin";
  name: string;
}) {
  return new SignJWT({ role: payload.role, name: payload.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(payload.role === "admin" ? "8h" : "30d")
    .sign(getSecret());
}

export async function verifySession(token: string) {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (
      typeof payload.sub !== "string" ||
      (payload.role !== "user" && payload.role !== "admin") ||
      typeof payload.name !== "string"
    ) {
      return null;
    }
    return {
      id: payload.sub,
      role: payload.role,
      name: payload.name,
    } as const;
  } catch {
    return null;
  }
}

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  if (session) return session;
  const hasSupabaseAuthCookie = cookieStore
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
  if (!hasSupabaseAuthCookie) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (error.name !== "AuthSessionMissingError") {
      console.error("Could not verify the Supabase customer session:", error.message);
    }
    return null;
  }
  if (!data.user) return null;

  const user = await prisma.user.findUnique({
    where: { supabaseAuthId: data.user.id },
    select: { id: true, name: true },
  });
  return user ? { id: user.id, role: "user" as const, name: user.name } : null;
}

export const sessionCookieName = SESSION_COOKIE;

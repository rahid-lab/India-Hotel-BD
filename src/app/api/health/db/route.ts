import { NextResponse } from "next/server";
import { getPrismaErrorDetails } from "@/lib/prisma-diagnostics";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const details = getPrismaErrorDetails(error);
    console.error("Database health check failed:", details);

    return NextResponse.json(
      process.env.NODE_ENV === "production"
        ? { ok: false, error: "Database unavailable" }
        : { ok: false, error: "Database unavailable", ...details },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

const privateHeaders = { "Cache-Control": "private, no-store" };

export function prismaApiErrorResponse(error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2022"
  ) {
    return NextResponse.json(
      { error: "ডাটাবেসের schema আপডেট প্রয়োজন।" },
      { status: 503, headers: privateHeaders },
    );
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P1001", "P1002", "P2024"].includes(error.code))
  ) {
    return NextResponse.json(
      { error: "ডাটাবেসে সংযোগ করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
      { status: 503, headers: privateHeaders },
    );
  }

  return null;
}

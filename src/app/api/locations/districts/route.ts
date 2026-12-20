import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const stateCodeSchema = z.string().trim().min(1).max(32);

export async function GET(request: Request) {
  const parsedStateCode = stateCodeSchema.safeParse(
    new URL(request.url).searchParams.get("stateCode") || "",
  );
  if (!parsedStateCode.success) {
    return NextResponse.json({ error: "রাজ্য কোড প্রয়োজন।" }, { status: 400 });
  }
  const stateCode = parsedStateCode.data;

  const state = await prisma.state.findUnique({
    where: { code: stateCode },
    select: { id: true },
  });
  if (!state) {
    return NextResponse.json({ error: "রাজ্য পাওয়া যায়নি।" }, { status: 404 });
  }

  const districts = await prisma.district.findMany({
    where: { stateId: state.id },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    districts: districts.map((district) => ({ ...district, stateCode })),
  });
}
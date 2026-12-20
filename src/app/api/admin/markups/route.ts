import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const schema = z.object({
  applyTo: z.enum(["all", "source", "district"]),
  targetId: z.string().trim().max(100).optional(),
  markupType: z.enum(["percentage", "fixed"]),
  value: z.number().positive().max(100000),
  isActive: z.boolean().default(true),
});

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const rules = await prisma.markupRule.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({
    rules: rules.map((rule) => ({ ...rule, value: Number(rule.value.toString()) })),
  });
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Markup তথ্য সঠিক নয়।" }, { status: 400 });
  if (parsed.data.applyTo !== "all" && !parsed.data.targetId) {
    return NextResponse.json({ error: "Target লিখুন।" }, { status: 400 });
  }
  const rule = await prisma.markupRule.create({
    data: {
      ...parsed.data,
      targetId: parsed.data.targetId || null,
    },
  });
  return NextResponse.json({ rule }, { status: 201 });
}

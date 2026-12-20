import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdmin())) return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  const { id } = await context.params;
  try {
    await prisma.markupRule.delete({ where: { id } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "Markup rule পাওয়া যায়নি।" }, { status: 404 });
    }
    throw error;
  }
  return NextResponse.json({ success: true });
}

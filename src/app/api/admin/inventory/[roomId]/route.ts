import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ roomId: string }> },
) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const { roomId } = await context.params;
  const room = await prisma.roomType.findUnique({
    where: { id: roomId },
    select: { id: true, _count: { select: { bookings: true } } },
  });
  if (!room) {
    return NextResponse.json({ error: "ইনভেন্টরি রেকর্ড পাওয়া যায়নি।" }, { status: 404 });
  }
  if (room._count.bookings > 0) {
    return NextResponse.json(
      { error: "এই রুমে বুকিং আছে, তাই ইনভেন্টরি মুছতে পারবেন না।" },
      { status: 409 },
    );
  }

  await prisma.roomType.delete({ where: { id: roomId } });
  return NextResponse.json({ deleted: true });
}

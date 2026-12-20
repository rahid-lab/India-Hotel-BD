import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { withPerformanceTiming } from "@/lib/performance";

export class RoomUnavailableError extends Error {
  constructor() {
    super("No room inventory is available for the selected dates.");
    this.name = "RoomUnavailableError";
  }
}

export async function assertRoomAvailableForDates(
  transaction: Prisma.TransactionClient,
  roomTypeId: string,
  totalRooms: number,
  checkIn: Date,
  checkOut: Date,
  excludeBookingId?: string,
) {
  const pendingCutoff = new Date(Date.now() - 15 * 60 * 1000);
  const overlappingBookings = await withPerformanceTiming(
    "db.booking.inventory-overlap",
    () => transaction.booking.findMany({
      where: {
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        roomTypeId,
        OR: [
          { status: { in: ["confirmed", "completed"] } },
          {
            status: "pending_payment",
            createdAt: { gt: pendingCutoff },
          },
        ],
        checkIn: { lt: checkOut },
        checkOut: { gt: checkIn },
      },
      select: { checkIn: true, checkOut: true },
    }),
  );

  for (
    let night = new Date(checkIn);
    night < checkOut;
    night = new Date(night.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const nextNight = new Date(night.getTime() + 24 * 60 * 60 * 1000);
    const overlapping = overlappingBookings.filter(
      (booking) => booking.checkIn < nextNight && booking.checkOut > night,
    ).length;
    if (overlapping >= totalRooms) throw new RoomUnavailableError();
  }
}

function isRetryableTransactionError(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2034";
  }
  return error instanceof Error && /database is locked|SQLITE_BUSY/i.test(error.message);
}

export async function withSerializableRetry<T>(
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (!isRetryableTransactionError(error) || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
  throw new Error("Serializable transaction retry limit exceeded.");
}

export type InventoryBooking = {
  checkIn: Date;
  checkOut: Date;
  createdAt: Date;
  status: string;
};

export type RoomInventoryNight = {
  date: string;
  bookedRooms: number;
  availableRooms: number | null;
  providerPendingBookings: number;
};

export function calculateRoomInventory(
  totalRooms: number,
  source: string,
  checkIn: Date,
  checkOut: Date,
  bookings: readonly InventoryBooking[],
  now = new Date(),
): RoomInventoryNight[] {
  const pendingCutoff = now.getTime() - 15 * 60 * 1000;
  const nights: RoomInventoryNight[] = [];

  for (
    let night = new Date(checkIn);
    night < checkOut;
    night = new Date(night.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const nextNight = new Date(night.getTime() + 24 * 60 * 60 * 1000);
    const overlapping = bookings.filter(
      (booking) => booking.checkIn < nextNight && booking.checkOut > night,
    );
    const bookedRooms = overlapping.filter(
      (booking) =>
        booking.status === "confirmed" ||
        booking.status === "completed" ||
        (booking.status === "pending_payment" && booking.createdAt.getTime() > pendingCutoff),
    ).length;
    const providerPendingBookings = overlapping.filter(
      (booking) => booking.status === "provider_booking_pending",
    ).length;

    nights.push({
      date: night.toISOString().slice(0, 10),
      bookedRooms,
      availableRooms:
        source === "custom" ? Math.max(0, totalRooms - bookedRooms) : null,
      providerPendingBookings,
    });
  }

  return nights;
}

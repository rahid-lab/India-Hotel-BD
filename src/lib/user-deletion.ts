export const MAX_BULK_USER_DELETIONS = 500;

export function isUserDeletable(bookingCount: number) {
  return Number.isInteger(bookingCount) && bookingCount === 0;
}

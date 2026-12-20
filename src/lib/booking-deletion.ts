import { PaymentStatus } from "@prisma/client";

export const MAX_BULK_BOOKING_DELETIONS = 500;

export const BULK_DELETABLE_PAYMENT_STATUSES: PaymentStatus[] = [
  PaymentStatus.DEMO,
  PaymentStatus.SANDBOX_PAID,
  PaymentStatus.FAILED,
  PaymentStatus.REFUNDED,
];

export function isBulkDeletablePaymentStatus(paymentStatus: string) {
  const normalized = paymentStatus.toUpperCase();
  return BULK_DELETABLE_PAYMENT_STATUSES.some((status) => status === normalized);
}

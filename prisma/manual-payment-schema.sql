-- Apply once to a backed-up/staging PostgreSQL database before deploying this schema.
-- Existing payment values are retained; unsupported values stop the migration.
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Booking"
    WHERE "paymentMethod" IS NULL
       OR "paymentMethod" NOT IN ('bkash', 'nagad', 'rocket', 'demo', 'sslcommerz_sandbox', 'card')
  ) THEN
    RAISE EXCEPTION 'Booking.paymentMethod contains an unmapped value; inspect distinct values before migrating.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "Booking"
    WHERE "paymentStatus" IS NULL
       OR "paymentStatus" NOT IN ('pending', 'paid', 'rejected', 'demo', 'failed', 'sandbox_paid', 'refunded')
  ) THEN
    RAISE EXCEPTION 'Booking.paymentStatus contains an unmapped value; inspect distinct values before migrating.';
  END IF;

  IF EXISTS (
    SELECT upper(btrim("paymentTransactionId"))
    FROM "Booking"
    WHERE "paymentTransactionId" IS NOT NULL
    GROUP BY upper(btrim("paymentTransactionId"))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Transaction IDs collide after case normalization; resolve duplicates before migrating.';
  END IF;
END
$$;

CREATE TYPE "PaymentMethod" AS ENUM (
  'bkash',
  'nagad',
  'rocket',
  'demo',
  'sslcommerz_sandbox',
  'card'
);

CREATE TYPE "PaymentStatus" AS ENUM (
  'pending',
  'paid',
  'rejected',
  'demo',
  'failed',
  'sandbox_paid',
  'refunded'
);

CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

ALTER TABLE "Booking"
  ALTER COLUMN "paymentStatus" DROP DEFAULT;

ALTER TABLE "Booking"
  ALTER COLUMN "paymentMethod" TYPE "PaymentMethod"
    USING "paymentMethod"::text::"PaymentMethod",
  ALTER COLUMN "paymentStatus" TYPE "PaymentStatus"
    USING "paymentStatus"::text::"PaymentStatus";

ALTER TABLE "Booking"
  ADD COLUMN "guestPhone" TEXT,
  ADD COLUMN "guestEmail" TEXT,
  ADD COLUMN "adminNote" TEXT,
  ADD COLUMN "bookingStatus" "BookingStatus" NOT NULL DEFAULT 'PENDING';

UPDATE "Booking"
SET "paymentTransactionId" = upper(btrim("paymentTransactionId"))
WHERE "paymentTransactionId" IS NOT NULL;

UPDATE "Booking"
SET "bookingStatus" = CASE
  WHEN "status" IN ('confirmed', 'completed') THEN 'CONFIRMED'::"BookingStatus"
  WHEN "status" IN ('cancelled', 'payment_failed') THEN 'CANCELLED'::"BookingStatus"
  ELSE 'PENDING'::"BookingStatus"
END;

ALTER TABLE "Booking"
  ALTER COLUMN "paymentStatus" SET DEFAULT 'pending';

COMMIT;

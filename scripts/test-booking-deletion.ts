import assert from "node:assert/strict";
import { isBulkDeletablePaymentStatus } from "../src/lib/booking-deletion";

for (const status of ["demo", "sandbox_paid", "failed", "refunded"]) {
  assert.equal(isBulkDeletablePaymentStatus(status), true, `${status} should be deletable`);
}

for (const status of ["pending", "paid", "PENDING", "VERIFIED", "REJECTED", "unknown", ""]) {
  assert.equal(isBulkDeletablePaymentStatus(status), false, `${status} must be preserved`);
}

console.log("Bulk booking deletion safety checks passed.");

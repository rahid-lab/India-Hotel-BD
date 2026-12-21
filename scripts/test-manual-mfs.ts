import assert from "node:assert/strict";
import {
  getMfsReceiverNumber,
  isManualMfsConfigured,
} from "../src/lib/manual-mfs";
import { isPaymentMethodConfigured } from "../src/lib/payment-config";

const originalEnabled = process.env.MFS_MANUAL_PAYMENTS_ENABLED;
const originalExchangeRateKey = process.env.EXCHANGERATE_API_KEY;
const receiverEnvKeys = [
  "MFS_RECEIVER_NUMBER",
  "MFS_BKASH_RECEIVER_NUMBER",
  "MFS_NAGAD_RECEIVER_NUMBER",
  "MFS_ROCKET_RECEIVER_NUMBER",
] as const;
const originalReceivers = receiverEnvKeys.map((key) => process.env[key]);

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

try {
  process.env.MFS_MANUAL_PAYMENTS_ENABLED = "true";
  process.env.EXCHANGERATE_API_KEY = "your_exchangerate_api_key";
  receiverEnvKeys.forEach((key) => delete process.env[key]);
  const methods = ["BKASH", "NAGAD", "ROCKET"] as const;
  assert.deepEqual(methods.map(getMfsReceiverNumber), ["", "", ""]);
  assert.equal(methods.every(isPaymentMethodConfigured), false);
  assert.equal(isManualMfsConfigured(), false);

  process.env.EXCHANGERATE_API_KEY = "fixture-exchange-key";
  assert.equal(isManualMfsConfigured(), false);
  process.env.MFS_RECEIVER_NUMBER = "01712345678";
  assert.equal(methods.every(isPaymentMethodConfigured), true);
  assert.equal(isManualMfsConfigured(), true);

  process.env.MFS_BKASH_RECEIVER_NUMBER = "01812345678";
  assert.equal(getMfsReceiverNumber("BKASH"), "01812345678");
  assert.equal(getMfsReceiverNumber("NAGAD"), "01712345678");
  assert.equal(isManualMfsConfigured(), true);
  process.env.MFS_NAGAD_RECEIVER_NUMBER = "12345";
  assert.equal(isManualMfsConfigured(), false);
  process.env.MFS_NAGAD_RECEIVER_NUMBER = "01712345678";
  assert.equal(isManualMfsConfigured(), true);

  process.env.MFS_RECEIVER_NUMBER = "12345";
  delete process.env.MFS_BKASH_RECEIVER_NUMBER;
  assert.equal(isManualMfsConfigured(), false);
  process.env.MFS_MANUAL_PAYMENTS_ENABLED = "false";
  assert.equal(isManualMfsConfigured(), false);

  console.log("Manual MFS configuration checks passed.");
} finally {
  restore("MFS_MANUAL_PAYMENTS_ENABLED", originalEnabled);
  restore("EXCHANGERATE_API_KEY", originalExchangeRateKey);
  receiverEnvKeys.forEach((key, index) => restore(key, originalReceivers[index]));
}

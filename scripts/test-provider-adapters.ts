import assert from "node:assert/strict";
import {
  getExchangeRates,
} from "../src/lib/exchange-rates";
import {
  HotelSearchError,
  isStayApiFreeTierLimitError,
} from "../src/lib/hotel-api";
import {
  checkTwilioVerification,
  normalizePhoneNumber,
  phoneNumberLookupCandidates,
  sendTwilioVerification,
} from "../src/lib/twilio-verify";

async function main() {
  const originalFetch = globalThis.fetch;
  const keys = [
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_VERIFY_SERVICE_SID",
    "EXCHANGERATE_API_KEY",
  ] as const;
  const originalValues = new Map(keys.map((key) => [key, process.env[key]]));
  for (const [key, value] of [
    ["TWILIO_ACCOUNT_SID", "AC" + "1".repeat(32)],
    ["TWILIO_AUTH_TOKEN", "t".repeat(32)],
    ["TWILIO_VERIFY_SERVICE_SID", "VA" + "2".repeat(32)],
    ["EXCHANGERATE_API_KEY", "test-key"],
  ]) {
    Reflect.set(process.env, key, value);
  }

  const requests: Array<{ url: string; body: string }> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const body = String(init?.body || "");
    requests.push({ url, body });

    if (url.endsWith("/Verifications")) {
      return new Response(JSON.stringify({ status: "pending" }), { status: 201 });
    }
    if (url.endsWith("/VerificationCheck") && body.includes("Code=123456")) {
      return new Response(JSON.stringify({ status: "approved" }), { status: 200 });
    }
    if (url.endsWith("/VerificationCheck")) {
      return new Response(JSON.stringify({ status: "pending" }), { status: 400 });
    }
    return new Response(JSON.stringify({
      result: "success",
      time_last_update_utc: "test timestamp",
      conversion_rates: { BDT: 1.4, USD: 0.012 },
    }), { status: 200 });
  };

  try {
    assert.equal(normalizePhoneNumber("01712345678"), "+8801712345678");
    assert.equal(normalizePhoneNumber("+880 1712-345678"), "+8801712345678");
    assert.equal(normalizePhoneNumber("invalid"), null);
    const phoneCandidates = phoneNumberLookupCandidates("+8801712345678");
    assert.ok(phoneCandidates.includes("01712345678"));
    assert.ok(phoneCandidates.includes("+880 1712345678"));
    assert.ok(phoneCandidates.includes("+880 1712-345678"));
    assert.equal(
      isStayApiFreeTierLimitError(new HotelSearchError("free_tier_limit_reached", 429)),
      true,
    );
    assert.equal(isStayApiFreeTierLimitError(new Error("provider unavailable")), false);

    await sendTwilioVerification("+8801712345678");
    assert.equal(await checkTwilioVerification("+8801712345678", "123456"), true);
    assert.equal(await checkTwilioVerification("+8801712345678", "000000"), false);
    assert.ok(requests[0].url.endsWith("/Verifications"));
    assert.ok(requests[0].body.includes("To=%2B8801712345678"));

    const rates = await getExchangeRates();
    assert.deepEqual(
      { INR: rates.INR, BDT: rates.BDT, USD: rates.USD },
      { INR: 1, BDT: 1.4, USD: 0.012 },
    );
    assert.ok(requests[3].url.includes("/latest/INR"));
    console.log("Twilio Verify and ExchangeRate-API adapter tests passed.");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of originalValues) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else Reflect.set(process.env, key, value);
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

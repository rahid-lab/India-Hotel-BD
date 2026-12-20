import assert from "node:assert/strict";
import {
  getSSLCommerzAppOrigin,
  initializeSSLCommerzSandboxPayment,
  isSSLCommerzSandboxConfigured,
  validateSSLCommerzSandboxPayment,
} from "../src/lib/sslcommerz";

const originalFetch = globalThis.fetch;
const originalStoreId = process.env.SSLCOMMERZ_STORE_ID;
const originalStorePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
const originalNodeEnv = process.env.NODE_ENV;
const originalAppBaseUrl = process.env.APP_BASE_URL;
const originalManualPaymentsEnabled = process.env.MFS_MANUAL_PAYMENTS_ENABLED;

async function main() {
  Reflect.set(process.env, "NODE_ENV", "test");
  delete process.env.APP_BASE_URL;
  process.env.SSLCOMMERZ_STORE_ID = "fixture-store-id";
  process.env.SSLCOMMERZ_STORE_PASSWORD = "fixture-store-password";
  assert.equal(isSSLCommerzSandboxConfigured(), true);
  process.env.MFS_MANUAL_PAYMENTS_ENABLED = "true";
  assert.equal(isSSLCommerzSandboxConfigured(), false);
  await assert.rejects(
    initializeSSLCommerzSandboxPayment({ tran_id: "IHB-MANUAL-MODE-1" }),
    /disabled while manual wallet payments are enabled/,
  );
  if (originalManualPaymentsEnabled === undefined) delete process.env.MFS_MANUAL_PAYMENTS_ENABLED;
  else process.env.MFS_MANUAL_PAYMENTS_ENABLED = originalManualPaymentsEnabled;

  const requests: URL[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input.toString());
    requests.push(url);
    assert.equal(init?.cache, "no-store");
    if (url.pathname === "/gwprocess/v4/api.php") {
      assert.equal(url.origin, "https://sandbox.sslcommerz.com");
      assert.equal(init?.method, "POST");
      const body = init?.body;
      assert.ok(body instanceof FormData);
      assert.equal(body.get("store_id"), "fixture-store-id");
      assert.equal(body.get("store_passwd"), "fixture-store-password");
      assert.equal(body.get("tran_id"), "IHB-FIXTURE-1");
      return Response.json({
        status: "SUCCESS",
        GatewayPageURL: "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=fixture",
      });
    }

    assert.equal(url.pathname, "/validator/api/validationserverAPI.php");
    assert.equal(url.searchParams.get("val_id"), "fixture-validation-id");
    assert.equal(url.searchParams.get("store_id"), "fixture-store-id");
    assert.equal(url.searchParams.get("store_passwd"), "fixture-store-password");
    return Response.json({
      status: "VALID",
      tran_id: "IHB-FIXTURE-1",
      amount: "1234.50",
      currency: "BDT",
      store_id: "fixture-store-id",
    });
  };

  try {
    const gatewayUrl = await initializeSSLCommerzSandboxPayment({
      tran_id: "IHB-FIXTURE-1",
      total_amount: "1234.50",
      currency: "BDT",
    });
    assert.equal(
      gatewayUrl,
      "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=fixture",
    );
    assert.equal(getSSLCommerzAppOrigin("http://localhost:3000/api/bookings"), "http://localhost:3000");
    assert.throws(
      () => getSSLCommerzAppOrigin("https://untrusted.example/api/bookings"),
      /valid application origin/,
    );
    const validation = await validateSSLCommerzSandboxPayment("fixture-validation-id");
    assert.deepEqual(validation, {
      status: "VALID",
      transactionId: "IHB-FIXTURE-1",
      amount: 1234.5,
      currency: "BDT",
      storeId: "fixture-store-id",
    });
    assert.equal(requests.length, 2);

    globalThis.fetch = async () => Response.json({
      status: "SUCCESS",
      GatewayPageURL: "https://attacker.example/payment",
    });
    await assert.rejects(
      initializeSSLCommerzSandboxPayment({ tran_id: "IHB-FIXTURE-2" }),
      /untrusted payment URL/,
    );

    process.env.SSLCOMMERZ_STORE_ID = "your_sslcommerz_sandbox_store_id";
    assert.equal(isSSLCommerzSandboxConfigured(), false);
    Reflect.set(process.env, "NODE_ENV", "production");
    assert.equal(isSSLCommerzSandboxConfigured(), false);
    await assert.rejects(
      initializeSSLCommerzSandboxPayment({ tran_id: "IHB-FIXTURE-3" }),
      /disabled in production/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStoreId === undefined) delete process.env.SSLCOMMERZ_STORE_ID;
    else process.env.SSLCOMMERZ_STORE_ID = originalStoreId;
    if (originalStorePassword === undefined) delete process.env.SSLCOMMERZ_STORE_PASSWORD;
    else process.env.SSLCOMMERZ_STORE_PASSWORD = originalStorePassword;
    if (originalNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", originalNodeEnv);
    if (originalAppBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = originalAppBaseUrl;
    if (originalManualPaymentsEnabled === undefined) delete process.env.MFS_MANUAL_PAYMENTS_ENABLED;
    else process.env.MFS_MANUAL_PAYMENTS_ENABLED = originalManualPaymentsEnabled;
  }

  console.log("SSLCommerz sandbox adapter tests passed.");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

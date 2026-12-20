const SANDBOX_ORIGIN = "https://sandbox.sslcommerz.com";
const REQUEST_TIMEOUT_MS = 10_000;

type JsonRecord = Record<string, unknown>;

export class SSLCommerzError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "SSLCommerzError";
  }
}

export type SSLCommerzValidation = {
  status: "VALID" | "VALIDATED";
  transactionId: string;
  amount: number;
  currency: string;
  storeId?: string;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function isPlaceholder(value: string) {
  return /^(your_|replace_|<|example)/i.test(value);
}

function credentials() {
  if (process.env.MFS_MANUAL_PAYMENTS_ENABLED === "true") {
    throw new SSLCommerzError(
      "SSLCommerz sandbox is disabled while manual wallet payments are enabled.",
      503,
    );
  }
  if (process.env.NODE_ENV === "production") {
    throw new SSLCommerzError("SSLCommerz sandbox checkout is disabled in production.", 503);
  }
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  if (
    !storeId ||
    !storePassword ||
    isPlaceholder(storeId) ||
    isPlaceholder(storePassword)
  ) {
    throw new SSLCommerzError(
      "SSLCommerz sandbox store credentials are not configured.",
      503,
    );
  }
  return { storeId, storePassword };
}

export function isSSLCommerzSandboxConfigured() {
  if (process.env.MFS_MANUAL_PAYMENTS_ENABLED === "true") return false;
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();
  return process.env.NODE_ENV !== "production" &&
    Boolean(
      storeId &&
      storePassword &&
      !isPlaceholder(storeId) &&
      !isPlaceholder(storePassword),
    );
}

export function getSSLCommerzAppOrigin(requestUrl?: string) {
  const configuredUrl = process.env.APP_BASE_URL?.trim();
  const baseUrl = configuredUrl || requestUrl;
  if (!baseUrl) {
    throw new SSLCommerzError("APP_BASE_URL is required for SSLCommerz callbacks.", 503);
  }
  try {
    const url = new URL(baseUrl);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (!configuredUrl && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    ) {
      throw new Error("Invalid callback origin");
    }
    return url.origin;
  } catch {
    throw new SSLCommerzError("APP_BASE_URL must be a valid application origin.", 503);
  }
}

async function readJson(response: Response, providerError: string): Promise<JsonRecord> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new SSLCommerzError(providerError, 502);
  }
  if (!isRecord(payload)) throw new SSLCommerzError(providerError, 502);
  return payload;
}

export async function initializeSSLCommerzSandboxPayment(
  fields: Readonly<Record<string, string>>,
) {
  const { storeId, storePassword } = credentials();
  const body = new FormData();
  body.set("store_id", storeId);
  body.set("store_passwd", storePassword);
  for (const [key, value] of Object.entries(fields)) body.set(key, value);

  let response: Response;
  try {
    response = await fetch(`${SANDBOX_ORIGIN}/gwprocess/v4/api.php`, {
      method: "POST",
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new SSLCommerzError("SSLCommerz sandbox request timed out.", 504);
    }
    throw new SSLCommerzError("Could not reach SSLCommerz sandbox.", 502);
  }

  const payload = await readJson(response, "SSLCommerz sandbox returned an invalid response.");
  if (!response.ok || payload.status !== "SUCCESS") {
    throw new SSLCommerzError("SSLCommerz sandbox could not initialize the payment.", 502);
  }

  const gatewayPageUrl = readString(payload.GatewayPageURL);
  if (!gatewayPageUrl) {
    throw new SSLCommerzError("SSLCommerz sandbox did not return a payment URL.", 502);
  }
  let gatewayUrl: URL;
  try {
    gatewayUrl = new URL(gatewayPageUrl);
  } catch {
    throw new SSLCommerzError("SSLCommerz sandbox returned an invalid payment URL.", 502);
  }
  if (
    gatewayUrl.origin !== SANDBOX_ORIGIN ||
    gatewayUrl.protocol !== "https:" ||
    gatewayUrl.username ||
    gatewayUrl.password
  ) {
    throw new SSLCommerzError("SSLCommerz sandbox returned an untrusted payment URL.", 502);
  }
  return gatewayUrl.toString();
}

export async function validateSSLCommerzSandboxPayment(validationId: string) {
  const { storeId, storePassword } = credentials();
  if (!validationId.trim() || validationId.length > 200) {
    throw new SSLCommerzError("SSLCommerz validation ID is invalid.", 400);
  }
  const url = new URL("/validator/api/validationserverAPI.php", SANDBOX_ORIGIN);
  url.search = new URLSearchParams({
    val_id: validationId,
    store_id: storeId,
    store_passwd: storePassword,
    v: "1",
    format: "json",
  }).toString();

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new SSLCommerzError("SSLCommerz payment validation timed out.", 504);
    }
    throw new SSLCommerzError("Could not validate payment with SSLCommerz sandbox.", 502);
  }

  const payload = await readJson(response, "SSLCommerz validation returned an invalid response.");
  const status = readString(payload.status);
  const transactionId = readString(payload.tran_id);
  const amount = Number(payload.amount);
  const currency = readString(payload.currency);
  if (
    !response.ok ||
    (status !== "VALID" && status !== "VALIDATED") ||
    !transactionId ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !currency
  ) {
    throw new SSLCommerzError("SSLCommerz did not validate the sandbox payment.", 400);
  }

  return {
    status,
    transactionId,
    amount,
    currency: currency.toUpperCase(),
    storeId: readString(payload.store_id),
  } satisfies SSLCommerzValidation;
}

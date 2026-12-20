type JsonRecord = Record<string, unknown>;

export class TwilioVerifyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly providerCode?: number,
  ) {
    super(message);
    this.name = "TwilioVerifyError";
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getTwilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  if (
    !accountSid ||
    !/^AC[a-f0-9]{32}$/i.test(accountSid) ||
    !authToken ||
    authToken.length < 20 ||
    /^(your|replace|change|set)[-_ ]/i.test(authToken) ||
    !serviceSid ||
    !/^VA[a-f0-9]{32}$/i.test(serviceSid)
  ) {
    throw new TwilioVerifyError("Twilio Verify credentials are not configured.", 503);
  }
  return { accountSid, authToken, serviceSid };
}

export function normalizePhoneNumber(input: string) {
  const compact = input.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;

  const digits = compact.replace(/\D/g, "");
  if (/^0\d{10}$/.test(digits)) return `+880${digits.slice(1)}`;
  if (/^8801\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

export function phoneNumberLookupCandidates(normalizedPhone: string) {
  const candidates = new Set([normalizedPhone, normalizedPhone.slice(1)]);
  if (/^\+8801\d{9}$/.test(normalizedPhone)) {
    const mobileNumber = normalizedPhone.slice(4);
    const localNumber = `0${mobileNumber}`;
    candidates.add(localNumber);
    candidates.add(`+880 ${mobileNumber}`);
    candidates.add(`+880 ${mobileNumber.slice(0, 4)}-${mobileNumber.slice(4)}`);
    candidates.add(`${localNumber.slice(0, 5)}-${localNumber.slice(5)}`);
  }
  return [...candidates];
}

async function requestTwilio(
  resource: "Verifications" | "VerificationCheck",
  params: URLSearchParams,
) {
  const { accountSid, authToken, serviceSid } = getTwilioConfig();
  const endpoint = resource === "Verifications"
    ? `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/Verifications`
    : `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/VerificationCheck`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new TwilioVerifyError("Could not reach Twilio Verify.", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new TwilioVerifyError("Twilio Verify returned an invalid response.", 502);
  }
  const providerCode = isRecord(payload) && typeof payload.code === "number"
    ? payload.code
    : undefined;
  return { response, payload, providerCode };
}

export async function sendTwilioVerification(phone: string) {
  const params = new URLSearchParams({ To: phone, Channel: "sms" });
  const { response, providerCode } = await requestTwilio("Verifications", params);
  if (!response.ok) {
    throw new TwilioVerifyError(
      "Twilio could not send the verification code.",
      response.status === 429 ? 429 : 502,
      providerCode,
    );
  }
}

export async function checkTwilioVerification(phone: string, code: string) {
  const params = new URLSearchParams({ To: phone, Code: code });
  const { response, payload, providerCode } = await requestTwilio("VerificationCheck", params);
  if (response.status === 400 || response.status === 404) return false;
  if (!response.ok) {
    throw new TwilioVerifyError(
      "Twilio could not verify the code.",
      response.status === 429 ? 429 : 502,
      providerCode,
    );
  }
  return isRecord(payload) && payload.status === "approved";
}

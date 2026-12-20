type JsonRecord = Record<string, unknown>;

export type ExchangeRates = {
  INR: 1;
  BDT: number;
  USD: number;
  updatedAt: string;
};

export class ExchangeRateError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ExchangeRateError";
  }
}

export function isExchangeRateConfigured() {
  const apiKey = process.env.EXCHANGERATE_API_KEY?.trim();
  return Boolean(
    apiKey &&
    apiKey.length >= 8 &&
    !/^(your|replace|change|set)[-_ ]/i.test(apiKey),
  );
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function getExchangeRates(): Promise<ExchangeRates> {
  const apiKey = process.env.EXCHANGERATE_API_KEY?.trim();
  if (!isExchangeRateConfigured() || !apiKey) {
    throw new ExchangeRateError("ExchangeRate-API is not configured.", 503);
  }

  let response: Response;
  try {
    response = await fetch(
      `https://v6.exchangerate-api.com/v6/${encodeURIComponent(apiKey)}/latest/INR`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8_000) },
    );
  } catch {
    throw new ExchangeRateError("Could not reach ExchangeRate-API.", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ExchangeRateError("ExchangeRate-API returned an invalid response.", 502);
  }
  if (!response.ok || !isRecord(payload) || payload.result !== "success") {
    throw new ExchangeRateError("ExchangeRate-API did not return usable rates.", 502);
  }

  const rates = payload.conversion_rates;
  if (
    !isRecord(rates) ||
    typeof rates.BDT !== "number" ||
    !Number.isFinite(rates.BDT) ||
    rates.BDT <= 0 ||
    typeof rates.USD !== "number" ||
    !Number.isFinite(rates.USD) ||
    rates.USD <= 0
  ) {
    throw new ExchangeRateError("ExchangeRate-API omitted a valid BDT or USD rate.", 502);
  }

  return {
    INR: 1,
    BDT: rates.BDT,
    USD: rates.USD,
    updatedAt: typeof payload.time_last_update_utc === "string"
      ? payload.time_last_update_utc
      : "",
  };
}

import { NextResponse } from "next/server";
import { ExchangeRateError, getExchangeRates } from "@/lib/exchange-rates";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ rates: await getExchangeRates() });
  } catch (error) {
    if (error instanceof ExchangeRateError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

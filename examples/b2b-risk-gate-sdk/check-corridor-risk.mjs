/**
 * GeoMacro Pre-Execution Risk Gate Helper (zero dependencies, Node 18+ / Bun / Edge)
 * Supports two B2B payer models with zero end-user checkout friction:
 *   1. Prepaid gmk_live API key (DApp backends, crypto payroll, DAO/Safe treasuries)
 *   2. Programmatic x402 v2 payment header (AI agent wallets on Base/Polygon/Arc/X Layer/BSC)
 *
 * Non-custodial guarantee: execution_authorized is always false at the GeoMacro boundary.
 * Your application or treasury policy makes the final decision and controls signing.
 */

const DEFAULT_ENDPOINT = "https://geomacro.live/api/v1/risk-gate";

export async function checkCorridorRisk({
  origin,
  destination,
  tier = "FOCUSED",
  apiKey = process.env.GEOMACRO_API_KEY,
  paymentHeader,
  endpoint = DEFAULT_ENDPOINT,
  timeoutMs = 8000,
} = {}) {
  if (!origin || !destination) {
    throw new Error("Both origin and destination ISO3 country codes are required (e.g. 'USA', 'UAE').");
  }

  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }
  if (paymentHeader) {
    headers["PAYMENT-SIGNATURE"] = paymentHeader;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        subject: {
          type: "corridor",
          origin: String(origin).toUpperCase(),
          destination: String(destination).toUpperCase(),
        },
        tier: String(tier).toUpperCase(),
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);

    if (res.status === 402) {
      return {
        ok: false,
        paymentRequired: true,
        status: 402,
        checkoutUrl: "https://geomacro.live/pricing",
        paymentRequirements: res.headers.get("PAYMENT-REQUIRED") || null,
        body: data,
        executionAuthorized: false,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        paymentRequired: false,
        status: res.status,
        body: data,
        executionAuthorized: false,
      };
    }

    return {
      ok: true,
      paymentRequired: false,
      status: res.status,
      decision: data?.decision || data?.recommendation || "REVIEW",
      data,
      executionAuthorized: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

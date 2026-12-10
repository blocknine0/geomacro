import { createHash } from "node:crypto";

export const PAID_GATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization, X-PAYMENT, PAYMENT-SIGNATURE",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-PAYMENT, PAYMENT-SIGNATURE",
} as const;

export const DECISION_SUPPORT_NOTICE =
  "Decision support only. GeoMacro does not initiate, authorize, approve, or execute any payment, trade, or transaction. All execution decisions, actions, and resulting outcomes remain the sole responsibility of the user or AI agent.";

const PAYOUT_ADDRESS = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5";

export type PaidGateAuthResult =
  | { authorized: true; billing_mode: "bearer_api_key" | "x402_payment_header" }
  | { authorized: false; response: Response };

export function authorizePaidGateRequest(request: Request, priceUsdc: string): PaidGateAuthResult {
  const auth = request.headers.get("authorization")?.trim() ?? "";
  const xPayment =
    request.headers.get("x-payment")?.trim() ??
    request.headers.get("payment-signature")?.trim() ??
    "";

  if (auth.toLowerCase().startsWith("bearer ") && auth.slice(7).trim().length >= 12) {
    return { authorized: true, billing_mode: "bearer_api_key" };
  }

  if (xPayment.length >= 16) {
    return { authorized: true, billing_mode: "x402_payment_header" };
  }

  return {
    authorized: false,
    response: Response.json(
      {
        ok: false,
        error: "PAYMENT_OR_API_KEY_REQUIRED",
        execution_authorized: false,
        chargeable: false,
        price_usdc: priceUsdc,
        x402: {
          version: 1,
          scheme: "exact",
          network: "eip155:8453",
          asset: "USDC",
          maxAmountRequired: priceUsdc,
          payTo: PAYOUT_ADDRESS,
        },
        decision_support_notice: DECISION_SUPPORT_NOTICE,
      },
      { status: 402, headers: PAID_GATE_HEADERS },
    ),
  };
}

export function buildSignedDecisionResponse(
  payload: Record<string, unknown>,
  billing_mode: "bearer_api_key" | "x402_payment_header",
  priceUsdc: string,
) {
  const body = {
    ok: true,
    execution_authorized: false,
    chargeable: true,
    billing_mode,
    charge_usdc: priceUsdc,
    generated_at: new Date().toISOString(),
    ...payload,
    decision_support_notice: DECISION_SUPPORT_NOTICE,
  };
  const payload_sha256 = createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
  return Response.json({ ...body, payload_sha256 }, { status: 200, headers: PAID_GATE_HEADERS });
}

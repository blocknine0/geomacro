import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import {
  decodeCoinbasePaymentHeader,
  getCoinbaseX402Config,
  settleCoinbaseX402,
  verifyCoinbaseX402,
  type CoinbaseX402Tier,
} from "./coinbase-x402.server";
import { fetchWithoutRedirect } from "./fetch-without-redirect";
import { callCustomerWorker } from "./customer-auth.server";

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
const CONTROL_PLANE_FALLBACK = "https://geomacro-control-plane.daspallab202391.workers.dev";

export type PaidGateAuthResult =
  | { authorized: true; billing_mode: "bearer_api_key" | "x402_payment_header" }
  | { authorized: false; response: Response };

function safeEqualSecret(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function unauthorizedResponse(error: string, status: number, priceUsdc: string) {
  return Response.json(
    {
      ok: false,
      error,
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
    { status, headers: PAID_GATE_HEADERS },
  );
}

export async function authorizePaidGateRequest(
  request: Request,
  priceUsdc: string,
  options?: { tier?: CoinbaseX402Tier; fetcher?: typeof fetchWithoutRedirect },
): Promise<PaidGateAuthResult> {
  const auth = request.headers.get("authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    const expectedAdminKey = String(process.env.GEOMACRO_CONTROL_PLANE_API_KEY ?? "").trim();
    if (expectedAdminKey && safeEqualSecret(token, expectedAdminKey)) {
      return { authorized: true, billing_mode: "bearer_api_key" };
    }
      const expectedApifyKey = String(process.env.APIFY_BRIDGE_KEY ?? "").trim();
      if (expectedApifyKey && safeEqualSecret(token, expectedApifyKey)) {
        return { authorized: true, billing_mode: "bearer_api_key" };
      }

    if (token.length >= 16) {
      if (!options?.fetcher && process.env.GEOMACRO_CUSTOMER_WORKER_URL && process.env.GEOMACRO_CUSTOMER_SSR_TOKEN) {
        try {
          const authz = await callCustomerWorker(request, "paid-debit", {
            api_key: token,
            capability: "structural_corridor_digest",
            request_id: `pg_${randomUUID()}`,
          });
          if (authz?.authorized === true || authz?.ok === true) {
            return { authorized: true, billing_mode: "bearer_api_key" };
          }
        } catch {
          // fall through to fail closed
        }
      } else {
        const origin = String(process.env.GEOMACRO_CONTROL_PLANE_URL ?? CONTROL_PLANE_FALLBACK).replace(/\/+$/, "");
        const fetcher = options?.fetcher ?? fetchWithoutRedirect;
        try {
          const res = await fetcher(`${origin}/v1/customer/account`, {
            method: "GET",
            redirect: "manual",
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
            signal: AbortSignal.timeout(2500),
          });
          if (res.status === 200 && !res.redirected) {
            return { authorized: true, billing_mode: "bearer_api_key" };
          }
        } catch {
          // fail closed below
        }
      }
    }
    return {
      authorized: false,
      response: unauthorizedResponse("INVALID_OR_UNVERIFIED_BEARER_KEY", 401, priceUsdc),
    };
  }

  const xPayment =
    request.headers.get("payment-signature")?.trim() ??
    request.headers.get("x-payment")?.trim() ??
    "";

  if (xPayment.length > 0) {
    try {
      const config = getCoinbaseX402Config({ tier: options?.tier ?? "BASIC" });
      if (!config) {
        return {
          authorized: false,
          response: unauthorizedResponse("X402_FACILITATOR_UNCONFIGURED", 402, priceUsdc),
        };
      }
      const payload = decodeCoinbasePaymentHeader(xPayment);
      const verified = await verifyCoinbaseX402(payload, config);
      if (!verified.isValid) {
        return {
          authorized: false,
          response: unauthorizedResponse("X402_PAYMENT_VERIFICATION_FAILED", 402, priceUsdc),
        };
      }
      const settled = await settleCoinbaseX402(payload, config);
      if (!settled.success) {
        return {
          authorized: false,
          response: unauthorizedResponse("X402_PAYMENT_SETTLEMENT_FAILED", 402, priceUsdc),
        };
      }
      return { authorized: true, billing_mode: "x402_payment_header" };
    } catch {
      return {
        authorized: false,
        response: unauthorizedResponse("X402_INVALID_PAYMENT_HEADER", 402, priceUsdc),
      };
    }
  }

  return {
    authorized: false,
    response: unauthorizedResponse("PAYMENT_OR_API_KEY_REQUIRED", 402, priceUsdc),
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

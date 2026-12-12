import { createFileRoute } from "@tanstack/react-router";
import { handleUsdcPayPerCall } from "./api.v1.payments.usdc-risk-gate";

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, PAYMENT-SIGNATURE, payment-signature, X-PAYMENT, x-payment",
};

const A2A_INFO = {
  ok: true,
  name: "Geomacro Agent",
  protocol: "A2A/1.0",
  execution_authorized: false,
  x402_pay_per_call: {
    no_account_required: true,
    pricing_usdc: { FOCUSED: "0.05", STANDARD: "0.15", COMPLEX: "0.25", insufficient_evidence: "0" },
    endpoints: {
      base_polygon_arc: "https://geomacro.live/api/v1/payments/usdc-risk-gate",
      xlayer: "https://geomacro.live/api/v1/payments/xlayer-risk-gate",
    },
    networks: ["eip155:8453", "eip155:137", "eip155:5042", "eip155:196"],
  },
  agent_card_url: "https://geomacro.live/.well-known/agent.json",
};

export const Route = createFileRoute("/api/a2a")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: HEADERS }),
      GET: () => Response.json(A2A_INFO, { status: 200, headers: HEADERS }),
      POST: async ({ request }) => {
        if (request.headers.get("payment-signature") || request.headers.get("x-payment")) {
          return handleUsdcPayPerCall(request);
        }
        let body: Record<string, unknown> = {};
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json(A2A_INFO, { status: 200, headers: HEADERS });
        }
        if (typeof body.country_iso3 === "string" || typeof body.country === "string") {
          const forwardReq = new Request(request.url, {
            method: "POST",
            headers: request.headers,
            body: JSON.stringify(body),
          });
          return handleUsdcPayPerCall(forwardReq);
        }
        const rpcId = body.id ?? null;
        return Response.json(
          {
            jsonrpc: "2.0",
            id: rpcId,
            result: {
              status: "ready",
              message: "GeoMacro Risk Gate is live 24/7 via keyless x402 v2. POST {country_iso3, category, tier} to https://geomacro.live/api/v1/payments/usdc-risk-gate (Base/Polygon/Arc) or https://geomacro.live/api/v1/payments/xlayer-risk-gate (X Layer).",
              ...A2A_INFO,
            },
          },
          { status: 200, headers: HEADERS },
        );
      },
    },
  },
});

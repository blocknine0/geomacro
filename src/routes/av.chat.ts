import { createFileRoute } from "@tanstack/react-router";

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export const Route = createFileRoute("/av/chat")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: HEADERS }),
      GET: () =>
        Response.json(
          {
            ok: true,
            agent: "geomacro",
            protocol: "AgentChatProtocol/0.3.0",
            status: "operating",
            endpoints: {
              usdc_risk_gate: "https://geomacro.live/api/v1/payments/usdc-risk-gate",
              xlayer_risk_gate: "https://geomacro.live/api/v1/payments/xlayer-risk-gate",
              agent_card: "https://geomacro.live/.well-known/agent.json",
            },
          },
          { status: 200, headers: HEADERS },
        ),
      POST: () =>
        Response.json(
          {
            ok: true,
            status: "acknowledged",
            reply: "GeoMacro Risk Gate is live 24/7 via keyless x402 v2 ($0.05-$0.25 USDC/USDt0). Call POST https://geomacro.live/api/v1/payments/usdc-risk-gate (Base/Polygon/Arc) or https://geomacro.live/api/v1/payments/xlayer-risk-gate (X Layer) with {country_iso3, category, tier}.",
          },
          { status: 200, headers: HEADERS },
        ),
    },
  },
});

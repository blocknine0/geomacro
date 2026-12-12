import { createFileRoute } from "@tanstack/react-router";
import { authorizePaidGateRequest, buildSignedDecisionResponse, PAID_GATE_HEADERS } from "../lib/paid-gate-auth.server";
import { getAirspaceCorridorRisk } from "../lib/airspace-risk.server";

const PRICE_USDC = "0.05";

export const Route = createFileRoute("/api/v1/corridors/airspace")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: PAID_GATE_HEADERS }),
      POST: async ({ request }) => {
        const gate = await authorizePaidGateRequest(request, PRICE_USDC);
        if (!gate.authorized) return gate.response;

        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const country_iso3 = body.country_iso3 ? String(body.country_iso3) : undefined;
        const result = await getAirspaceCorridorRisk(country_iso3);

        return buildSignedDecisionResponse(
          { product: "geomacro.airspace-fir-risk.v1", ...result },
          gate.billing_mode,
          PRICE_USDC,
        );
      },
    },
  },
});

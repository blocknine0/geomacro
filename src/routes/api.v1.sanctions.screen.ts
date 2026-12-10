import { createFileRoute } from "@tanstack/react-router";
import { authorizePaidGateRequest, buildSignedDecisionResponse, PAID_GATE_HEADERS } from "../lib/paid-gate-auth.server";
import { screenSanctionsAndExportControls } from "../lib/sanctions-screening.server";

const PRICE_USDC = "0.10";

export const Route = createFileRoute("/api/v1/sanctions/screen")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: PAID_GATE_HEADERS }),
      POST: async ({ request }) => {
        const gate = await authorizePaidGateRequest(request, PRICE_USDC);
        if (!gate.authorized) return gate.response;

        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const country_iso3 = String(body.country_iso3 ?? "CHN").trim().toUpperCase();
        const entity_name = body.entity_name ? String(body.entity_name) : undefined;
        const hs_code = body.hs_code ? String(body.hs_code) : undefined;

        const result = await screenSanctionsAndExportControls({ country_iso3, entity_name, hs_code });
        return buildSignedDecisionResponse(
          { product: "geomacro.sanctions-export-screen.v1", ...result },
          gate.billing_mode,
          PRICE_USDC,
        );
      },
    },
  },
});

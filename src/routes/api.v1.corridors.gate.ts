import { createFileRoute } from "@tanstack/react-router";
import { authorizePaidGateRequest, buildSignedDecisionResponse, PAID_GATE_HEADERS } from "../lib/paid-gate-auth.server";
import { buildGeopoliticsPaidMatrix } from "../lib/paid-risk-gate-geopolitics-matrix";
import { buildCriticalMineralsPaidMatrix } from "../lib/paid-risk-gate-minerals-matrix";
import { getLiveChokepoints } from "../lib/live-chokepoints.server";

const PRICE_USDC = "0.15";

export const Route = createFileRoute("/api/v1/corridors/gate")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: PAID_GATE_HEADERS }),
      POST: async ({ request }) => {
        const gate = await authorizePaidGateRequest(request, PRICE_USDC);
        if (!gate.authorized) return gate.response;

        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const origin = String(body.origin_iso3 ?? "IND").trim().toUpperCase();
        const destination = String(body.destination_iso3 ?? "DEU").trim().toUpperCase();
        const hsCode = body.hs_code ? String(body.hs_code).trim() : undefined;

        const [liveCp] = await Promise.all([getLiveChokepoints()]);
        const relevantChokepoints = liveCp.chokepoints.filter(
          (cp) => cp.countries.includes(origin) || cp.countries.includes(destination),
        );

        const originGeo = buildGeopoliticsPaidMatrix({ countryIso3: origin, tier: "complex_full", decision: "CONTINUE" }) as Record<string, unknown>;
        const destGeo = buildGeopoliticsPaidMatrix({ countryIso3: destination, tier: "complex_full", decision: "CONTINUE" }) as Record<string, unknown>;
        const originMin = buildCriticalMineralsPaidMatrix({ countryIso3: origin, tier: "complex_full", decision: "CONTINUE" }) as Record<string, unknown>;

        const maxWarRiskBps = relevantChokepoints.reduce((acc, c) => Math.max(acc, c.war_risk_insurance_bps), 10);
        const comprehensiveBlock =
          originGeo.ofac_sanctions_tier === "COMPREHENSIVE" || destGeo.ofac_sanctions_tier === "COMPREHENSIVE";

        const riskScore = comprehensiveBlock
          ? 95
          : Math.min(90, 20 + Math.round(maxWarRiskBps * 0.55) + (originMin.export_restriction_tier === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE" ? 20 : 0));

        const verdict = riskScore >= 80 ? "PAUSE" : riskScore >= 60 ? "REQUIRE_APPROVAL" : riskScore >= 40 ? "REDUCE_LIMIT" : "CONTINUE";
        const multiplier = verdict === "PAUSE" ? 0.0 : verdict === "REQUIRE_APPROVAL" ? 0.5 : verdict === "REDUCE_LIMIT" ? 0.75 : 1.0;

        return buildSignedDecisionResponse(
          {
            product: "geomacro.bilateral-corridor-risk-gate.v1",
            corridor: `${origin}->${destination}`,
            hs_code: hsCode ?? null,
            verdict,
            risk_score: riskScore,
            recommended_exposure_multiplier: multiplier,
            max_war_risk_bps: maxWarRiskBps,
            live_portwatch_status: liveCp.live_feed_status,
            chokepoints_traversed: relevantChokepoints.map((c) => ({
              id: c.id,
              corridor: c.corridor,
              war_risk_insurance_bps: c.war_risk_insurance_bps,
              estimated_transit_delay_days: c.estimated_transit_delay_days,
              live_transit: c.live_transit,
            })),
            origin_matrix: originGeo,
            destination_matrix: destGeo,
            origin_minerals: originMin,
          },
          gate.billing_mode,
          PRICE_USDC,
        );
      },
    },
  },
});

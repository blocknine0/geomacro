import { createFileRoute } from "@tanstack/react-router";
import { authorizePaidGateRequest, buildSignedDecisionResponse, PAID_GATE_HEADERS } from "../lib/paid-gate-auth.server";
import { getLiveChokepoints } from "../lib/live-chokepoints.server";
import { listCriticalMineralProfiles } from "../lib/paid-risk-gate-minerals-matrix";
import { listForwardCatalysts } from "../lib/forward-catalysts";

const PRICE_USDC = "0.05";

export const Route = createFileRoute("/api/v1/watchlists/evaluate")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: PAID_GATE_HEADERS }),
      POST: async ({ request }) => {
        const gate = await authorizePaidGateRequest(request, PRICE_USDC);
        if (!gate.authorized) return gate.response;

        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const maxWarRiskBps = Number(body.max_war_risk_bps ?? 40);
        const horizonDays = Number(body.horizon_days ?? 14);
        const watchCountries = Array.isArray(body.countries)
          ? body.countries.map((c) => String(c).toUpperCase())
          : ["CHN", "IRN", "UKR", "SAU"];

        const [cpData, minerals, catalysts] = await Promise.all([
          getLiveChokepoints(),
          Promise.resolve(listCriticalMineralProfiles()),
          Promise.resolve(listForwardCatalysts({ days: horizonDays >= 60 ? 90 : horizonDays >= 30 ? 60 : 30 })),
        ]);

        const alerts: Array<{ type: string; severity: "HIGH" | "MEDIUM"; title: string; detail: string }> = [];

        for (const cp of cpData.chokepoints) {
          if (cp.war_risk_insurance_bps >= maxWarRiskBps) {
            alerts.push({
              type: "CHOKEPOINT_WAR_RISK",
              severity: cp.war_risk_insurance_bps >= 70 ? "HIGH" : "MEDIUM",
              title: `${cp.corridor} (+${cp.war_risk_insurance_bps} bps)`,
              detail: `Exceeds threshold ${maxWarRiskBps} bps; delay ${cp.estimated_transit_delay_days}d.`,
            });
          }
        }

        for (const m of minerals) {
          if (watchCountries.includes(m.country_iso3) && m.export_restriction_tier === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE") {
            alerts.push({
              type: "MINERAL_EXPORT_CONTROL",
              severity: "HIGH",
              title: `${m.country_iso3} Export Controls Active`,
              detail: `Minerals: ${m.key_minerals.slice(0, 3).join(", ")} (HS ${m.affected_hs_codes.join(", ")}).`,
            });
          }
        }

        for (const cat of catalysts.slice(0, 3)) {
          alerts.push({
            type: "UPCOMING_CATALYST",
            severity: cat.attention_index >= 70 ? "HIGH" : "MEDIUM",
            title: `${cat.start_date}: ${cat.title}`,
            detail: `Attention index ${cat.attention_index}/100 (${cat.source_name}).`,
          });
        }

        return buildSignedDecisionResponse(
          {
            product: "geomacro.watchlist-alert-eval.v1",
            alert_count: alerts.length,
            alerts,
          },
          gate.billing_mode,
          PRICE_USDC,
        );
      },
    },
  },
});

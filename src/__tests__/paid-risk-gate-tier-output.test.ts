import { describe, expect, it } from "vitest";
import { buildTieredRiskGateFields, type BuildTieredRiskGateInput } from "../lib/paid-risk-gate-tier-output";

function makeBaseInput(overrides: Partial<BuildTieredRiskGateInput> = {}): BuildTieredRiskGateInput {
  const now = Date.parse("2026-12-13T06:00:00.000Z");
  return {
    tier: "basic_focused",
    category: "geopolitics",
    countryIso3: "JPN",
    destinationIso3: null,
    value: { decision_signature_b64: "ed25519_sig_test_123" },
    rgObj: {
      decision: "REQUIRE_APPROVAL",
      severity: 62,
      confidence: "Medium",
      observation_count: 3,
      observed_at: "2026-12-13T05:13:00.000Z",
    },
    geoMatrix: {
      primary_chokepoint: "East China Sea & Strait of Malacca",
      ofac_sanctions_tier: "STANDARD_SCREENING",
      estimated_transit_delay_days: "1-3",
      recommended_exposure_multiplier: 0.7,
    },
    macroMatrix: {
      settlement_currency: "JPY",
      fx_repatriation_delay_days: "0-1",
      recommended_exposure_multiplier: 0.7,
    },
    mineralsMatrix: {
      key_minerals: ["Gallium", "Lithium"],
      affected_hs_codes: ["2825.90", "8112.92"],
      supply_lead_time_delay_days: "3-7",
      feoc_compliance_flag: "WATCH",
      recommended_exposure_multiplier: 0.7,
    },
    corridorMatrix: null,
    catalyst: {
      country_news_velocity_24h: 2,
      catalyst_keyword_hits: 1,
      news_risk_surcharge_bps: 45,
      baseline_cost_bps: 20,
      live_adjusted_cost_bps: 65,
    },
    liveMetricsSummary: ["OFAC Sanctions: STANDARD_SCREENING | Exposure Cap: 0.7x", "Chokepoint: East China Sea (1-3d delay)"],
    playbookAndEscalation: {
      executive_verdict_summary: "JPN [GEOPOLITICS]: REQUIRE_APPROVAL",
      executive_playbook: {
        treasury_settlement_action: "HEDGE_FX_AND_CAP_EXPOSURE",
        supply_chain_action: "ADD_BUFFER_STOCK_AND_DUAL_SOURCE",
        algo_and_polymarket_posture: "WIDEN_SPREAD_2X",
        recommended_buffer_days: 7,
        escalation_owner: "Head of Risk & Treasury",
      },
      escalation_thresholds: {
        pause_if: ["SEVERITY_GE_75"],
        reduce_limit_if: ["SEVERITY_GE_55"],
        current_news_surcharge_bps: 45,
        current_status: "ELEVATED_REDUCE_OR_APPROVAL",
      },
    },
    matchedSignalInsights: [{ business_channel: "Maritime & export-control security posture" }],
    recentDerivedEvents: [{ observed_at: "2026-12-13T05:13:00.000Z", headline: "Regional maritime security advisory updated" }],
    corroboratingSourcesCount: 3,
    advisoryLevel: 2,
    liveRegCount: 1,
    nowMs: now,
    ...overrides,
  };
}

describe("Paid Risk Gate 3-tier output structure", () => {
  it("builds lean FOCUSED ($0.05) output without STANDARD/COMPLEX fields", () => {
    const res = buildTieredRiskGateFields(makeBaseInput({ tier: "basic_focused" }));
    expect(res.tier).toBe("FOCUSED");
    expect(res.country_iso3).toBe("JPN");
    expect(res.action_posture).toBe("REQUIRE_APPROVAL");
    expect(res.risk_score_0_100).toBe(62);
    expect(res.confidence).toBe("Medium");
    expect(res.freshness_minutes).toBe(47);
    expect(res.ed25519_signature).toBe("ed25519_sig_test_123");
    expect(res.execution_authorized).toBe(false);
    expect(typeof res.why).toBe("string");
    expect(typeof res.upgrade_hint).toBe("string");
    expect(res.risk_score_breakdown).toBeUndefined();
    expect(res.corridor_matrix).toBeUndefined();
    expect(res.counterfactual).toBeUndefined();
  });

  it("builds STANDARD ($0.15) output with workable context and no COMPLEX-only fields", () => {
    const res = buildTieredRiskGateFields(makeBaseInput({ tier: "standard", category: "macro_fx" }));
    expect(res.tier).toBe("STANDARD");
    expect(res.execution_authorized).toBe(false);
    expect(res.risk_score_breakdown).toBeDefined();
    expect(Array.isArray(res.key_drivers)).toBe(true);
    expect((res.key_drivers as string[]).length).toBeGreaterThanOrEqual(2);
    expect(res.affected_fx_or_corridor).toContain("JPY/USD");
    expect(res.recommended_exposure_multiplier).toBe(0.7);
    expect(res.news_risk_surcharge_bps).toBe(45);
    expect(typeof res.change_since_last).toBe("string");
    expect(Array.isArray(res.playbook)).toBe(true);
    expect(res.corridor_matrix).toBeUndefined();
    expect(res.counterfactual).toBeUndefined();
  });

  it("builds COMPLEX ($0.25) full decision package across all 3 categories", () => {
    for (const category of ["geopolitics", "macro_fx", "critical_minerals"] as const) {
      const res = buildTieredRiskGateFields(makeBaseInput({ tier: "complex_full", category }));
      expect(res.tier).toBe("COMPLEX");
      expect(res.execution_authorized).toBe(false);
      expect(res.upgrade_hint).toBeUndefined();
      expect(res.corridor_matrix).toBeDefined();
      expect(res.evidence_summary).toBeDefined();
      expect(res.escalation_thresholds).toBeDefined();
      expect(res.executive_playbook).toBeDefined();
      expect(res.counterfactual).toBeDefined();
      expect(res.domain_compliance).toBeDefined();
      expect(res.change_attribution).toBeDefined();
    }
  });
});

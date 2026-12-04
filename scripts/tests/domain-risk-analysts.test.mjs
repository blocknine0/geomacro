import test from "node:test";
import assert from "node:assert/strict";
import { PHASE2H_COUNTRIES_195 } from "../lib/phase2h-country-originals-195.mjs";
import { getCountryAnalystProfile } from "../../workers/control-plane/src/country-analyst-profiles.mjs";
import { buildDomainAnalystOutput } from "../../workers/control-plane/src/domain-risk-analysts.mjs";

test("every single one of 195 countries has non-empty structural profiles", () => {
  for (const c of PHASE2H_COUNTRIES_195) {
    const p = getCountryAnalystProfile(c.iso3);
    assert.equal(p.iso3, c.iso3);
    assert.ok(p.gp.length > 10);
    assert.ok(p.fx.length > 10);
    assert.ok(p.cm.length > 10);
  }
});

test("3 separate analysts classify distinct market-impact sub-gates from live signals", () => {
  const baseDecision = {
    result: {
      severity_score: 64,
      observation_count: 6,
      corroboration_sources_count: 3,
      recommended_action: "REDUCE_EXPOSURE",
      suggested_mitigation: { exposure_cap_ratio: 0.5, settlement_delay_hours: 24 }
    }
  };
  const geo = buildDomainAnalystOutput({
    subject: { id: "IRN" },
    domainKey: "geopolitics",
    decision: baseDecision,
    tierDeliverables: { tier: "complex_full" }, signalOnlyTelemetry: { official_signals: 1, osint_signals: 2, media_signals: 3 },
    recentDerivedEvents: [{ driver: "strait of hormuz shipping blockade risk" }]
  });
  const fx = buildDomainAnalystOutput({
    subject: { id: "JPN" },
    domainKey: "macro_fx",
    decision: baseDecision,
    signalOnlyTelemetry: { official_signals: 2, osint_signals: 1, media_signals: 3 },
    recentDerivedEvents: [{ driver: "boj fx intervention yen reserves" }]
  });
  const cm = buildDomainAnalystOutput({
    subject: { id: "COD" },
    domainKey: "critical_minerals",
    decision: baseDecision,
    tierDeliverables: { tier: "complex_full" }, signalOnlyTelemetry: { official_signals: 1, osint_signals: 2, media_signals: 3 },
    recentDerivedEvents: [{ driver: "cobalt export quota customs restriction" }]
  });

  assert.equal(geo.analyst_persona, "GEOMACRO_GEOPOLITICS_ANALYST_V1");
  assert.equal(geo.primary_market_impact_gate, "MARITIME_CHOKEPOINT_AND_FREIGHT");
  assert.equal(fx.analyst_persona, "GEOMACRO_MACRO_FX_ANALYST_V1");
  assert.equal(fx.primary_market_impact_gate, "FX_INTERVENTION_AND_RESERVE_STRESS");
  assert.equal(cm.analyst_persona, "GEOMACRO_CRITICAL_MINERALS_ANALYST_V1");
  assert.equal(cm.primary_market_impact_gate, "EXPORT_QUOTA_BAN_AND_LICENSING");
  assert.equal(cm.sub_gate_from_live_signals, true);
  assert.equal(cm.signal_velocity.regime, "ACCELERATING");
  assert.ok(cm.affected_assets_and_corridors.length > 5);
  assert.match(cm.confidence_rationale, /HIGH confidence/);
  assert.equal(cm.copyright_owner, "Geomacro");
});

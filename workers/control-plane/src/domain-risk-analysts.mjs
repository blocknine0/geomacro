/**
 * 3 Separate Category Analysts (Geopolitics, Macro/FX, Critical Minerals)
 * with news-driven Market-Impact Sub-Gate classification per country.
 * Zero copyrighted text; 100% Geomacro-owned analytical IP.
 */
import { getCountryAnalystProfile } from "./country-analyst-profiles.mjs";

const PERSONA = {
  geopolitics: "GEOMACRO_GEOPOLITICS_ANALYST_V1",
  macro_fx: "GEOMACRO_MACRO_FX_ANALYST_V1",
  critical_minerals: "GEOMACRO_CRITICAL_MINERALS_ANALYST_V1"
};

const SUB_GATE_RULES = {
  geopolitics: [
    {
      id: "SANCTIONS_AND_EXPORT_CONTROLS",
      re: /\b(?:sanction|embargo|tariff|export[- ]control|entity[- ]list|blacklist|asset[- ]freeze|customs)\b/i,
      impact: "Counterparty compliance, payment-rail blocking, and tariff-margin shock",
      playbook: "Run sanctions/entity screening before settlement and cap single-corridor exposure"
    },
    {
      id: "MARITIME_CHOKEPOINT_AND_FREIGHT",
      re: /\b(?:strait|hormuz|red[- ]sea|suez|malacca|taiwan[- ]strait|black[- ]sea|shipping|port|vessel|blockade|maritime|naval)\b/i,
      impact: "Container/tanker rerouting, war-risk insurance surcharge, and delivery-ETA slippage",
      playbook: "Add maritime transit buffer days and verify alternate-port routing before dispatch"
    },
    {
      id: "KINETIC_CONFLICT_AND_INFRASTRUCTURE",
      re: /\b(?:conflict|strike|missile|drone|war|military|border|ceasefire|pipeline|grid|attack|troops)\b/i,
      impact: "Physical asset disruption, force-majeure invocation, and acute risk-off repricing",
      playbook: "Enforce settlement hold/escrow and shift to non-affected regional counterparties"
    },
    {
      id: "REGIME_ELECTION_AND_CIVIL_UNREST",
      re: /\b(?:election|coup|protest|unrest|parliament|coalition|martial|government|minister|political)\b/i,
      impact: "Sovereign policy discontinuity, tax/licensing reversal, and domestic operational halt",
      playbook: "Shorten contract duration and require human approval above exposure threshold"
    }
  ],
  macro_fx: [
    {
      id: "FX_INTERVENTION_AND_RESERVE_STRESS",
      re: /\b(?:intervention|reserve|devaluat|peg|dollar|fx|exchange[- ]rate|currency|yen|yuan|rupee|lira|naira|peso|swap)\b/i,
      impact: "Spot FX gap risk, widening bid-ask liquidity spread, and FX hedge-cost spike",
      playbook: "Tighten FX variance tolerance, shorten settlement windows, and hedge open local-FX legs"
    },
    {
      id: "CENTRAL_BANK_RATE_AND_LIQUIDITY",
      re: /\b(?:rate|hike|cut|central[- ]bank|monetary|policy|yield|boj|fed|ecb|rbi|pboc|repo|liquidity)\b/i,
      impact: "Sovereign curve repricing, carry-trade unwind, and cross-currency funding squeeze",
      playbook: "Re-price carry/leverage caps and stage treasury execution around policy windows"
    },
    {
      id: "CAPITAL_CONTROLS_AND_REPATRIATION",
      re: /\b(?:capital[- ]control|repatriat|convertib|surrender|remittance|bank[- ]freeze|transfer[- ]limit)\b/i,
      impact: "Cross-border repatriation freeze and trapped local-currency treasury balances",
      playbook: "Restrict new local-FX funding and route settlement via approved hard-currency rails"
    },
    {
      id: "INFLATION_FISCAL_AND_SOVEREIGN_DEBT",
      re: /\b(?:inflation|cpi|fiscal|deficit|imf|debt|bond|downgrade|default|treasury|gdp)\b/i,
      impact: "Sovereign credit-spread widening, IMF conditionality risk, and domestic demand contraction",
      playbook: "Cap unsecured sovereign/SOE credit limits and track IMF/auction calendars"
    }
  ],
  critical_minerals: [
    {
      id: "EXPORT_QUOTA_BAN_AND_LICENSING",
      re: /\b(?:quota|export[- ]ban|licensing|tariff|customs|restriction|stockpile|export[- ]control)\b/i,
      impact: "Immediate physical spot premium spike, customs halt, and contract force majeure",
      playbook: "Lock alternate-origin offtake immediately and pre-clear customs tariff codes"
    },
    {
      id: "REFINING_AND_PROCESSING_BOTTLENECK",
      re: /\b(?:refin|smelt|separat|process|cathode|precursor|magnet|battery|gallium|germanium|rare[- ]earth)\b/i,
      impact: "Midstream conversion squeeze and acute OEM/defense component lead-time extension",
      playbook: "Increase safety-stock buffer and qualify non-concentrated midstream tollers"
    },
    {
      id: "MINE_DISRUPTION_AND_PERMITTING",
      re: /\b(?:mine|mining|strike|protest|royalty|nationaliz|permit|tailings|cobalt|lithium|nickel|copper|uranium|pgm)\b/i,
      impact: "Upstream concentrate shortfall and multi-quarter supply-schedule slippage",
      playbook: "Diversify mine-origin allocations and trigger secondary/recycled feedstock clauses"
    },
    {
      id: "MINERAL_FREIGHT_AND_PORT_CHOKEPOINT",
      re: /\b(?:port|rail|corridor|shipping|vessel|freight|lobito|durban|richards|transshipment|logistics)\b/i,
      impact: "FOB-to-CIF transit delay, port demurrage, and working-capital lockup",
      playbook: "Buffer delivery lead times and shift cargoes to backup rail/port corridors"
    }
  ]
};

function normalizeDomain(domainKey) {
  const k = String(domainKey ?? "").toLowerCase();
  if (k.includes("macro")) return "macro_fx";
  if (k.includes("mineral") || k.includes("earth")) return "critical_minerals";
  return "geopolitics";
}

function classifyNewsSubGates(domain, recentDerivedEvents, topDrivers) {
  const corpus = [
    ...(Array.isArray(recentDerivedEvents) ? recentDerivedEvents.map(e => JSON.stringify(e)) : []),
    ...(Array.isArray(topDrivers) ? topDrivers.map(d => String(d?.driver ?? "")) : [])
  ].join(" ");
  const rules = SUB_GATE_RULES[domain] ?? SUB_GATE_RULES.geopolitics;
  const matched = rules.filter(r => r.re.test(corpus));
  const active = matched.length ? matched : [rules[0]];
  return {
    primary: active[0],
    activeIds: active.map(r => r.id),
    matchedFromLiveNews: matched.length > 0
  };
}

function buildProximity(score) {
  const s = Number(score ?? 0);
  return {
    current_score: s,
    reduce_limit_threshold: 55,
    pause_threshold: 75,
    points_to_reduce_limit: s < 55 ? 55 - s : 0,
    points_to_pause: s < 75 ? 75 - s : 0,
    current_band: s >= 75 ? "CRITICAL_PAUSE" : s >= 55 ? "ELEVATED_REDUCE" : s > 25 ? "WATCH" : "LOW_CONTINUE"
  };
}

export function buildDomainAnalystOutput({
  subject,
  domainKey,
  decision,
  signalOnlyTelemetry,
  tierScope,
  tierDeliverables,
  recentDerivedEvents
}) {
  const domain = normalizeDomain(domainKey);
  const profile = getCountryAnalystProfile(subject?.id);
  const res = decision?.result ?? {};
  const score = Number(res.severity_score ?? 0);
  const obsCount = Number(res.observation_count ?? 0);
  const hostCount = Number(res.corroboration_sources_count ?? 0);
  const action = res.recommended_action ?? res.decision ?? "CONTINUE";
  const mit = res.suggested_mitigation ?? { exposure_cap_ratio: 1, settlement_delay_hours: 0 };
  const t = signalOnlyTelemetry ?? {};
  const proximity = buildProximity(score);
  const subGates = classifyNewsSubGates(domain, recentDerivedEvents, res.top_drivers);

  const structuralExposure =
    domain === "macro_fx" ? profile.fx :
    domain === "critical_minerals" ? profile.cm :
    profile.gp;

  const analyticalSummary =
    `${profile.name} (${profile.iso3}) ${domain} gate is ${action} at ${score}/100 (${proximity.current_band}) ` +
    `under sub-gate ${subGates.primary.id}, driven by ${obsCount} 72h signals across ${hostCount} independent hosts. ` +
    `Market impact: ${subGates.primary.impact}. Country exposure: ${structuralExposure}.`;

  return {
    analyst_persona: PERSONA[domain],
    country: { iso3: profile.iso3, name: profile.name, profile_precision: profile.profile_precision },
    primary_market_impact_gate: subGates.primary.id,
    active_sub_gates: subGates.activeIds,
    sub_gate_from_live_signals: subGates.matchedFromLiveNews,
    tier_scope: tierScope,
    analytical_summary: analyticalSummary,
    country_structural_exposure: structuralExposure,
    risk_mechanism: analyticalSummary,
    transmission_channels: [
      `Primary Market-Impact Gate (${subGates.primary.id}): ${subGates.primary.impact}`,
      `Country Structural Exposure: ${structuralExposure}`,
      `Cross-Source Consensus: ${hostCount} independent hosts (${t.official_signals ?? 0} official, ${t.osint_signals ?? 0} OSINT, ${t.media_signals ?? 0} media signals)`
    ],
    hedge_and_execution_playbook: subGates.primary.playbook,
    source_consensus_breakdown: {
      official_signals: Number(t.official_signals ?? 0),
      osint_signals: Number(t.osint_signals ?? 0),
      media_signals: Number(t.media_signals ?? 0),
      total_72h_signals: obsCount,
      independent_hosts: hostCount
    },
    threshold_proximity: proximity,
    execution_policy_rationale:
      `Action ${action} sets exposure_cap_ratio=${mit.exposure_cap_ratio ?? 1} and settlement_delay_hours=${mit.settlement_delay_hours ?? 0} for ${subGates.primary.id}.`,
    tier_deliverables: tierDeliverables,
    recent_derived_events: Array.isArray(recentDerivedEvents) ? recentDerivedEvents : [],
    watch_triggers: [
      `${subGates.primary.playbook} (${profile.iso3})`,
      "Auto-escalate if 72h score crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)"
    ],
    raw_source_redacted: true,
    licensed_source_text_included: false,
    copyright_owner: "Geomacro"
  };
}

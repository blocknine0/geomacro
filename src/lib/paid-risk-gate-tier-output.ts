export type PaidRiskGateTierKey = "basic_focused" | "standard" | "complex_full";
export type PaidRiskGateTierName = "FOCUSED" | "STANDARD" | "COMPLEX";
export type PaidRiskGateCategoryKey = "geopolitics" | "macro_fx" | "critical_minerals";

export interface BuildTieredRiskGateInput {
  tier: PaidRiskGateTierKey;
  category: PaidRiskGateCategoryKey;
  countryIso3: string;
  destinationIso3?: string | null;
  value: Record<string, unknown>;
  rgObj: Record<string, unknown>;
  geoMatrix: Record<string, unknown> | null;
  macroMatrix: Record<string, unknown> | null;
  mineralsMatrix: Record<string, unknown> | null;
  corridorMatrix: Record<string, unknown> | null;
  catalyst: {
    country_news_velocity_24h: number;
    catalyst_keyword_hits: number;
    news_risk_surcharge_bps: number;
    baseline_cost_bps: number;
    live_adjusted_cost_bps: number;
  };
  liveMetricsSummary: string[];
  playbookAndEscalation: {
    executive_verdict_summary: string;
    executive_playbook?: Record<string, unknown>;
    escalation_thresholds?: Record<string, unknown>;
  };
  matchedSignalInsights: Array<Record<string, unknown>>;
  recentDerivedEvents: Array<Record<string, unknown>>;
  corroboratingSourcesCount: number;
  advisoryLevel?: number | null;
  liveRegCount?: number;
  nowMs?: number;
}

const POSTURE_SET = new Set(["CONTINUE", "REDUCE_LIMIT", "REQUIRE_APPROVAL", "PAUSE"]);

function normalizeTierName(tier: PaidRiskGateTierKey): PaidRiskGateTierName {
  if (tier === "complex_full") return "COMPLEX";
  if (tier === "standard") return "STANDARD";
  return "FOCUSED";
}

function normalizePosture(raw: unknown): "CONTINUE" | "REDUCE_LIMIT" | "REQUIRE_APPROVAL" | "PAUSE" {
  const s = String(raw ?? "CONTINUE").trim().toUpperCase();
  return POSTURE_SET.has(s) ? (s as "CONTINUE" | "REDUCE_LIMIT" | "REQUIRE_APPROVAL" | "PAUSE") : "CONTINUE";
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function computeRiskScore(input: BuildTieredRiskGateInput, posture: string): number {
  const raw =
    input.rgObj.severity_score ??
    input.rgObj.risk_score_0_100 ??
    input.rgObj.severity ??
    input.rgObj.risk_score ??
    input.rgObj.score;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clampScore(raw);
  }
  const base =
    posture === "PAUSE" ? 82
    : posture === "REDUCE_LIMIT" ? 64
    : posture === "REQUIRE_APPROVAL" ? 52
    : 24;
  return clampScore(base + Math.min(18, Math.round(input.catalyst.news_risk_surcharge_bps / 8)));
}

function normalizeConfidence(rgObj: Record<string, unknown>, corroboratingSourcesCount: number): "High" | "Medium" | "Low" {
  const raw = rgObj.confidence;
  if (typeof raw === "string") {
    const u = raw.trim().toUpperCase();
    if (u.includes("HIGH")) return "High";
    if (u.includes("LOW")) return "Low";
    if (u.includes("MED")) return "Medium";
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw >= 0.75) return "High";
    if (raw >= 0.45) return "Medium";
    return "Low";
  }
  if (corroboratingSourcesCount >= 4) return "High";
  if (corroboratingSourcesCount >= 2) return "Medium";
  return "Low";
}

function computeFreshness(
  events: Array<Record<string, unknown>>,
  rgObj: Record<string, unknown>,
  nowMs: number,
): { freshest_observed_at: string | null; freshness_minutes: number | null } {
  const candidates: string[] = [];
  for (const ev of events) {
    if (typeof ev.observed_at === "string" && ev.observed_at.trim()) {
      candidates.push(ev.observed_at.trim());
    }
  }
  if (typeof rgObj.observed_at === "string" && rgObj.observed_at.trim()) {
    candidates.push(rgObj.observed_at.trim());
  }
  let bestMs = -Infinity;
  let bestIso: string | null = null;
  for (const ts of candidates) {
    const parsed = Date.parse(ts);
    if (Number.isFinite(parsed) && parsed > bestMs) {
      bestMs = parsed;
      bestIso = ts;
    }
  }
  if (!bestIso || !Number.isFinite(bestMs)) {
    return { freshest_observed_at: null, freshness_minutes: null };
  }
  const diffMin = Math.max(0, Math.round((nowMs - bestMs) / 60_000));
  return { freshest_observed_at: bestIso, freshness_minutes: diffMin };
}

function buildPrimaryDriver(input: BuildTieredRiskGateInput, posture: string): string {
  if (typeof input.rgObj.primary_driver === "string" && input.rgObj.primary_driver.trim()) {
    return input.rgObj.primary_driver.trim();
  }
  const firstEvent = input.recentDerivedEvents[0];
  if (firstEvent && typeof firstEvent.headline === "string" && firstEvent.headline.trim()) {
    return firstEvent.headline.trim().slice(0, 140);
  }
  const firstInsight = input.matchedSignalInsights[0];
  if (firstInsight && typeof firstInsight.business_channel === "string" && firstInsight.business_channel.trim()) {
    return `${input.countryIso3}: ${firstInsight.business_channel.trim()}`;
  }
  if (input.category === "macro_fx") {
    return `${input.countryIso3} FX, rate and sovereign liquidity posture (${posture})`;
  }
  if (input.category === "critical_minerals") {
    return `${input.countryIso3} critical-mineral export and refining supply posture (${posture})`;
  }
  return `${input.countryIso3} geopolitical, sanctions and corridor posture (${posture})`;
}

function buildShortWhy(input: BuildTieredRiskGateInput, posture: string, primaryDriver: string, score: number): string {
  const scope = input.destinationIso3 ? `${input.countryIso3}->${input.destinationIso3}` : input.countryIso3;
  return `${scope} ${input.category.toUpperCase()} gate is ${posture} (score ${score}/100) driven by: ${primaryDriver}. Decision support only; verify exposure limits before execution.`;
}

function resolveMultiplier(input: BuildTieredRiskGateInput): number {
  if (input.corridorMatrix && typeof input.corridorMatrix.combined_exposure_multiplier === "number") {
    return input.corridorMatrix.combined_exposure_multiplier;
  }
  if (input.category === "geopolitics" && typeof input.geoMatrix?.recommended_exposure_multiplier === "number") {
    return input.geoMatrix.recommended_exposure_multiplier;
  }
  if (input.category === "macro_fx" && typeof input.macroMatrix?.recommended_exposure_multiplier === "number") {
    return input.macroMatrix.recommended_exposure_multiplier;
  }
  if (input.category === "critical_minerals" && typeof input.mineralsMatrix?.recommended_exposure_multiplier === "number") {
    return input.mineralsMatrix.recommended_exposure_multiplier;
  }
  return 1;
}

function resolveAffectedFxOrCorridor(input: BuildTieredRiskGateInput): string {
  if (input.corridorMatrix) {
    if (typeof input.corridorMatrix.settlement_pair === "string") {
      return `${String(input.corridorMatrix.corridor)} (${input.corridorMatrix.settlement_pair})`;
    }
    if (typeof input.corridorMatrix.supply_chain_handoff === "string") {
      return `${String(input.corridorMatrix.corridor)} (${input.corridorMatrix.supply_chain_handoff})`;
    }
    if (Array.isArray(input.corridorMatrix.bilateral_chokepoints)) {
      return `${String(input.corridorMatrix.corridor)}: ${input.corridorMatrix.bilateral_chokepoints.join(", ")}`;
    }
  }
  if (input.category === "macro_fx" && input.macroMatrix) {
    const ccy = String(input.macroMatrix.settlement_currency ?? "USD");
    return `${ccy}/USD and ${input.countryIso3} sovereign yields`;
  }
  if (input.category === "critical_minerals" && input.mineralsMatrix) {
    const mins = Array.isArray(input.mineralsMatrix.key_minerals)
      ? input.mineralsMatrix.key_minerals.slice(0, 3).join(", ")
      : "Critical minerals";
    return `${mins} (${input.countryIso3} export & refining corridor)`;
  }
  const chokepoint = typeof input.geoMatrix?.primary_chokepoint === "string"
    ? input.geoMatrix.primary_chokepoint
    : `${input.countryIso3} trade corridor`;
  return `${input.countryIso3} FX spreads & ${chokepoint}`;
}

function buildKeyDrivers(input: BuildTieredRiskGateInput, primaryDriver: string): string[] {
  const drivers: string[] = [primaryDriver];
  for (const item of input.liveMetricsSummary) {
    if (typeof item === "string" && item.trim() && !drivers.includes(item.trim())) {
      drivers.push(item.trim());
    }
    if (drivers.length >= 4) break;
  }
  if (drivers.length < 2) {
    for (const ev of input.recentDerivedEvents) {
      const h = typeof ev.headline === "string" ? ev.headline.trim() : "";
      if (h && !drivers.includes(h)) drivers.push(h);
      if (drivers.length >= 3) break;
    }
  }
  if (drivers.length < 2) {
    drivers.push(`24h catalyst velocity: ${input.catalyst.country_news_velocity_24h} matched wires, ${input.catalyst.news_risk_surcharge_bps} bps surcharge`);
  }
  return drivers.slice(0, 4);
}

function buildStandardPlaybook(
  input: BuildTieredRiskGateInput,
  posture: string,
  multiplier: number,
  affected: string,
): string[] {
  const scope = input.destinationIso3 ? `${input.countryIso3}->${input.destinationIso3}` : input.countryIso3;
  if (posture === "PAUSE" || multiplier === 0) {
    return [
      `Hold automated ${scope} settlement and route through manual risk sign-off.`,
      `Freeze new exposure on ${affected} until catalyst surcharge drops below escalation threshold.`,
      "Switch supply or settlement routing to pre-approved fallback corridors.",
    ];
  }
  if (posture === "REDUCE_LIMIT" || multiplier <= 0.5) {
    return [
      `Cap ${scope} notional exposure at ${multiplier}x baseline policy limit.`,
      `Price ${input.catalyst.live_adjusted_cost_bps} bps risk-adjusted spread into ${affected}.`,
      "Require dual-source corroboration before increasing position or inventory.",
    ];
  }
  if (posture === "REQUIRE_APPROVAL") {
    return [
      `Route ${scope} orders through secondary approval with ${multiplier}x exposure cap.`,
      `Monitor ${affected} for news surcharge >= 60 bps or official regulatory notices.`,
      "Keep contingency inventory or FX hedge buffers active across the 72h window.",
    ];
  }
  return [
    `Proceed within normal ${multiplier}x policy limits for ${scope}.`,
    `Track ${affected} for any catalyst spike above ${input.catalyst.news_risk_surcharge_bps + 25} bps.`,
    "Re-check Risk Gate before scaling order notional or extending settlement tenor.",
  ];
}

function computeRiskBand(score: number): "LOW" | "ELEVATED" | "HIGH" | "CRITICAL" {
  if (score >= 75) return "CRITICAL";
  if (score >= 55) return "HIGH";
  if (score >= 30) return "ELEVATED";
  return "LOW";
}

function computeEvidenceGrade(corroboratingSourcesCount: number, freshnessMinutes: number | null): "A" | "B" | "C" {
  const isFresh = freshnessMinutes !== null && freshnessMinutes <= 120;
  const isRecent = freshnessMinutes !== null && freshnessMinutes <= 360;
  if (corroboratingSourcesCount >= 4 && isFresh) return "A";
  if (corroboratingSourcesCount >= 2 && (isRecent || freshnessMinutes === null)) return "B";
  return "C";
}

function computeRecheckMinutes(posture: string): number {
  if (posture === "PAUSE") return 15;
  if (posture === "REDUCE_LIMIT") return 30;
  if (posture === "REQUIRE_APPROVAL") return 60;
  return 180;
}

export function buildTieredRiskGateFields(input: BuildTieredRiskGateInput): Record<string, unknown> {
  const tierName = normalizeTierName(input.tier);
  const posture = normalizePosture(input.rgObj.decision);
  const riskScore = computeRiskScore(input, posture);
  const confidence = normalizeConfidence(input.rgObj, input.corroboratingSourcesCount);
  const primaryDriver = buildPrimaryDriver(input, posture);
  const tierDeliverablesObj = (input.value.tier_deliverables && typeof input.value.tier_deliverables === "object")
    ? (input.value.tier_deliverables as Record<string, unknown>)
    : null;
  const extraFreshEvent = typeof tierDeliverablesObj?.latest_evidence_at === "string"
    ? [{ observed_at: tierDeliverablesObj.latest_evidence_at }]
    : [];
  const { freshest_observed_at, freshness_minutes } = computeFreshness(
    [...input.recentDerivedEvents, ...extraFreshEvent],
    input.rgObj,
    input.nowMs ?? Date.now(),
  );
  const why = buildShortWhy(input, posture, primaryDriver, riskScore);
  const ed25519Signature = String(input.value.decision_signature_b64 ?? "");

  const upgradeHint =
    tierName === "FOCUSED"
      ? "Upgrade to STANDARD ($0.15) for score breakdown, key drivers, affected FX/corridor, exposure multiplier, news risk surcharge bps & playbook; or COMPLEX ($0.25) for full corridor matrix, counterfactuals & executive playbook."
      : tierName === "STANDARD"
        ? "Upgrade to COMPLEX ($0.25) for full corridor_matrix, evidence_summary, escalation_thresholds, executive_playbook, counterfactuals & HS/FEOC/sanctions compliance."
        : null;

  const nowMs = input.nowMs ?? Date.now();
  const riskBand = computeRiskBand(riskScore);
  const evidenceGrade = computeEvidenceGrade(input.corroboratingSourcesCount, freshness_minutes);
  const recheckMinutes = computeRecheckMinutes(posture);
  const validUntilIso = new Date(nowMs + recheckMinutes * 60_000).toISOString();

  const focusedFields: Record<string, unknown> = {
    schema_version: "geomacro.paid-risk-gate.v2",
    tier: tierName,
    country_iso3: input.countryIso3,
    category: input.category.toUpperCase(),
    action_posture: posture,
    risk_score_0_100: riskScore,
    risk_score: riskScore,
    confidence,
    primary_driver: primaryDriver,
    freshness_minutes,
    why,
    risk_band: riskBand,
    evidence_grade: evidenceGrade,
    decision_ttl: {
      recheck_after_minutes: recheckMinutes,
      valid_until_iso: validUntilIso,
    },
    verification: {
      algorithm: "Ed25519",
      keys_url: "https://geomacro.live/.well-known/geomacro-risk-keys.json",
    },
    ed25519_signature: ed25519Signature,
    ...(typeof input.value.decision_signature_key_id === "string" ? { ed25519_key_id: input.value.decision_signature_key_id } : {}),
    ...(typeof input.value.decision_payload_sha256 === "string" ? { decision_payload_sha256: input.value.decision_payload_sha256 } : {}),
    execution_authorized: false,
    ...(upgradeHint ? { upgrade_hint: upgradeHint } : {}),
  };

  if (tierName === "FOCUSED") {
    return focusedFields;
  }

  const multiplier = resolveMultiplier(input);
  const affectedFxOrCorridor = resolveAffectedFxOrCorridor(input);
  const obsCount = Number(input.rgObj.observation_count ?? input.recentDerivedEvents.length);
  const changeSinceLast =
    obsCount > 1
      ? `${obsCount} observation${obsCount === 1 ? "" : "s"} in 72h window; 24h velocity ${input.catalyst.country_news_velocity_24h} matched wires (${input.catalyst.catalyst_keyword_hits} catalyst hits, +${input.catalyst.news_risk_surcharge_bps} bps surcharge).`
      : `Baseline observation active; 24h velocity ${input.catalyst.country_news_velocity_24h} matched wires (+${input.catalyst.news_risk_surcharge_bps} bps surcharge).`;

  const standardFields: Record<string, unknown> = {
    ...focusedFields,
    risk_score_breakdown: {
      geopolitics: input.category === "geopolitics" ? riskScore : null,
      macro_fx: input.category === "macro_fx" ? riskScore : null,
      critical_minerals: input.category === "critical_minerals" ? riskScore : null,
      active_category: input.category.toUpperCase(),
      baseline_cost_bps: input.catalyst.baseline_cost_bps,
      news_risk_surcharge_bps: input.catalyst.news_risk_surcharge_bps,
    },
    key_drivers: buildKeyDrivers(input, primaryDriver),
    affected_fx_or_corridor: affectedFxOrCorridor,
    recommended_exposure_multiplier: multiplier,
    news_risk_surcharge_bps: input.catalyst.news_risk_surcharge_bps,
    change_since_last: changeSinceLast,
    playbook: buildStandardPlaybook(input, posture, multiplier, affectedFxOrCorridor),
  };

  if (tierName === "STANDARD") {
    return standardFields;
  }

  const activeMatrix =
    input.category === "geopolitics"
      ? input.geoMatrix
      : input.category === "macro_fx"
        ? input.macroMatrix
        : input.mineralsMatrix;

  const complexCorridorMatrix = input.corridorMatrix ?? {
    corridor: `${input.countryIso3}->GLOBAL`,
    combined_exposure_multiplier: multiplier,
    corridor_verdict: posture,
    origin: activeMatrix,
  };

  const domainCompliance =
    input.category === "geopolitics"
      ? {
          ofac_sanctions_tier: input.geoMatrix?.ofac_sanctions_tier ?? "STANDARD_SCREENING",
          advisory_level: input.advisoryLevel ?? null,
          live_regulatory_notices_count: input.liveRegCount ?? 0,
        }
      : input.category === "critical_minerals"
        ? {
            key_minerals: input.mineralsMatrix?.key_minerals ?? [],
            affected_hs_codes: input.mineralsMatrix?.affected_hs_codes ?? [],
            feoc_compliance_flag: input.mineralsMatrix?.feoc_compliance_flag ?? "STANDARD_REVIEW",
          }
        : {
            settlement_currency: input.macroMatrix?.settlement_currency ?? "USD",
            import_cover_alert_tier: input.macroMatrix?.import_cover_alert_tier ?? "ADEQUATE",
            usdc_peg_deviation_bps:
              (input.macroMatrix?.live_macro_snapshot as { crypto_macro_liquidity?: { usdc_peg_deviation_bps?: number } } | undefined)
                ?.crypto_macro_liquidity?.usdc_peg_deviation_bps ?? null,
          };

  const domainDelayField =
    input.category === "critical_minerals"
      ? { supply_lead_time_delay_days: input.mineralsMatrix?.supply_lead_time_delay_days ?? "0-3" }
      : input.category === "macro_fx"
        ? { fx_repatriation_delay_days: input.macroMatrix?.fx_repatriation_delay_days ?? "0-1" }
        : { estimated_transit_delay_days: input.geoMatrix?.estimated_transit_delay_days ?? "0-2" };

  const execPlaybookObj = input.playbookAndEscalation.executive_playbook ?? {};
  const steps = buildStandardPlaybook(input, posture, multiplier, affectedFxOrCorridor);

  return {
    ...standardFields,
    corridor_matrix: complexCorridorMatrix,
    evidence_summary: {
      count: input.recentDerivedEvents.length,
      corroborating_sources_count: input.corroboratingSourcesCount,
      independence:
        input.corroboratingSourcesCount >= 3
          ? "MULTI_SOURCE_CORROBORATED"
          : input.corroboratingSourcesCount === 2
            ? "DUAL_SOURCE_VERIFIED"
            : "SINGLE_SOURCE_OBSERVED",
      freshest_observed_at,
      freshness_minutes,
    },
    escalation_thresholds: input.playbookAndEscalation.escalation_thresholds ?? null,
    executive_playbook: {
      ...execPlaybookObj,
      steps,
    },
    counterfactual: {
      if_escalates: `If severity crosses 75 or news_risk_surcharge_bps exceeds 60 bps, posture shifts to PAUSE (0x cap) and settlement holds for ${String(execPlaybookObj.escalation_owner ?? "Head of Risk & Treasury")}.`,
      if_deescalates: `If 24h catalyst hits drop to 0 and regulatory notices clear across two cycles, posture normalizes toward CONTINUE (1.0x cap) on ${affectedFxOrCorridor}.`,
    },
    domain_compliance: domainCompliance,
    ...domainDelayField,
    change_attribution: {
      observation_count_72h: obsCount,
      corroborating_sources_count: input.corroboratingSourcesCount,
      news_velocity_24h: input.catalyst.country_news_velocity_24h,
      catalyst_keyword_hits: input.catalyst.catalyst_keyword_hits,
      live_adjusted_cost_bps: input.catalyst.live_adjusted_cost_bps,
      summary: `${input.countryIso3} ${input.category.toUpperCase()} score ${riskScore}/100 attributed to ${obsCount} 72h observation${obsCount === 1 ? "" : "s"}, ${input.corroboratingSourcesCount} corroborating sources, and ${input.catalyst.catalyst_keyword_hits} live catalyst hits (${input.catalyst.live_adjusted_cost_bps} bps total adjusted cost).`,
    },
  };
}

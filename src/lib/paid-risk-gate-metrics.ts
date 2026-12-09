import type { LiveMacroFeedSnapshot } from "./paid-risk-gate-live-feeds.server";

const CATALYST_KEYWORDS = [
  "SANCTION", "TARIFF", "BAN", "STRIKE", "ATTACK", "BLOCKADE", "DEFAULT",
  "RATE HIKE", "DEPEG", "SHORTAGE", "EXPORT CONTROL", "QUOTA", "CONFLICT", "CRISIS", "DISRUPT",
];

export function computeNewsCatalystMetrics(input: {
  items: ReadonlyArray<{ title: string; country_matched: boolean }>;
  countryMatchedCount: number;
  baselineBps: number;
  advisoryLevel?: number | null;
}) {
  const matchedTitles = input.items.filter((i) => i.country_matched).map((i) => i.title.toUpperCase());
  const scanTitles = matchedTitles.length > 0 ? matchedTitles : input.items.map((i) => i.title.toUpperCase());
  let keywordHits = 0;
  for (const t of scanTitles) {
    for (const kw of CATALYST_KEYWORDS) {
      if (t.includes(kw)) keywordHits += 1;
    }
  }
  const advisoryBump = input.advisoryLevel === 4 ? 75 : input.advisoryLevel === 3 ? 40 : 0;
  const newsRiskSurchargeBps = Math.min(150, input.countryMatchedCount * 15 + keywordHits * 15 + advisoryBump);
  return {
    country_news_velocity_24h: input.countryMatchedCount,
    catalyst_keyword_hits: keywordHits,
    news_risk_surcharge_bps: newsRiskSurchargeBps,
    baseline_cost_bps: input.baselineBps,
    live_adjusted_cost_bps: input.baselineBps + newsRiskSurchargeBps,
  };
}

export function buildLiveMetricsSummary(input: {
  category: "geopolitics" | "macro_fx" | "critical_minerals";
  catalyst: ReturnType<typeof computeNewsCatalystMetrics>;
  geopolitics?: { primary_chokepoint: string; ofac_sanctions_tier: string; estimated_transit_delay_days?: string; recommended_exposure_multiplier: number } | null;
  advisoryLevel?: number | null;
  regCount?: number;
  macro?: { settlement_currency: string; fx_repatriation_delay_days?: string; recommended_exposure_multiplier: number; live_macro_snapshot?: LiveMacroFeedSnapshot | null } | null;
  minerals?: { key_minerals: readonly string[]; affected_hs_codes?: readonly string[]; supply_lead_time_delay_days?: string; feoc_compliance_flag?: string; recommended_exposure_multiplier: number } | null;
}): string[] {
  const out: string[] = [];
  if (input.category === "macro_fx" && input.macro) {
    const lm = input.macro.live_macro_snapshot;
    const wdi = lm?.world_bank_wdi;
    if (wdi?.cpi_inflation_pct !== null && wdi?.cpi_inflation_pct !== undefined) out.push(`CPI ${wdi.cpi_inflation_pct}% (${wdi.cpi_year ?? "latest"})`);
    if (wdi?.real_gdp_growth_pct !== null && wdi?.real_gdp_growth_pct !== undefined) out.push(`GDP ${wdi.real_gdp_growth_pct}% (${wdi.gdp_year ?? "latest"})`);
    if (wdi?.import_cover_months !== null && wdi?.import_cover_months !== undefined) out.push(`Import Cover ${wdi.import_cover_months} months (${wdi.import_cover_year ?? "latest"})`);
    if (lm?.ecb_daily_fx?.fx_per_usd) out.push(`FX 1 USD = ${lm.ecb_daily_fx.fx_per_usd} ${lm.ecb_daily_fx.currency} (${lm.ecb_daily_fx.reference_date ?? "latest"})`);
    if (lm?.imf_weo?.govt_debt_pct_gdp_2025 !== null && lm?.imf_weo?.govt_debt_pct_gdp_2025 !== undefined) out.push(`IMF Govt Debt ${lm.imf_weo.govt_debt_pct_gdp_2025}% GDP (2025)`);
    if (lm?.imf_weo?.current_account_pct_gdp_2025 !== null && lm?.imf_weo?.current_account_pct_gdp_2025 !== undefined) out.push(`IMF Current Account ${lm.imf_weo.current_account_pct_gdp_2025}% GDP (2025)`);
    if (lm?.us_treasury_benchmark?.treasury_bills_pct !== null && lm?.us_treasury_benchmark?.treasury_bills_pct !== undefined) out.push(`US T-Bills ${lm.us_treasury_benchmark.treasury_bills_pct}%`);
    if (lm?.crypto_macro_liquidity?.btc_usd) out.push(`BTC $${lm.crypto_macro_liquidity.btc_usd} (${lm.crypto_macro_liquidity.btc_change_pct ?? 0}%) | USDC ${lm.crypto_macro_liquidity.usdc_peg_deviation_bps ?? 0} bps peg`);
    out.push(`FX Risk Adjusted: ${input.catalyst.live_adjusted_cost_bps} bps (Base ${input.catalyst.baseline_cost_bps} + News ${input.catalyst.news_risk_surcharge_bps})`);
    return out;
  }
  if (input.category === "geopolitics" && input.geopolitics) {
    out.push(`OFAC Sanctions: ${input.geopolitics.ofac_sanctions_tier} | Exposure Cap: ${input.geopolitics.recommended_exposure_multiplier}x`);
    out.push(`Chokepoint: ${input.geopolitics.primary_chokepoint} (${input.geopolitics.estimated_transit_delay_days ?? "0-2"}d delay)`);
    if (input.advisoryLevel) out.push(`US State Dept Advisory: Level ${input.advisoryLevel}`);
    if (input.regCount !== undefined) out.push(`Live OFAC/BIS Notices: ${input.regCount}`);
    out.push(`War-Risk + News Surcharge: ${input.catalyst.live_adjusted_cost_bps} bps (News Hits: ${input.catalyst.catalyst_keyword_hits})`);
    return out;
  }
  if (input.category === "critical_minerals" && input.minerals) {
    out.push(`Key Minerals: ${input.minerals.key_minerals.join(", ")}`);
    if (input.minerals.affected_hs_codes) out.push(`HS Codes: ${input.minerals.affected_hs_codes.join(", ")}`);
    out.push(`Supply Lead-Time Delay: ${input.minerals.supply_lead_time_delay_days ?? "0-3"}d | Exposure Cap: ${input.minerals.recommended_exposure_multiplier}x`);
    if (input.minerals.feoc_compliance_flag) out.push(`FEOC Status: ${input.minerals.feoc_compliance_flag}`);
    out.push(`Supply Pressure + News Surcharge: ${input.catalyst.live_adjusted_cost_bps} bps (News Hits: ${input.catalyst.catalyst_keyword_hits})`);
    return out;
  }
  return out;
}

export function buildTierPlaybookAndEscalation(input: {
  countryIso3: string;
  category: "geopolitics" | "macro_fx" | "critical_minerals";
  tier: "basic_focused" | "standard" | "complex_full";
  decision: string;
  multiplier: number;
  catalyst: ReturnType<typeof computeNewsCatalystMetrics>;
  advisoryLevel?: number | null;
}) {
  const verdict = String(input.decision || "CONTINUE").toUpperCase();
  const executive_verdict_summary = `${input.countryIso3} [${input.category.toUpperCase()}]: Risk Gate verdict ${verdict} (${input.multiplier}x exposure cap, live-adjusted risk ${input.catalyst.live_adjusted_cost_bps} bps, 24h news hits ${input.catalyst.catalyst_keyword_hits}).`;

  if (input.tier !== "complex_full") {
    return { executive_verdict_summary };
  }

  const isPause = verdict === "PAUSE" || input.multiplier === 0;
  const isReduce = verdict === "REDUCE_LIMIT" || input.multiplier <= 0.5 || input.catalyst.news_risk_surcharge_bps >= 60 || (input.advisoryLevel ?? 0) >= 3;

  return {
    executive_verdict_summary,
    executive_playbook: {
      treasury_settlement_action: isPause ? "HOLD_SETTLEMENT_ESCALATE" : isReduce ? "HEDGE_FX_AND_CAP_EXPOSURE" : "SETTLE_NORMAL",
      supply_chain_action: isPause ? "REROUTE_CORRIDOR_IMMEDIATELY" : isReduce ? "ADD_BUFFER_STOCK_AND_DUAL_SOURCE" : "STANDARD_INVENTORY",
      algo_and_polymarket_posture: isPause ? "PULL_QUOTES_PAUSE" : isReduce ? "WIDEN_SPREAD_2X" : "KEEP_QUOTING",
      recommended_buffer_days: isPause ? 14 : isReduce ? 7 : 2,
      escalation_owner: isPause || isReduce ? "Head of Risk & Treasury" : "Automated Policy Gate",
    },
    escalation_thresholds: {
      pause_if: ["OFAC_COMPREHENSIVE_SANCTIONS", "IMPORT_COVER_LT_3_MONTHS", "USDC_DEPEG_GE_50_BPS", "SEVERITY_GE_75"],
      reduce_limit_if: ["NEWS_RISK_SURCHARGE_GE_60_BPS", "STATE_DEPT_ADVISORY_GE_3", "CRYPTO_ELEVATED_VOLATILITY", "SEVERITY_GE_55"],
      current_news_surcharge_bps: input.catalyst.news_risk_surcharge_bps,
      current_status: isPause ? "PAUSED_AT_THRESHOLD" : isReduce ? "ELEVATED_REDUCE_OR_APPROVAL" : "WITHIN_NORMAL_TOLERANCE",
    },
  };
}


function inferBusinessChannel(text: string, category: "geopolitics" | "macro_fx" | "critical_minerals"): string {
  const u = text.toUpperCase();
  if (/(SANCTION|OFAC|BIS|EXPORT CONTROL|ENTITY LIST)/.test(u)) return "Sanctions, export controls & counterparty compliance";
  if (/(TARIFF|QUOTA|CUSTOMS|LITHIUM|COBALT|MINERAL|COPPER|NICKEL|RARE EARTH|SHORTAGE)/.test(u)) return "Customs holds, tariff/quota shifts & critical mineral supply";
  if (/(MARITIME|SHIPPING|PORT|BLOCKADE|FREIGHT|STRAIT|CHOKEPOINT|VESSEL)/.test(u)) return "Freight lanes, transit delays & marine insurance";
  if (/(FX|CURRENCY|RATE HIKE|INFLATION|DEPEG|SETTLEMENT|LIQUIDITY|BOND|YIELD)/.test(u)) return "FX repatriation, cross-border settlement & rate exposure";
  if (category === "critical_minerals") return "Critical-mineral supply chain & FEOC compliance";
  if (category === "macro_fx") return "Macro, FX & sovereign funding corridors";
  return "Country & directional-corridor geopolitical exposure";
}

export function buildMatchedSignalInsights(input: {
  countryIso3: string;
  category: "geopolitics" | "macro_fx" | "critical_minerals";
  tier: "basic_focused" | "standard" | "complex_full";
  liveWireItems?: ReadonlyArray<{ title: string; country_matched: boolean; source?: string | null; published_at?: string | null }>;
  liveRegNotices?: ReadonlyArray<Record<string, unknown>>;
  recentDerivedEvents?: ReadonlyArray<Record<string, unknown>>;
  advisoryLevel?: number | null;
}) {
  const maxItems = input.tier === "complex_full" ? 6 : input.tier === "standard" ? 4 : 2;
  const domainPattern =
    input.category === "critical_minerals"
      ? /(MINERAL|LITHIUM|COBALT|COPPER|NICKEL|RARE|TARIFF|EXPORT|QUOTA|SUPPLY)/
      : input.category === "macro_fx"
        ? /(FX|CURRENCY|RATE|INFLATION|DEBT|RESERVE|SETTLEMENT|DEPEG|BANK|GDP)/
        : /(SANCTION|TARIFF|BAN|STRIKE|ATTACK|BLOCKADE|CONFLICT|MARITIME|EXPORT|ELECTION)/;

  const candidates: Array<{
    score: number;
    source_type: "regulatory_notice" | "live_news_wire" | "derived_event";
    headline: string;
    business_channel: string;
    country_matched: boolean;
    catalyst_hits: string[];
  }> = [];

  for (const notice of input.liveRegNotices ?? []) {
    const title = String(notice.title ?? notice.summary ?? notice.headline ?? "").trim();
    if (!title) continue;
    const upper = title.toUpperCase();
    const hits = CATALYST_KEYWORDS.filter((kw) => upper.includes(kw));
    candidates.push({
      score: 6 + hits.length * 2 + (domainPattern.test(upper) ? 2 : 0),
      source_type: "regulatory_notice",
      headline: title.slice(0, 180),
      business_channel: inferBusinessChannel(title, input.category),
      country_matched: true,
      catalyst_hits: hits,
    });
  }

  for (const item of input.liveWireItems ?? []) {
    const title = String(item.title ?? "").trim();
    if (!title) continue;
    const upper = title.toUpperCase();
    const hits = CATALYST_KEYWORDS.filter((kw) => upper.includes(kw));
    const score = (item.country_matched ? 5 : 1) + hits.length * 2 + (domainPattern.test(upper) ? 2 : 0);
    candidates.push({
      score,
      source_type: "live_news_wire",
      headline: title.slice(0, 180),
      business_channel: inferBusinessChannel(title, input.category),
      country_matched: Boolean(item.country_matched),
      catalyst_hits: hits,
    });
  }

  for (const ev of input.recentDerivedEvents ?? []) {
    const title = String(ev.title ?? ev.headline ?? ev.summary ?? ev.driver ?? "").trim();
    if (!title) continue;
    const upper = title.toUpperCase();
    const hits = CATALYST_KEYWORDS.filter((kw) => upper.includes(kw));
    candidates.push({
      score: 4 + hits.length * 2 + (domainPattern.test(upper) ? 2 : 0),
      source_type: "derived_event",
      headline: title.slice(0, 180),
      business_channel: inferBusinessChannel(title, input.category),
      country_matched: true,
      catalyst_hits: hits,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const matched_signal_insights: typeof candidates = [];
  for (const c of candidates) {
    const key = c.headline.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    matched_signal_insights.push(c);
    if (matched_signal_insights.length >= maxItems) break;
  }

  const signal_selection_rationale =
    matched_signal_insights.length > 0
      ? `Selected top ${matched_signal_insights.length} ${input.category} signal(s) for ${input.countryIso3} ranked by country match, regulatory priority, and catalyst keywords${input.advisoryLevel ? ` (State Dept Advisory Level ${input.advisoryLevel})` : ""}.`
      : `No active catalyst headlines matched ${input.countryIso3} [${input.category}]; baseline structural matrix and policy guardrails applied.`;

  return {
    matched_signal_insights,
    signal_selection_rationale,
  };
}

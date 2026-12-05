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

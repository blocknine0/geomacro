export function scoreCryptoMacroGate({ perps, options, defi, onchain }) {
  const healthyPillars = [perps, options, defi, onchain].filter((p) => p && p.ok).length;
  if (healthyPillars < 2) {
    return {
      schema: "geomacro.crypto-macro-gate.v0",
      status: "insufficient_evidence",
      risk_score: null,
      decision: "FAIL_CLOSED",
      execution_authorized: false,
      chargeable: false,
      reasons: ["Fewer than 2 live crypto macro pillars responded"]
    };
  }

  let score = 0;
  const reasons = [];

  if (perps?.ok && typeof perps.btc_funding_rate === "number" && Math.abs(perps.btc_funding_rate) >= 0.0005) {
    score += 20;
    reasons.push(`Elevated BTC funding rate (${perps.btc_funding_rate})`);
  }
  if (options?.ok && typeof options.avg_mark_iv === "number" && options.avg_mark_iv >= 65) {
    score += 20;
    reasons.push(`High BTC options avg mark IV (${options.avg_mark_iv}%)`);
  }
  if (defi?.ok && Array.isArray(defi.stablecoin_depegs) && defi.stablecoin_depegs.length > 0) {
    score += 30;
    reasons.push(`Stablecoin depeg alert (${defi.stablecoin_depegs.map((d) => `${d.symbol}@$${d.price}`).join(", ")})`);
  }
  if (defi?.ok && Number(defi.recent_hacks_usd_30d || 0) >= 50_000_000) {
    score += 15;
    reasons.push(`Elevated 30d exploit losses ($${defi.recent_hacks_usd_30d.toLocaleString("en-US")})`);
  }
  if (onchain?.ok && typeof onchain.fear_greed_value === "number" && onchain.fear_greed_value <= 20) {
    score += 15;
    reasons.push(`Extreme fear sentiment (${onchain.fear_greed_value})`);
  }
  if (onchain?.ok && typeof onchain.fastest_fee_sat_vb === "number" && onchain.fastest_fee_sat_vb >= 50) {
    score += 10;
    reasons.push(`BTC mempool fee spike (${onchain.fastest_fee_sat_vb} sat/vB)`);
  }

  score = Math.min(100, score);
  const decision = score >= 60 ? "PAUSE" : (score >= 30 ? "CAUTION" : "PROCEED");
  return {
    schema: "geomacro.crypto-macro-gate.v0",
    status: "ok",
    risk_score: score,
    decision,
    healthy_pillars: healthyPillars,
    execution_authorized: false,
    chargeable: false,
    reasons: reasons.length > 0 ? reasons : ["No extreme crypto macro stress thresholds triggered"]
  };
}

import fs from "node:fs";
import path from "node:path";
import { fetchPerpsStress } from "./adapters/perps.mjs";
import { fetchOptionsStress } from "./adapters/options.mjs";
import { fetchDefiRisk } from "./adapters/defi.mjs";
import { fetchOnchainAndSentiment } from "./adapters/onchain.mjs";
import { scoreCryptoMacroGate } from "./score.mjs";
import { checkOnchainExploit } from "./adapters/onchain-exploit.mjs";
import { fetchStocksHiddenLayer } from "./adapters/stocks-hidden.mjs";

export const MONTHLY_PACK_30_CREDITS = 4000;
export const GUARD_CHECK_COUNTS_30_PACK = {
  basic_focused_5cr: Math.floor(MONTHLY_PACK_30_CREDITS / 5),   // 800 checks
  standard_15cr: Math.floor(MONTHLY_PACK_30_CREDITS / 15),      // 266 checks
  complex_full_25cr: Math.floor(MONTHLY_PACK_30_CREDITS / 25)   // 160 checks
};

export function evaluateUnifiedPreActionGuard({ layer1, layer2, layer3 }) {
  const healthyLayers = [layer1?.status === "ok", Boolean(layer2?.ok), Boolean(layer3?.ok)].filter(Boolean).length;
  if (healthyLayers < 2) {
    return {
      schema: "geomacro.unified-pre-action-guard.v0",
      action: "BLOCK",
      reason_code: "insufficient_evidence",
      score: null,
      execution_authorized: false,
      chargeable: false,
      monthly_30_pack_checks: GUARD_CHECK_COUNTS_30_PACK,
      reasons: ["Fewer than 2 guard layers returned healthy evidence (fail-closed)"]
    };
  }

  const reasons = [];
  let hardBlock = false;
  let score = 0;

  if (layer2?.is_honeypot || layer2?.malicious_address || layer2?.phishing_domain_hit || layer2?.scamsniffer_hit) {
    hardBlock = true;
    score = 100;
    reasons.push(`Hard security block from Layer 2 (${(layer2.flags || []).join(", ")})`);
  }

  if (layer1?.status === "ok") {
    if (layer1.decision === "PAUSE") {
      score += 55;
      reasons.push(`Layer 1 crypto macro PAUSE (${layer1.risk_score}/100)`);
    } else if (layer1.decision === "CAUTION") {
      score += 30;
      reasons.push(`Layer 1 crypto macro CAUTION (${layer1.risk_score}/100)`);
    }
  }

  const vix = layer3?.fred?.VIXCLS?.value;
  const spread = layer3?.fred?.T10Y2Y?.value;
  if (typeof vix === "number" && vix >= 30) {
    score += 25;
    reasons.push(`Elevated VIXCLS (${vix})`);
  } else if (typeof vix === "number" && vix >= 22) {
    score += 10;
    reasons.push(`Moderate VIXCLS (${vix})`);
  }
  if (typeof spread === "number" && spread < 0) {
    score += 15;
    reasons.push(`Inverted 10Y-2Y yield curve (T10Y2Y=${spread})`);
  }
  if (typeof layer3?.finra_short_volume_ratio === "number" && layer3.finra_short_volume_ratio >= 0.6) {
    score += 10;
    reasons.push(`High FINRA RegSHO short volume ratio (${layer3.finra_short_volume_ratio})`);
  }

  score = Math.min(100, score);
  const action = hardBlock || score >= 70 ? "BLOCK" : (score >= 30 ? "THROTTLE" : "ALLOW");

  return {
    schema: "geomacro.unified-pre-action-guard.v0",
    action,
    score,
    healthy_layers: healthyLayers,
    execution_authorized: false,
    chargeable: false,
    monthly_30_pack_checks: GUARD_CHECK_COUNTS_30_PACK,
    reasons: reasons.length > 0 ? reasons : ["All healthy guard layers clear"]
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [perps, options, defi, onchain, layer2, layer3] = await Promise.all([
    fetchPerpsStress(),
    fetchOptionsStress(),
    fetchDefiRisk(),
    fetchOnchainAndSentiment(),
    checkOnchainExploit(),
    fetchStocksHiddenLayer()
  ]);

  const layer1 = scoreCryptoMacroGate({ perps, options, defi, onchain });
  const guard = evaluateUnifiedPreActionGuard({ layer1, layer2, layer3 });

  const out = {
    generated_at: new Date().toISOString(),
    mode: "offline_unified_guard_draft_not_live",
    guard,
    layer1_crypto_macro: layer1,
    layer2_onchain_exploit: {
      ok: layer2.ok,
      endpoints_ok: layer2.endpoints_ok,
      flags: layer2.flags
    },
    layer3_stocks_hidden: {
      ok: layer3.ok,
      ticker: layer3.ticker,
      endpoints_ok: layer3.endpoints_ok,
      sec_recent_8k_form4_hits: layer3.sec_recent_8k_form4_hits,
      finra_date: layer3.finra_date,
      finra_short_volume_ratio: layer3.finra_short_volume_ratio,
      fred: layer3.fred
    }
  };

  fs.mkdirSync(path.join(process.cwd(), "reports"), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), "reports/unified-guard-snapshot.json"), JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 2));
}

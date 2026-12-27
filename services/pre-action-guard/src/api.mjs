import crypto from "node:crypto";
import { fetchPerpsStress } from "./adapters/perps.mjs";
import { fetchOptionsStress } from "./adapters/options.mjs";
import { fetchDefiRisk } from "./adapters/defi.mjs";
import { fetchOnchainAndSentiment } from "./adapters/onchain.mjs";
import { scoreCryptoMacroGate } from "./score.mjs";
import { checkOnchainExploit } from "./adapters/onchain-exploit.mjs";
import { fetchStocksHiddenLayer } from "./adapters/stocks-hidden.mjs";
import { getPublicKeyMetadata, signReceipt } from "./lib/sign-receipt.mjs";

export const TIER_CONFIG = {
  basic_focused: { usdc_price: "0.05", credits: 5, checks_per_30_pack: 800 },
  standard: { usdc_price: "0.15", credits: 15, checks_per_30_pack: 266 },
  complex_full: { usdc_price: "0.25", credits: 25, checks_per_30_pack: 160 }
};

const ALLOWED_KEYS = new Set([
  "tier",
  "country_iso3",
  "chain_id",
  "token_address",
  "wallet_address",
  "ticker",
  "mode"
]);

const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Resource-Policy": "cross-origin"
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS
    }
  });
}

export function validateInput(raw) {
  if (raw === null || raw === undefined) return { ok: true, input: { tier: "standard", mode: "demo" } };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }
  const unknown = Object.keys(raw).filter((k) => !ALLOWED_KEYS.has(k));
  if (unknown.length > 0) {
    return { ok: false, error: `Unknown parameter(s): ${unknown.join(", ")}` };
  }
  const tier = raw.tier ?? "standard";
  if (!TIER_CONFIG[tier]) {
    return { ok: false, error: "Invalid tier. Must be basic_focused, standard, or complex_full" };
  }
  const mode = raw.mode ?? "demo";
  if (mode !== "demo" && mode !== "live") {
    return { ok: false, error: "Invalid mode. Must be demo or live" };
  }
  if (raw.country_iso3 !== undefined && !/^[A-Za-z]{3}$/.test(String(raw.country_iso3))) {
    return { ok: false, error: "country_iso3 must be a 3-letter ISO code" };
  }
  if (raw.chain_id !== undefined && (!Number.isInteger(raw.chain_id) || raw.chain_id <= 0)) {
    return { ok: false, error: "chain_id must be a positive integer" };
  }
  if (raw.token_address !== undefined && !/^0x[a-fA-F0-9]{40}$/.test(String(raw.token_address))) {
    return { ok: false, error: "token_address must be a valid 0x EVM address" };
  }
  if (raw.wallet_address !== undefined && !/^0x[a-fA-F0-9]{40}$/.test(String(raw.wallet_address))) {
    return { ok: false, error: "wallet_address must be a valid 0x EVM address" };
  }
  if (raw.ticker !== undefined && !/^[A-Za-z.\-]{1,10}$/.test(String(raw.ticker))) {
    return { ok: false, error: "ticker must be 1-10 letters" };
  }
  return {
    ok: true,
    input: {
      tier,
      mode,
      country_iso3: raw.country_iso3 ? String(raw.country_iso3).toUpperCase() : null,
      chain_id: raw.chain_id ?? 1,
      token_address: raw.token_address ? String(raw.token_address).toLowerCase() : null,
      wallet_address: raw.wallet_address ? String(raw.wallet_address).toLowerCase() : null,
      ticker: raw.ticker ? String(raw.ticker).toUpperCase() : "NVDA"
    }
  };
}

export async function runPreActionGuard(input, { fetchImpl = fetch, layerOverrides = null, env = process.env } = {}) {
  let cryptoMacro;
  let onchainExploit;
  let stocksHidden;

  if (layerOverrides) {
    cryptoMacro = layerOverrides.crypto_macro || { ok: false, status: "skipped" };
    onchainExploit = layerOverrides.onchain_exploit || { ok: false, status: "skipped" };
    stocksHidden = layerOverrides.stocks_hidden || { ok: false, status: "skipped" };
  } else if (input.tier === "basic_focused") {
    if (input.token_address || input.wallet_address) {
      onchainExploit = await checkOnchainExploit({
        fetchImpl,
        chainId: input.chain_id,
        address: input.token_address || input.wallet_address
      });
      cryptoMacro = { ok: false, status: "not_requested_for_basic_focused" };
      stocksHidden = { ok: false, status: "not_requested_for_basic_focused" };
    } else if (input.ticker && input.ticker !== "NVDA") {
      stocksHidden = await fetchStocksHiddenLayer({ fetchImpl, ticker: input.ticker });
      cryptoMacro = { ok: false, status: "not_requested_for_basic_focused" };
      onchainExploit = { ok: false, status: "not_requested_for_basic_focused" };
    } else {
      const [perps, options, defi, onchain] = await Promise.all([
        fetchPerpsStress({ fetchImpl }),
        fetchOptionsStress({ fetchImpl }),
        fetchDefiRisk({ fetchImpl }),
        fetchOnchainAndSentiment({ fetchImpl })
      ]);
      cryptoMacro = scoreCryptoMacroGate({ perps, options, defi, onchain });
      cryptoMacro.ok = cryptoMacro.status === "ok";
      onchainExploit = { ok: false, status: "not_requested_for_basic_focused" };
      stocksHidden = { ok: false, status: "not_requested_for_basic_focused" };
    }
  } else {
    const [perps, options, defi, onchain, l2, l3] = await Promise.all([
      fetchPerpsStress({ fetchImpl }),
      fetchOptionsStress({ fetchImpl }),
      fetchDefiRisk({ fetchImpl }),
      fetchOnchainAndSentiment({ fetchImpl }),
      checkOnchainExploit({
        fetchImpl,
        chainId: input.chain_id,
        ...(input.token_address || input.wallet_address ? { address: input.token_address || input.wallet_address } : {})
      }),
      fetchStocksHiddenLayer({ fetchImpl, ticker: input.ticker })
    ]);
    cryptoMacro = scoreCryptoMacroGate({ perps, options, defi, onchain });
    cryptoMacro.ok = cryptoMacro.status === "ok";
    onchainExploit = l2;
    stocksHidden = l3;
  }

  const healthyLayers = [
    Boolean(cryptoMacro?.ok || cryptoMacro?.status === "ok"),
    Boolean(onchainExploit?.ok),
    Boolean(stocksHidden?.ok)
  ].filter(Boolean).length;

  const minHealthy = input.tier === "basic_focused" ? 1 : 2;
  const reasonCodes = [];
  let verdict = "ALLOW";
  let riskScore = 0;

  if (healthyLayers < minHealthy) {
    verdict = "BLOCK";
    riskScore = 100;
    reasonCodes.push("insufficient_evidence_fail_closed");
  } else {
    if (onchainExploit?.is_honeypot) {
      riskScore = 100;
      reasonCodes.push("layer2_honeypot_detected");
    }
    if (onchainExploit?.malicious_address) {
      riskScore = 100;
      reasonCodes.push("layer2_malicious_address");
    }
    if (onchainExploit?.scamsniffer_hit) {
      riskScore = 100;
      reasonCodes.push("layer2_scamsniffer_blacklist");
    }
    if (onchainExploit?.phishing_domain_hit) {
      riskScore = 100;
      reasonCodes.push("layer2_metamask_phishing");
    }

    if (cryptoMacro?.status === "ok") {
      if (cryptoMacro.decision === "PAUSE") {
        riskScore = Math.max(riskScore, riskScore + 55);
        reasonCodes.push("layer1_crypto_macro_pause");
      } else if (cryptoMacro.decision === "CAUTION") {
        riskScore = Math.max(riskScore, riskScore + 30);
        reasonCodes.push("layer1_crypto_macro_caution");
      }
    }

    const vix = stocksHidden?.fred?.VIXCLS?.value;
    const t10y2y = stocksHidden?.fred?.T10Y2Y?.value;
    if (typeof vix === "number" && vix >= 30) {
      riskScore += 25;
      reasonCodes.push("layer3_vix_spike");
    } else if (typeof vix === "number" && vix >= 22) {
      riskScore += 10;
      reasonCodes.push("layer3_vix_elevated");
    }
    if (typeof t10y2y === "number" && t10y2y < 0) {
      riskScore += 15;
      reasonCodes.push("layer3_yield_curve_inverted");
    }
    if (typeof stocksHidden?.finra_short_volume_ratio === "number" && stocksHidden.finra_short_volume_ratio >= 0.6) {
      riskScore += 10;
      reasonCodes.push("layer3_finra_short_volume_high");
    }
    if (input.tier === "complex_full" && Number(stocksHidden?.sec_recent_8k_form4_hits || 0) > 0) {
      reasonCodes.push("layer3_sec_filings_checked");
    }

    riskScore = Math.min(100, riskScore);
    if (riskScore >= 70) verdict = "BLOCK";
    else if (riskScore >= 30) verdict = "THROTTLE";
    else verdict = "ALLOW";
  }

  const maxSafeAction =
    verdict === "BLOCK" ? "halt_and_require_human_review" :
    verdict === "THROTTLE" ? "reduce_size_and_require_confirmation" :
    "proceed_within_policy_limits";

  const tierMeta = TIER_CONFIG[input.tier];
  const insufficient = reasonCodes.includes("insufficient_evidence_fail_closed");
  const chargeable = input.mode === "live" && !insufficient;

  const unsignedReceipt = {
    schema: "geomacro.pre_action_guard.v1",
    verdict,
    risk_score: riskScore,
    reason_codes: reasonCodes.length > 0 ? reasonCodes : ["all_healthy_layers_clear"],
    layers: {
      crypto_macro: cryptoMacro,
      onchain_exploit: onchainExploit,
      stocks_hidden: stocksHidden
    },
    max_safe_action: maxSafeAction,
    healthy_layers: healthyLayers,
    endpoint_coverage: "25/25",
    chargeable,
    execution_authorized: false,
    pricing: {
      tier: input.tier,
      usdc_price: tierMeta.usdc_price,
      credits: tierMeta.credits
    },
    receipt_id: `pag_${crypto.randomBytes(8).toString("hex")}`,
    ttl_seconds: 300,
    issued_at: new Date().toISOString()
  };

  return signReceipt(unsignedReceipt, env);
}

export async function handlePreActionGuardRequest(request, env = process.env, deps = {}) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === "GET" && path === "/api/v1/pre-action-guard/health") {
    return jsonResponse({
      ok: true,
      service: "pre-action-guard",
      schema: "geomacro.pre_action_guard.v1",
      endpoint_coverage: "25/25",
      pricing_parity: TIER_CONFIG,
      signing_key: getPublicKeyMetadata(env)
    }, 200);
  }

  if (request.method === "GET" && path === "/.well-known/guard-keys.json") {
    return jsonResponse({
      schema: "geomacro.guard-keys.v1",
      keys: [getPublicKeyMetadata(env)]
    }, 200);
  }

  if (request.method === "POST" && path === "/api/v1/pre-action-guard") {
    let raw = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        raw = JSON.parse(text);
      } catch {
        return jsonResponse({ error: "Invalid JSON body" }, 400);
      }
    }
    const validation = validateInput(raw);
    if (!validation.ok) {
      return jsonResponse({ error: validation.error }, 400);
    }
    const receipt = await runPreActionGuard(validation.input, { env, ...deps });
    return jsonResponse(receipt, 200);
  }

  return jsonResponse({ error: "Not Found" }, 404);
}

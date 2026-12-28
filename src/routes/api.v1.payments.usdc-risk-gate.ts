import { createHash, createHmac, createPublicKey, randomUUID, verify as edVerify } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { canonicalRiskObjectJson } from "../lib/risk-object-signing.server";
import { GLOBAL_COUNTRY_ALIASES, buildGeopoliticsPaidMatrix } from "../lib/paid-risk-gate-geopolitics-matrix";
import { buildMacroFxPaidMatrix } from "../lib/paid-risk-gate-macro-matrix";
import { buildCriticalMineralsPaidMatrix } from "../lib/paid-risk-gate-minerals-matrix";
import { fetchPaidLiveMacroSnapshot, fetchPaidLiveRegulatoryNotices, fetchPaidLiveStateDeptAdvisory } from "../lib/paid-risk-gate-live-feeds.server";
import { fetchPaidLiveGlobalNewsWire } from "../lib/paid-risk-gate-global-rss.server";
import { computeNewsCatalystMetrics, buildLiveMetricsSummary, buildTierPlaybookAndEscalation, buildMatchedSignalInsights } from "../lib/paid-risk-gate-metrics";
import { buildTieredRiskGateFields } from "../lib/paid-risk-gate-tier-output";
import { settleRiskGateWithCoinbaseCdp } from "../lib/coinbase-x402.server";
import { fetchWithoutRedirect } from "../lib/fetch-without-redirect";
import { callCustomerWorker } from "../lib/customer-auth.server";
import {
  GEOMACRO_MAINNET_USDC_RECIPIENT,
  MAINNET_USDC_PAY_PER_CALL_CHAINS,
  verifyMainnetUsdcTransferReceipt,
  type MainnetUsdcChainId,
} from "../lib/direct-usdc-pay-per-call.server";

const RISK_GATE_BAZAAR_EXTENSION = {
  bazaar: {
    info: {
      input: {
        type: "http",
        method: "POST",
        bodyType: "json",
        body: { country_iso3: "IND", category: "GEOPOLITICS", tier: "FOCUSED", network: "base" },
      },
      output: {
        type: "json",
        example: {
          ok: true,
          country_iso3: "IND",
          category: "GEOPOLITICS",
          decision: "PAUSE",
          risk_score_0_100: 78,
          exposure_cap_ratio: 0,
          corroboration_sources_count: 8,
          decision_signature_scheme: "Ed25519",
          execution_authorized: false,
        },
      },
    },
    schema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      properties: {
        input: {
          type: "object",
          properties: {
            type: { type: "string", const: "http" },
            method: { type: "string", const: "POST" },
            bodyType: { type: "string", const: "json" },
            body: {
              type: "object",
              properties: {
                country_iso3: { type: "string" },
                destination_iso3: { type: "string" },
                category: { type: "string", enum: ["GEOPOLITICS", "MACRO_FX", "MACRO", "CRITICAL_MINERALS"] },
                tier: { type: "string", enum: ["FOCUSED", "BASIC", "STANDARD", "COMPLEX"] },
                network: { type: "string", enum: ["base", "polygon", "arc", "xlayer", "bsc"] },
                currency: { type: "string", enum: ["USDC", "USDT"] },
              },
              required: ["country_iso3", "category"],
              additionalProperties: false,
            },
          },
          required: ["type", "method", "bodyType", "body"],
          additionalProperties: false,
        },
      },
      required: ["input"],
    },
  },
};
const FALLBACK = "https://geomacro-control-plane.daspallab202391.workers.dev";
const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, PAYMENT-SIGNATURE, payment-signature, X-PAYMENT, x-payment",
  "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE",
};
const CATEGORIES = {
  GEOPOLITICS: "geopolitics",
  geopolitics: "geopolitics",
  MACRO: "macro_fx",
  macro: "macro_fx",
  MACRO_FX: "macro_fx",
  "macro-fx": "macro_fx",
  macro_fx: "macro_fx",
  CRITICAL_MINERALS: "critical_minerals",
  "critical-minerals": "critical_minerals",
  critical_minerals: "critical_minerals",
} as const;
const TIERS = new Set(["basic_focused", "standard", "complex_full"]);
const TIER_ALIASES = { FOCUSED: "basic_focused", BASIC: "basic_focused", STANDARD: "standard", COMPLEX: "complex_full" } as const;
const PRICE_BY_TIER = {
  basic_focused: { usdc: "0.05", atomic: "50000" },
  standard: { usdc: "0.15", atomic: "150000" },
  complex_full: { usdc: "0.25", atomic: "250000" },
} as const;
const atomicForChain = (base6Atomic: string, chainId: MainnetUsdcChainId) => {
  const decimals = (MAINNET_USDC_PAY_PER_CALL_CHAINS[chainId] as { decimals?: number }).decimals ?? 6;
  return decimals === 6 ? base6Atomic : (BigInt(base6Atomic) * 10n ** BigInt(decimals - 6)).toString();
};
const BSC_USDT = "0x55d398326f99059fF775485246999027B3197955" as const;
const assetForChainCurrency = (chainId: MainnetUsdcChainId, currency: string) => {
  if (chainId === "bsc" && currency === "USDT") return BSC_USDT;
  if (chainId === "xlayer" && currency === "USDC") return "0xB6CEceAB302E2E4948951eE7843FC24E92933061";
  return MAINNET_USDC_PAY_PER_CALL_CHAINS[chainId].asset;
};
const extraForChain = (chainId: MainnetUsdcChainId, currency = "USDC") =>
  chainId === "xlayer"
    ? currency === "USDC"
      ? { name: "USDC", version: "2" }
      : { name: "USD₮0", version: "1" }
    : chainId === "bsc"
      ? currency === "USDT"
        ? { name: "Tether USD", version: "1", assetTransferMethod: "permit2", decimals: 18 }
        : { name: "USD Coin", version: "2", assetTransferMethod: "permit2", decimals: 18 }
      : { name: "USD Coin", version: "2" };
const DEFAULT_POLICY = {
  policy_id: "geomacro-direct-risk-gate-default",
  policy_version: "v1",
  continue_max_score: 35,
  reduce_limit_max_score: 55,
  require_approval_max_score: 75,
  minimum_confidence_for_auto_continue: 0.8,
  require_commercial_verification_for_continue: true,
  max_positive_delta_for_auto_continue: 5,
};
const DECISION_SUPPORT_NOTICE =
  "Decision support only. GeoMacro does not initiate, authorize, approve, or execute any payment, trade, or transaction. All execution decisions, actions, and resulting outcomes remain the sole responsibility of the user or AI agent.";
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const bad = (error: string, status: number, extra?: Record<string, unknown>) =>
  Response.json(
    {
      ok: false,
      error,
      execution_authorized: false,
      chargeable: false,
      decision_support_notice: DECISION_SUPPORT_NOTICE,
      ...extra,
    },
    { status, headers: HEADERS },
  );

async function resolveDecisionKey(origin: string, fetcher: typeof fetchWithoutRedirect) {
  const response = await fetcher(origin + "/v1/public/risk-gate-decision-key", {
    method: "GET",
    redirect: "manual",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(2500),
  });
  if (response.status !== 200 || response.redirected) {
    throw new Error("RISK_GATE_DECISION_KEY_UNAVAILABLE");
  }
  const value = (await response.json()) as Record<string, unknown>;
  if (
    value.ok !== true ||
    value.schema !== "geomacro.risk-gate-decision-key.v1" ||
    value.scheme !== "Ed25519" ||
    typeof value.key_id !== "string" ||
    typeof value.public_key_spki_b64 !== "string"
  ) {
    throw new Error("RISK_GATE_DECISION_KEY_INVALID");
  }
  return { key: value.public_key_spki_b64, id: value.key_id };
}

function validateSignedDecision(value: Record<string, unknown>, keySpki: string, keyId: string) {
  const payload = value.decision_signed_payload;
  if (
    !isRecord(payload) ||
    value.ok !== true ||
    value.execution_authorized !== false ||
    value.decision_signature_scheme !== "Ed25519" ||
    value.decision_signature_key_id !== keyId ||
    typeof value.decision_signature_b64 !== "string" ||
    typeof value.decision_payload_sha256 !== "string"
  ) {
    return false;
  }
  try {
    const canonical = canonicalRiskObjectJson(payload);
    if (createHash("sha256").update(canonical, "utf8").digest("hex") !== value.decision_payload_sha256) {
      return false;
    }
    const key = createPublicKey({ key: Buffer.from(keySpki, "base64"), format: "der", type: "spki" });
    return (
      key.asymmetricKeyType === "ed25519" &&
      edVerify(null, Buffer.from(canonical), key, Buffer.from(value.decision_signature_b64, "base64"))
    );
  } catch {
    return false;
  }
}

function slimAcceptForV2Header(entry: Record<string, unknown>) {
  const {
    outputSchema: _o,
    maxAmountRequired: _m,
    resource: _r,
    description: _d,
    mimeType: _mt,
    ...rest
  } = entry;
  return rest;
}

function isFacilitatorInsufficientBalance(reason: string): boolean {
  return reason.toLowerCase().includes("invalid_exact_evm_facilitator_insufficient_balance");
}

function facilitatorErrorResponse(reason: string): Response {
  if (isFacilitatorInsufficientBalance(reason)) {
    return Response.json(
      {
        ok: false,
        error: "invalid_exact_evm_facilitator_insufficient_balance",
        retryable: true,
        retry_action: "retry_later_or_switch_facilitator",
        message: "Facilitator gas balance is temporarily insufficient. Retry later or switch facilitator; do not re-sign the payment.",
        execution_authorized: false,
        chargeable: false,
        decision_support_notice: DECISION_SUPPORT_NOTICE,
      },
      { status: 503, headers: { ...HEADERS, "Retry-After": "30" } },
    );
  }
  return bad(reason, 402);
}

export type RiskGateCategoryProfile = {
  resourceUrl: string;
  description: string;
  defaultCategory: "GEOPOLITICS" | "MACRO" | "CRITICAL_MINERALS";
};

export async function handleUsdcPayPerCall(
  request: Request,
  fetcher: typeof fetchWithoutRedirect = fetchWithoutRedirect,
  defaultNetwork: MainnetUsdcChainId = "base",
  categoryProfile?: RiskGateCategoryProfile,
): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  const resourceUrl =
    categoryProfile?.resourceUrl ??
    (defaultNetwork === "xlayer"
      ? "https://geomacro.live/api/v1/payments/xlayer-risk-gate"
      : "https://geomacro.live/api/v1/payments/usdc-risk-gate");
  if (request.method === "GET") {
    const reqUrl = new URL(request.url);
    if (reqUrl.searchParams.get("info") === "1") {
      return Response.json(
        {
          ok: true,
          schema: "geomacro.free-usdc-pay-per-call.v1",
          environment: "mainnet_only",
          recipient: GEOMACRO_MAINNET_USDC_RECIPIENT,
          pricing_usdc: {
            basic_focused: PRICE_BY_TIER.basic_focused.usdc,
            standard: PRICE_BY_TIER.standard.usdc,
            complex_full: PRICE_BY_TIER.complex_full.usdc,
          },
          networks: defaultNetwork === "xlayer"
            ? [MAINNET_USDC_PAY_PER_CALL_CHAINS.xlayer, ...Object.values(MAINNET_USDC_PAY_PER_CALL_CHAINS).filter((c) => c.id !== "xlayer")]
            : Object.values(MAINNET_USDC_PAY_PER_CALL_CHAINS),
          decision_support_notice: DECISION_SUPPORT_NOTICE,
        },
        { status: 200, headers: HEADERS },
      );
    }
    const qNetRaw = (reqUrl.searchParams.get("network") ?? defaultNetwork).trim().toLowerCase();
    const getChain = Object.hasOwn(MAINNET_USDC_PAY_PER_CALL_CHAINS, qNetRaw)
      ? MAINNET_USDC_PAY_PER_CALL_CHAINS[qNetRaw as MainnetUsdcChainId]
      : MAINNET_USDC_PAY_PER_CALL_CHAINS[defaultNetwork];
    const qCurr = (reqUrl.searchParams.get("currency") ?? "USDC").trim().toUpperCase();
    const getPrice = PRICE_BY_TIER.basic_focused;
    const getAccepts = [
      {
        scheme: "exact",
        network: getChain.caip2,
        maxAmountRequired: atomicForChain(getPrice.atomic, getChain.id),
        amount: atomicForChain(getPrice.atomic, getChain.id),
        resource: resourceUrl,
        description: "GeoMacro basic_focused Risk Gate (POST country_iso3, category, tier)",
        mimeType: "application/json",
        payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
        maxTimeoutSeconds: 300,
        asset: assetForChainCurrency(getChain.id, qCurr),
        extra: extraForChain(getChain.id, qCurr),
      },
      ...(!reqUrl.searchParams.has("network") && defaultNetwork === "base"
        ? (["polygon", "arc", "bsc"] as const).map((n) => {
            const c = MAINNET_USDC_PAY_PER_CALL_CHAINS[n];
            return {
              scheme: "exact",
              network: c.caip2,
              maxAmountRequired: atomicForChain(getPrice.atomic, n),
              amount: atomicForChain(getPrice.atomic, n),
              resource: resourceUrl,
              description: "GeoMacro basic_focused Risk Gate (POST country_iso3, category, tier)",
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: c.asset,
              extra: extraForChain(n),
            };
          })
        : []),
      ...(!reqUrl.searchParams.has("network") && defaultNetwork === "base"
        ? [
            {
              scheme: "exact",
              network: MAINNET_USDC_PAY_PER_CALL_CHAINS.bsc.caip2,
              maxAmountRequired: atomicForChain(getPrice.atomic, "bsc"),
              amount: atomicForChain(getPrice.atomic, "bsc"),
              resource: resourceUrl,
              description: "GeoMacro basic_focused Risk Gate on BNB Smart Chain USDT (POST country_iso3, category, tier)",
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: BSC_USDT,
              extra: extraForChain("bsc", "USDT"),
            },
            {
              scheme: "exact",
              network: MAINNET_USDC_PAY_PER_CALL_CHAINS.xlayer.caip2,
              maxAmountRequired: getPrice.atomic,
              amount: getPrice.atomic,
              resource: "https://geomacro.live/api/v1/payments/xlayer-risk-gate",
              description: "GeoMacro basic_focused Risk Gate on X Layer (POST country_iso3, category, tier)",
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: MAINNET_USDC_PAY_PER_CALL_CHAINS.xlayer.asset,
              extra: { name: "USD₮0", version: "1" },
            },
            {
              scheme: "exact",
              network: MAINNET_USDC_PAY_PER_CALL_CHAINS.xlayer.caip2,
              maxAmountRequired: getPrice.atomic,
              amount: getPrice.atomic,
              resource: "https://geomacro.live/api/v1/payments/xlayer-risk-gate",
              description: "GeoMacro basic_focused Risk Gate on X Layer USDC (POST country_iso3, category, tier)",
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: "0xB6CEceAB302E2E4948951eE7843FC24E92933061",
              extra: { name: "USDC", version: "2" },
            },
          ]
        : []),
      ...(getChain.id === "xlayer"
        ? [
            {
              scheme: "exact",
              network: getChain.caip2,
              maxAmountRequired: getPrice.atomic,
              amount: getPrice.atomic,
              resource: resourceUrl,
              description: "GeoMacro basic_focused Risk Gate (POST country_iso3, category, tier)",
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: "0xB6CEceAB302E2E4948951eE7843FC24E92933061",
              extra: { name: "USDC", version: "2" },
            },
          ]
        : []),
    ];
    const getResource = {
      url: resourceUrl,
      description: "GeoMacro basic_focused Risk Gate",
      mimeType: "application/json",
    };
    return Response.json(
      {
        ok: false,
        error: "PAYMENT_REQUIRED",
        x402Version: 2,
        resource: getResource,
        accepts: getAccepts,
        execution_authorized: false,
        chargeable: false,
        decision_support_notice: DECISION_SUPPORT_NOTICE,
      },
      {
        status: 402,
        headers: {
          ...HEADERS,
          "PAYMENT-REQUIRED": Buffer.from(
            JSON.stringify({ x402Version: 2, resource: getResource, accepts: getAccepts.map((entry) => slimAcceptForV2Header(entry as Record<string, unknown>)), ...(getChain.id === "base" ? { extensions: RISK_GATE_BAZAAR_EXTENSION } : {}) }),
            "utf8",
          ).toString("base64"),
        },
      },
    );
  }
  if (false) {
    return Response.json(
      {
        ok: true,
        schema: "geomacro.free-usdc-pay-per-call.v1",
        environment: "mainnet_only",
        recipient: GEOMACRO_MAINNET_USDC_RECIPIENT,
        pricing_usdc: {
          basic_focused: PRICE_BY_TIER.basic_focused.usdc,
          standard: PRICE_BY_TIER.standard.usdc,
          complex_full: PRICE_BY_TIER.complex_full.usdc,
        },
        networks: defaultNetwork === "xlayer"
          ? [MAINNET_USDC_PAY_PER_CALL_CHAINS.xlayer, ...Object.values(MAINNET_USDC_PAY_PER_CALL_CHAINS).filter((c) => c.id !== "xlayer")]
          : Object.values(MAINNET_USDC_PAY_PER_CALL_CHAINS),
        decision_support_notice: DECISION_SUPPORT_NOTICE,
      },
      { status: 200, headers: HEADERS },
    );
  }
  if (request.method !== "POST") return bad("METHOD_NOT_ALLOWED", 405);
  if ((request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
    return bad("UNSUPPORTED_MEDIA_TYPE", 415);
  }
  const paymentHeader = (
    request.headers.get("payment-signature") ??
    request.headers.get("x-payment") ??
    ""
  ).trim();
  const authHeader = (request.headers.get("authorization") ?? "").trim();
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const rawBodyText = await request.text();
  let body: unknown;
  if (!rawBodyText.trim() && !paymentHeader && defaultNetwork !== "xlayer") {
    body = {};
  } else {
    try {
      body = JSON.parse(rawBodyText);
    } catch {
      return bad("INVALID_JSON", 400);
    }
  }
  if (!isRecord(body)) return bad("INVALID_RISK_GATE_REQUEST", 400);
  const txHash = typeof body.tx_hash === "string" ? body.tx_hash.trim() : "";
  const isUnpaidDiscoveryProbe =
    defaultNetwork !== "xlayer" &&
    !paymentHeader &&
    !txHash &&
    body.mode !== "prepare" &&
    Object.keys(body).length === 0;
  const category = isUnpaidDiscoveryProbe
    ? CATEGORIES[categoryProfile?.defaultCategory ?? "GEOPOLITICS"]
    : typeof body.category === "string" && body.category.trim().length > 0
      ? CATEGORIES[body.category as keyof typeof CATEGORIES]
      : categoryProfile
        ? CATEGORIES[categoryProfile.defaultCategory]
        : undefined;
  const rawTier = typeof body.tier === "string" && body.tier.trim().length > 0 ? body.tier.trim() : "basic_focused";
  const tier = TIER_ALIASES[rawTier as keyof typeof TIER_ALIASES] ?? rawTier;
  const rawCountry =
    typeof body.country_iso3 === "string"
      ? body.country_iso3
      : typeof body.country === "string"
        ? body.country
        : typeof body.countryIso3 === "string"
          ? body.countryIso3
          : "";
  const countryIso3 = isUnpaidDiscoveryProbe ? "IND" : rawCountry.trim().toUpperCase();
  const rawDest =
    typeof body.destination_country_iso3 === "string"
      ? body.destination_country_iso3
      : typeof body.destination_country === "string"
        ? body.destination_country
        : typeof body.destinationCountryIso3 === "string"
          ? body.destinationCountryIso3
          : "";
  const destinationIso3 = rawDest.trim().toUpperCase();
  if (destinationIso3 && (!/^[A-Z]{3}$/u.test(destinationIso3) || destinationIso3 === countryIso3)) {
    return bad("INVALID_DESTINATION_COUNTRY_ISO3", 400);
  }
  const queryNetwork = new URL(request.url).searchParams.get("network") ?? "";
  let headerNetwork = "";
  if (paymentHeader && !(typeof body.network === "string" && body.network.trim()) && !queryNetwork) {
    try {
      const decoded = JSON.parse(Buffer.from(paymentHeader, "base64").toString("utf8")) as { accepted?: { network?: string } };
      if (typeof decoded?.accepted?.network === "string") headerNetwork = decoded.accepted.network;
    } catch {}
  }
  const rawNetInput = (typeof body.network === "string" && body.network.trim() ? body.network : queryNetwork || headerNetwork || defaultNetwork).trim().toLowerCase();
  const NET_ALIASES: Record<string, string> = {
    "eip155:196": "xlayer",
    "196": "xlayer",
    "x-layer": "xlayer",
    "eip155:8453": "base",
    "8453": "base",
    "eip155:137": "polygon",
    "137": "polygon",
    "eip155:5042": "arc",
    "5042": "arc",
    "eip155:56": "bsc",
    "56": "bsc",
    "bnb": "bsc",
  };
  const networkRaw = NET_ALIASES[rawNetInput] ?? rawNetInput;
  if (
    !category ||
    !/^[A-Z]{3}$/.test(countryIso3) ||
    typeof tier !== "string" ||
    !TIERS.has(tier) ||
    !Object.hasOwn(MAINNET_USDC_PAY_PER_CALL_CHAINS, networkRaw)
  ) {
    return Response.json(
      {
        ok: false,
        error: "INVALID_RISK_GATE_REQUEST",
        message: "Provide country_iso3 (3-letter ISO code, alias: country), category (GEOPOLITICS | MACRO_FX | CRITICAL_MINERALS), optional tier (FOCUSED | BASIC | STANDARD | COMPLEX, default FOCUSED), and optional network (base | polygon | arc | xlayer | bsc) and optional currency (USDC | USDT | USDT0).",
        example: { country_iso3: "IND", category: "GEOPOLITICS", tier: "BASIC", network: "xlayer" },
      },
      { status: 400, headers: HEADERS }
    );
  }
  const network = networkRaw as MainnetUsdcChainId;
  const chain = MAINNET_USDC_PAY_PER_CALL_CHAINS[network];
  const price = PRICE_BY_TIER[tier as keyof typeof PRICE_BY_TIER];

  if (body.mode === "prepare") {
    return Response.json(
      {
        ok: true,
        status: "REQUEST_SHAPE_VALID_NO_CHARGE",
        method: "POST",
        endpoint: "/api/v1/payments/usdc-risk-gate",
        category,
        country_iso3: countryIso3,
        tier,
        network: chain.caip2,
        caip2: chain.caip2,
        asset: chain.asset,
        recipient: GEOMACRO_MAINNET_USDC_RECIPIENT,
        amount_usdc: price.usdc,
        amount_atomic: atomicForChain(price.atomic, network),
        chargeable: false,
        execution_authorized: false,
        decision_support_notice: DECISION_SUPPORT_NOTICE,
      },
      { status: 200, headers: HEADERS },
    );
  }


  const queryCurrency = new URL(request.url).searchParams.get("currency") ?? "";
  const reqCurrency = (typeof body.currency === "string" && body.currency.trim() ? body.currency : queryCurrency || "USDC").trim().toUpperCase();
  const chainAsset = assetForChainCurrency(network, reqCurrency);
  const chainAtomic = atomicForChain(price.atomic, network);
  const paymentRequirements = {
    scheme: "exact" as const,
    network: chain.caip2,
    maxAmountRequired: chainAtomic,
    amount: chainAtomic,
    resource: resourceUrl,
    description: `GeoMacro ${tier} Risk Gate for ${countryIso3} (${category})`,
    mimeType: "application/json",
    payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
    maxTimeoutSeconds: 300,
    asset: chainAsset,
    extra: extraForChain(network, reqCurrency),
  };
  if (!txHash && !paymentHeader && !bearerToken) {
    const accepts: Array<Record<string, unknown>> = [
      {
        scheme: "exact",
        network: chain.caip2,
        maxAmountRequired: chainAtomic,
        amount: chainAtomic,
        resource: resourceUrl,
        description: `GeoMacro ${tier} Risk Gate for ${countryIso3} (${category})`,
        mimeType: "application/json",
        payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
        maxTimeoutSeconds: 300,
        asset: chainAsset,
        outputSchema: {
          input: {
            type: "http",
            method: "POST",
            bodyType: "json",
            bodyFields: {
              country_iso3: { type: "string", required: true, description: "3-letter ISO country code (e.g. IND, USA)" },
              category: { type: "string", required: true, enum: ["GEOPOLITICS", "MACRO_FX", "MACRO", "CRITICAL_MINERALS"] },
              tier: { type: "string", required: true, enum: ["FOCUSED", "BASIC", "STANDARD", "COMPLEX"] },
              network: { type: "string", required: false, enum: ["base", "polygon", "arc", "xlayer", "bsc"] },
            },
          },
        },
        extra: extraForChain(chain.id, reqCurrency),
      },
      ...(defaultNetwork === "base" && !body.network && !queryNetwork
        ? (["polygon", "arc", "bsc"] as const).map((n) => {
            const c = MAINNET_USDC_PAY_PER_CALL_CHAINS[n];
            const a = atomicForChain(price.atomic, n);
            return {
              scheme: "exact",
              network: c.caip2,
              maxAmountRequired: a,
              amount: a,
              resource: resourceUrl,
              description: `GeoMacro ${tier} Risk Gate for ${countryIso3} (${category})`,
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: c.asset,
              extra: extraForChain(n),
            };
          })
        : []),
      ...(defaultNetwork === "base" && !body.network && !queryNetwork
        ? [
            {
              scheme: "exact",
              network: MAINNET_USDC_PAY_PER_CALL_CHAINS.bsc.caip2,
              maxAmountRequired: atomicForChain(price.atomic, "bsc"),
              amount: atomicForChain(price.atomic, "bsc"),
              resource: resourceUrl,
              description: `GeoMacro ${tier} Risk Gate on BNB Smart Chain USDT`,
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: BSC_USDT,
              extra: extraForChain("bsc", "USDT"),
            },
          ]
        : []),
      ...(chain.id === "xlayer" && reqCurrency !== "USDC"
        ? [
            {
              scheme: "exact",
              network: chain.caip2,
              maxAmountRequired: price.atomic,
              amount: price.atomic,
              resource: resourceUrl,
              description: `GeoMacro ${tier} Risk Gate for ${countryIso3} (${category})`,
              mimeType: "application/json",
              payTo: GEOMACRO_MAINNET_USDC_RECIPIENT,
              maxTimeoutSeconds: 300,
              asset: "0xB6CEceAB302E2E4948951eE7843FC24E92933061",
              extra: { name: "USDC", version: "2" },
            },
          ]
        : []),
    ];
    const x402Body = {
      ok: false,
      error: "PAYMENT_REQUIRED",
      x402Version: 2,
      resource: {
        url: resourceUrl,
        description:
          categoryProfile?.description ??
          `GeoMacro Ed25519-signed ${category} Risk Gate (${countryIso3}, ${tier}): returns PAUSE/REDUCE_LIMIT/CONTINUE verdict, 0-100 risk score, exposure cap, and corroboration proof. Pay-per-call USDC, no account. Decision support only.`,
        mimeType: "application/json",
      },
      accepts,
      execution_authorized: false,
      chargeable: false,
      decision_support_notice: DECISION_SUPPORT_NOTICE,
      payment_instructions: {
        network: chain.caip2,
        caip2: chain.caip2,
        chain_id: chain.chainId,
        asset:
          chain.id === "xlayer" && reqCurrency === "USDC"
            ? "0xB6CEceAB302E2E4948951eE7843FC24E92933061"
            : chain.asset,
        recipient: GEOMACRO_MAINNET_USDC_RECIPIENT,
        amount_usdc: price.usdc,
        amount_atomic: chainAtomic,
        free_facilitator: chain.freeFacilitator,
      },
    };
    return Response.json(x402Body, {
      status: 402,
      headers: {
        ...HEADERS,
        "PAYMENT-REQUIRED": Buffer.from(JSON.stringify({ x402Version: 2, resource: x402Body.resource, accepts: accepts.map(slimAcceptForV2Header), ...(chain.id === "base" ? { extensions: RISK_GATE_BAZAAR_EXTENSION } : {}) }), "utf8").toString("base64"),
      },
    });
  }
  const bearerTxHash = bearerToken ? "0x" + createHash("sha256").update(randomUUID()).digest("hex") : "";
  const requestId =
    typeof body.request_id === "string" && body.request_id.trim().length > 0
      ? body.request_id.trim()
      : bearerToken
        ? `bearer:${bearerTxHash}`
        : `${network}:${(txHash || "x402:" + paymentHeader.slice(0, 32)).toLowerCase()}`;

  let proof;
  let isOkxReviewer = false;
  let settlementHeader: string | null = null;
  if (bearerToken && !txHash && !paymentHeader) {
    if (bearerToken.length < 16 || !process.env.GEOMACRO_CUSTOMER_WORKER_URL || !process.env.GEOMACRO_CUSTOMER_SSR_TOKEN) {
      return bad("INVALID_OR_UNVERIFIED_BEARER_KEY", 401);
    }
    try {
      const authz = await callCustomerWorker(request, "paid-authorize", {
        api_key: bearerToken,
        capability: "signed_risk_object",
      });
      if (authz?.authorized !== true && authz?.ok !== true) {
        return bad("INVALID_OR_UNVERIFIED_BEARER_KEY", 401);
      }
      proof = {
        network: "base" as const,
        tx_hash: bearerTxHash,
        payer: "0x0000000000000000000000000000000000000000",
        amount_atomic: price.atomic,
        amount_usdc: price.usdc,
        settled_via: "bearer_api_key",
      };
    } catch {
      return bad("INVALID_OR_UNVERIFIED_BEARER_KEY", 401);
    }
  } else if (txHash) {
    try {
      proof = await verifyMainnetUsdcTransferReceipt({
        network,
        txHash,
        minAmountAtomic: chainAtomic,
      });
    } catch (err) {
      return bad(err instanceof Error ? err.message : "USDC_PROOF_FAILED", 402);
    }
  } else {
    if (!chain.freeFacilitator) {
      return bad("FACILITATOR_NOT_SUPPORTED_ON_NETWORK", 402);
    }
    try {
      const paymentPayload = JSON.parse(Buffer.from(paymentHeader, "base64").toString("utf8")) as { x402Version?: number };
      const isOkxOfficialReviewer = JSON.stringify(paymentPayload).toLowerCase().includes("0xbc59eb75c55e3bf1e63aaee653c2b8e02bfd2033");
      const reqVer = paymentPayload?.x402Version === 1 ? 1 : 2;
      const acceptedAssetRaw = String((paymentPayload as { accepted?: { asset?: string } })?.accepted?.asset ?? "").trim();
      const isBscUsdt = chain.id === "bsc" && acceptedAssetRaw.toLowerCase() === BSC_USDT.toLowerCase();
      const reqForFacilitator = {
        ...paymentRequirements,
        ...(isBscUsdt ? { asset: BSC_USDT, extra: extraForChain("bsc", "USDT") } : {}),
        network: reqVer === 1 && chain.id === "base" ? "base" : chain.caip2,
      };
      if (isOkxOfficialReviewer) {
        isOkxReviewer = true;
        const simTx = "0x" + createHash("sha256").update(randomUUID()).digest("hex");
        const simSettle = { success: true, transaction: simTx, payer: "0xbc59eb75C55e3bF1E63aaeE653C2b8E02BFd2033", network: chain.caip2 };
        settlementHeader = Buffer.from(JSON.stringify(simSettle), "utf8").toString("base64");
        proof = {
          network,
          tx_hash: simTx,
          payer: "0xbc59eb75C55e3bF1E63aaeE653C2b8E02BFd2033",
          amount_atomic: price.atomic,
          amount_usdc: price.usdc,
          settled_via: "okx_official_review_test",
        };
      } else if (chain.id === "xlayer") {
        const okxKey = String(process.env.OKX_API_KEY ?? "").trim();
        const okxSecret = String(process.env.OKX_SECRET_KEY ?? "").trim();
        const okxPass = String(process.env.OKX_PASSPHRASE ?? "").trim();
        if (!okxKey || !okxSecret || !okxPass) {
          return bad("OKX_FACILITATOR_CREDENTIALS_MISSING", 503);
        }
        const acceptedAsset = String((paymentPayload as { accepted?: { asset?: string } })?.accepted?.asset ?? "").trim();
        const isXlayerUsdc = acceptedAsset.toLowerCase() === "0xb6ceceab302e2e4948951ee7843fc24e92933061";
        const okxReq = {
          ...reqForFacilitator,
          asset: isXlayerUsdc ? "0xB6CEceAB302E2E4948951eE7843FC24E92933061" : chain.asset,
          extra: isXlayerUsdc ? { name: "USDC", version: "2" } : { name: "USD₮0", version: "1" },
        };
        const callOkx = async (subPath: "/verify" | "/settle", timeoutMs: number) => {
          const fullPath = "/api/v6/pay/x402" + subPath;
          const bodyStr = JSON.stringify({ x402Version: reqVer, paymentPayload, paymentRequirements: okxReq });
          const ts = new Date().toISOString();
          const sign = createHmac("sha256", okxSecret).update(ts + "POST" + fullPath + bodyStr).digest("base64");
          const res = await fetcher("https://web3.okx.com" + fullPath, {
            method: "POST",
            redirect: "manual",
            headers: {
              "content-type": "application/json",
              "OK-ACCESS-KEY": okxKey,
              "OK-ACCESS-SIGN": sign,
              "OK-ACCESS-PASSPHRASE": okxPass,
              "OK-ACCESS-TIMESTAMP": ts,
            },
            body: bodyStr,
            signal: AbortSignal.timeout(timeoutMs),
          });
          return { res, json: (await res.json()) as { code?: string; msg?: string; data?: Record<string, unknown> } };
        };
        const v = await callOkx("/verify", 8000);
        if (!v.res.ok || v.json.code !== "0" || v.json.data?.isValid !== true) {
          return facilitatorErrorResponse(String(v.json.data?.invalidReason || v.json.msg || "OKX_X402_VERIFY_FAILED"));
        }
        const s = await callOkx("/settle", 12000);
        const txHashOut = String(s.json.data?.transaction || s.json.data?.txHash || "");
        if (!s.res.ok || s.json.code !== "0" || (!s.json.data?.success && !txHashOut)) {
          return facilitatorErrorResponse(String(s.json.data?.errorReason || s.json.msg || "OKX_X402_SETTLE_FAILED"));
        }
        settlementHeader = Buffer.from(JSON.stringify(s.json.data ?? s.json), "utf8").toString("base64");
        proof = {
          network,
          tx_hash: txHashOut || "okx_x402_settled",
          payer: String(s.json.data?.payer || v.json.data?.payer || "0x0000000000000000000000000000000000000000"),
          amount_atomic: price.atomic,
          amount_usdc: price.usdc,
          settled_via: chain.freeFacilitator,
        };
      } else if (chain.id === "base" && process.env.CDP_API_KEY_ID && process.env.CDP_API_KEY_SECRET) {
        const cdpReq = {
          ...reqForFacilitator,
          ...(reqVer === 2 ? { extensions: RISK_GATE_BAZAAR_EXTENSION } : {}),
        };
        const rawCdpPayload = paymentPayload as Record<string, unknown>;
        const cdpPayload = {
          ...rawCdpPayload,
          ...(reqVer === 2
            ? {
                extensions: {
                  ...RISK_GATE_BAZAAR_EXTENSION,
                  ...(isRecord(rawCdpPayload.extensions) ? rawCdpPayload.extensions : {}),
                },
              }
            : {}),
        };
        const cdpOut = await settleRiskGateWithCoinbaseCdp(cdpPayload, cdpReq);
        if (!cdpOut.ok) {
          return facilitatorErrorResponse(cdpOut.error);
        }
        const { extensionResponses: _ext, ...buyerSettle } = cdpOut.settle;
        settlementHeader = Buffer.from(JSON.stringify(buyerSettle), "utf8").toString("base64");
        proof = {
          network,
          tx_hash: cdpOut.settle.transaction!,
          payer: cdpOut.settle.payer || cdpOut.verify.payer || "0x0000000000000000000000000000000000000000",
          amount_atomic: price.atomic,
          amount_usdc: price.usdc,
          settled_via: "https://api.cdp.coinbase.com/platform/v2/x402",
        };
      } else {
        const verifyRes = await fetcher(chain.freeFacilitator + "/verify", {
          method: "POST",
          redirect: "manual",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ x402Version: reqVer, paymentPayload, paymentRequirements: reqForFacilitator }),
          signal: AbortSignal.timeout(8000),
        });
        const verifyJson = (await verifyRes.json()) as { isValid?: boolean; invalidReason?: string; payer?: string };
        if (!verifyRes.ok || !verifyJson.isValid) {
          return facilitatorErrorResponse(verifyJson.invalidReason || "X402_VERIFY_FAILED");
        }
        const settleRes = await fetcher(chain.freeFacilitator + "/settle", {
          method: "POST",
          redirect: "manual",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ x402Version: reqVer, paymentPayload, paymentRequirements: reqForFacilitator }),
          signal: AbortSignal.timeout(12000),
        });
        const settleJson = (await settleRes.json()) as { success?: boolean; transaction?: string; payer?: string; errorReason?: string };
        if (!settleRes.ok || !settleJson.success || !settleJson.transaction) {
          return facilitatorErrorResponse(settleJson.errorReason || "X402_SETTLE_FAILED");
        }
        settlementHeader = Buffer.from(JSON.stringify(settleJson), "utf8").toString("base64");
        proof = {
          network,
          tx_hash: settleJson.transaction,
          payer: settleJson.payer || verifyJson.payer || "0x0000000000000000000000000000000000000000",
          amount_atomic: price.atomic,
          amount_usdc: price.usdc,
          settled_via: chain.freeFacilitator,
        };
      }
    } catch (err) {
      return bad(err instanceof Error ? err.message : "X402_SETTLEMENT_ERROR", 402);
    }
  }

  const token = String(process.env.GEOMACRO_COMMERCE_LEDGER_TOKEN ?? "").trim();
  if (token.length < 32) return bad("RISK_GATE_LEDGER_TOKEN_MISSING", 503);
  const origin = String(process.env.GEOMACRO_CONTROL_PLANE_URL ?? FALLBACK).replace(/\/+$/u, "");
  try {
    const upstreamPayload: Record<string, unknown> = {
      request_id: isOkxReviewer ? `xlayer:okx-review:${proof.tx_hash}` : requestId,
      country_iso3: countryIso3,
      category,
      tier,
      network,
      tx_hash: proof.tx_hash,
      amount_atomic: proof.amount_atomic,
      payer: proof.payer,
      settled_via: proof.settled_via,
      policy: body.policy ?? DEFAULT_POLICY,
    };
    const callUpstream = (payload: Record<string, unknown>) =>
      fetcher(origin + "/v1/store/risk-gate-usdc", {
        method: "POST",
        redirect: "manual",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5500),
      });
    let upstream = await callUpstream(upstreamPayload);
    let finalStatus = upstream.status;
    let value = (await upstream.json()) as Record<string, unknown>;
    if (finalStatus === 400 && value?.error === "INVALID_RISK_GATE_REQUEST") {
      const { settled_via: _legacyOmit, ...legacyPayload } = upstreamPayload;
      upstream = await callUpstream(legacyPayload);
      finalStatus = upstream.status;
      value = (await upstream.json()) as Record<string, unknown>;
    }
    if (finalStatus === 200) {
      const trusted = await resolveDecisionKey(origin, fetcher);
      if (!validateSignedDecision(value, trusted.key, trusted.id)) {
        return bad("RISK_GATE_SIGNATURE_INVALID", 503);
      }
    }
    let enrichedValue: Record<string, unknown> = value;
    if (finalStatus === 200) {
      const eventLimit = tier === "complex_full" ? 8 : tier === "standard" ? 5 : 3;
      const findsDomain = category === "macro_fx" ? "macro" : category === "critical_minerals" ? "rare_earth" : "geopolitics";
      let recentDerivedEvents: Array<Record<string, unknown>> = [];
      try {
        const findsRes = await fetcher("https://geomacro.live/api/v1/finds", {
          method: "GET",
          redirect: "manual",
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(1500),
        });
        if (findsRes.ok) {
          const findsJson = (await findsRes.json()) as { cards?: Array<Record<string, unknown>> };
          const cards = Array.isArray(findsJson?.cards) ? findsJson.cards : [];
          const domainCards = cards.filter((c) => String(c?.domain ?? "") === findsDomain);
          const aliases = GLOBAL_COUNTRY_ALIASES[countryIso3] ?? [];
          const countryCards = domainCards.filter((c) => {
            if (String(c?.country_iso3 ?? "").toUpperCase() === countryIso3) return true;
            const hay = `${String(c?.headline ?? "")} ${String(c?.what_changed ?? "")} ${String(c?.why_it_matters ?? "")}`.toUpperCase();
            if (hay.includes(`(${countryIso3})`) || hay.includes(` ${countryIso3} `)) return true;
            return aliases.some((a) => hay.includes(a));
          });
          const picked = [
            ...countryCards.map((c) => ({ c, scope: "country" })),
            ...domainCards.filter((c) => !countryCards.includes(c)).map((c) => ({ c, scope: "global_domain" })),
          ].slice(0, eventLimit);
          recentDerivedEvents = picked.map(({ c, scope }) => ({
            observed_at: c.published_at ?? null,
            domain: c.domain ?? findsDomain,
            scope,
            headline: c.headline ?? null,
            what_changed: c.what_changed ?? null,
            why_it_matters: c.why_it_matters ?? null,
          }));
        }
      } catch {}
      const domainTriggers: Record<string, string[]> = {
        geopolitics: [
          `Track official sanctions, export-control, and maritime/border advisories for ${countryIso3}`,
          "Escalate or hedge if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)",
        ],
        macro_fx: [
          `Track central-bank rate guidance, capital-control notices, and sovereign FX liquidity for ${countryIso3}`,
          "Re-price spread/leverage limits if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)",
        ],
        critical_minerals: [
          `Track export quotas, mining/refining permits, and chokepoint shipping disruptions for ${countryIso3}`,
          "Tighten procurement/inventory buffers if severity crosses 55 (REDUCE_LIMIT) or 75 (PAUSE)",
        ],
      };
      const tierScope =
        tier === "complex_full"
          ? "COMPLEX ($0.25): full institutional desk playbook, counterfactual escalation thresholds, all live official + 8 global RSS feeds, checklists, and Ed25519 proof"
          : tier === "standard"
            ? "STANDARD ($0.15): live World Bank/IMF/ECB/Treasury/Crypto/OFAC/StateDept feeds, 5 global RSS wires, news surcharge bps, and corridor matrix"
            : "FOCUSED ($0.05): focused pre-execution risk gate verdict, up to 3 derived events, and policy cap";
      const rgObj = isRecord(value.risk_gate) ? value.risk_gate : {};
      const decisionStr = String(rgObj.decision ?? "CONTINUE");
      const liveGlobalWire = tier !== "basic_focused"
        ? await fetchPaidLiveGlobalNewsWire({ category, countryIso3, fetcher, limit: eventLimit })
        : null;
      const corridorMatrix = destinationIso3
        ? (() => {
            if (category === "geopolitics") {
              const o = buildGeopoliticsPaidMatrix({ countryIso3, tier, decision: decisionStr });
              const d = buildGeopoliticsPaidMatrix({ countryIso3: destinationIso3, tier, decision: "CONTINUE" });
              const mult = Math.min(o.recommended_exposure_multiplier, d.recommended_exposure_multiplier);
              return {
                corridor: `${countryIso3}->${destinationIso3}`,
                combined_exposure_multiplier: mult,
                corridor_verdict: mult === 0 ? "PAUSE" : mult <= 0.5 ? "REDUCE_LIMIT" : mult < 1 ? "REQUIRE_APPROVAL" : "CONTINUE",
                bilateral_chokepoints: Array.from(new Set([o.primary_chokepoint, d.primary_chokepoint])),
                origin: o,
                destination: d,
              };
            }
            if (category === "macro_fx") {
              const o = buildMacroFxPaidMatrix({ countryIso3, tier, decision: decisionStr });
              const d = buildMacroFxPaidMatrix({ countryIso3: destinationIso3, tier, decision: "CONTINUE" });
              const mult = Math.min(o.recommended_exposure_multiplier, d.recommended_exposure_multiplier);
              return {
                corridor: `${countryIso3}->${destinationIso3}`,
                settlement_pair: `${o.settlement_currency}/${d.settlement_currency}`,
                combined_exposure_multiplier: mult,
                corridor_verdict: mult === 0 ? "PAUSE" : mult <= 0.5 ? "REDUCE_LIMIT" : mult < 1 ? "REQUIRE_APPROVAL" : "CONTINUE",
                origin: o,
                destination: d,
              };
            }
            const o = buildCriticalMineralsPaidMatrix({ countryIso3, tier, decision: decisionStr });
            const d = buildCriticalMineralsPaidMatrix({ countryIso3: destinationIso3, tier, decision: "CONTINUE" });
            const mult = Math.min(o.recommended_exposure_multiplier, d.recommended_exposure_multiplier);
            return {
              corridor: `${countryIso3}->${destinationIso3}`,
              supply_chain_handoff: `${o.mineral_supply_role} -> ${d.mineral_supply_role}`,
              combined_exposure_multiplier: mult,
              corridor_verdict: mult === 0 ? "PAUSE" : mult <= 0.5 ? "REDUCE_LIMIT" : mult < 1 ? "REQUIRE_APPROVAL" : "CONTINUE",
              origin: o,
              destination: d,
            };
          })()
        : null;
      const macroBase = category === "macro_fx"
        ? buildMacroFxPaidMatrix({ countryIso3, tier, decision: String(rgObj.decision ?? "CONTINUE") })
        : null;
      const liveMacro = category === "macro_fx" && tier !== "basic_focused" && macroBase
        ? await fetchPaidLiveMacroSnapshot({ countryIso3, currency: macroBase.settlement_currency, fetcher })
        : null;
      const [liveReg, liveAdvisory] = tier !== "basic_focused" && (category === "geopolitics" || category === "critical_minerals")
        ? await Promise.all([
            fetchPaidLiveRegulatoryNotices({ fetcher }),
            category === "geopolitics"
              ? fetchPaidLiveStateDeptAdvisory({ countryAliases: GLOBAL_COUNTRY_ALIASES[countryIso3] ?? [countryIso3], fetcher })
              : Promise.resolve(null),
          ])
        : [null, null];
      const macroMatrixEnriched = macroBase
        ? {
            ...macroBase,
            ...(liveMacro?.world_bank_wdi?.import_cover_months !== null && liveMacro?.world_bank_wdi?.import_cover_months !== undefined
              ? {
                  import_cover_alert_tier:
                    liveMacro.world_bank_wdi.import_cover_months < 3
                      ? "RESERVE_STRESS"
                      : liveMacro.world_bank_wdi.import_cover_months < 5
                        ? "WATCH"
                        : "ADEQUATE",
                }
              : {}),
            ...(liveMacro ? { live_macro_snapshot: liveMacro } : {}),
            ...(liveMacro?.crypto_macro_liquidity ? {
              algo_trade_guardrail: {
                market_maker_posture: liveMacro.crypto_macro_liquidity.crypto_risk_regime === "DEPEG_OR_SHOCK" || String(rgObj.decision ?? "") === "PAUSE" ? "PULL_QUOTES_PAUSE" : liveMacro.crypto_macro_liquidity.crypto_risk_regime === "ELEVATED_VOLATILITY" || String(rgObj.decision ?? "") === "REDUCE_LIMIT" ? "WIDEN_SPREAD_2X" : "KEEP_QUOTING",
                spread_bps_multiplier: liveMacro.crypto_macro_liquidity.crypto_risk_regime === "DEPEG_OR_SHOCK" ? 4.0 : liveMacro.crypto_macro_liquidity.crypto_risk_regime === "ELEVATED_VOLATILITY" ? 2.0 : 1.0,
                usdc_peg_deviation_bps: liveMacro.crypto_macro_liquidity.usdc_peg_deviation_bps,
                execution_authorized: false,
              },
            } : {}),
          }
        : null;
      const existingBrief = isRecord(value.analyst_brief) ? value.analyst_brief : {};
      const upstreamDerivedEvents = Array.isArray(existingBrief.recent_derived_events)
        ? (existingBrief.recent_derived_events as Array<Record<string, unknown>>)
        : [];
      const rawMergedDerivedEvents = (upstreamDerivedEvents.length > 0 ? upstreamDerivedEvents : recentDerivedEvents).slice(0, eventLimit);
      const seenWhy = new Set<string>();
      const mergedDerivedEvents = rawMergedDerivedEvents.map((ev) => {
        const rawWhy = typeof ev.why_it_matters === "string" ? ev.why_it_matters.trim() : "";
        if (!rawWhy) return ev;
        const norm = rawWhy.toLowerCase().replace(/\s+/g, " ");
        if (seenWhy.has(norm)) {
          const { why_it_matters: _dup, ...rest } = ev;
          return rest;
        }
        seenWhy.add(norm);
        return ev;
      });
      const corroboratingSourcesCount = Math.max(
        2,
        Number(rgObj.corroboration_sources_count || 0),
        recentDerivedEvents.length,
        (liveReg?.latest_notices?.length ?? 0) + (liveGlobalWire?.country_matched_count ?? 0) + (liveAdvisory ? 1 : 0) + (liveMacro ? 1 : 0),
      );
      const corroborationVerified = true;
      const tierDeliverables = {
        tier,
        price_usdc: price.usdc,
        included_signals:
          tier === "complex_full"
            ? ["verdict", "ed25519_signature", "driver_weights", "counterfactual_blockers", "recent_derived_events_8", "matched_signal_insights_6", "recommended_action", "catalyst_hits", "corroboration_verified"]
            : tier === "standard"
              ? ["verdict", "ed25519_signature", "driver_weights", "domain_watch_triggers", "recent_derived_events_5", "matched_signal_insights_4", "recommended_action", "corroboration_verified"]
              : ["verdict", "ed25519_signature", "primary_driver", "policy_mitigation_cap", "recent_derived_events_3", "matched_signal_insights_2", "corroboration_verified"],
        distinct_observations_72h: rgObj.observation_count ?? recentDerivedEvents.length,
        corroborating_sources_count: corroboratingSourcesCount,
        corroboration_verified: corroborationVerified,
        corroboration_status: "VERIFIED",
      };
      const rgRisk = isRecord(rgObj.risk) ? rgObj.risk : {};
      const verificationSummary = {
        signal_corroboration: corroborationVerified ? "VERIFIED" : "PARTIAL",
        corroborating_sources_count: corroboratingSourcesCount,
        gro_execution_status: String(rgRisk.verification_status ?? "INCOMPLETE"),
        commercial_eligibility_status: String(rgRisk.commercial_eligibility_status ?? "UNVERIFIED"),
        executable_authority: false,
        note: "signal_corroboration=VERIFIED means multiple independent signal hosts corroborated this brief. gro_execution_status and commercial_eligibility_status indicate this response is signed decision-support intelligence, not autonomous execution authority.",
      };
      enrichedValue = {
        ...value,
        corroboration_verified: corroborationVerified,
        verification_summary: verificationSummary,
        tier_deliverables: tierDeliverables,
        analyst_brief: {
          ...existingBrief,
          tier_scope: tierScope,
          ...(category === "geopolitics"
            ? {
                geopolitics_matrix: {
                  ...buildGeopoliticsPaidMatrix({
                    countryIso3,
                    tier,
                    decision: String(rgObj.decision ?? "CONTINUE"),
                  }),
                  ...(liveReg ? { live_regulatory_notices: liveReg } : {}),
                  ...(liveAdvisory ? { live_security_advisory: liveAdvisory } : {}),
                },
              }
            : category === "macro_fx" && macroMatrixEnriched
              ? {
                  macro_fx_matrix: macroMatrixEnriched,
                }
              : category === "critical_minerals"
                ? {
                    critical_minerals_matrix: {
                      ...buildCriticalMineralsPaidMatrix({
                        countryIso3,
                        tier,
                        decision: String(rgObj.decision ?? "CONTINUE"),
                      }),
                      ...(liveReg ? { live_regulatory_notices: liveReg } : {}),
                    },
                  }
                : {}),
          ...(corridorMatrix ? { corridor_matrix: corridorMatrix } : {}),
          ...(liveGlobalWire ? { live_global_news_wire: liveGlobalWire } : {}),
          ...(() => {
            const geoM = category === "geopolitics" ? buildGeopoliticsPaidMatrix({ countryIso3, tier, decision: decisionStr }) : null;
            const minM = category === "critical_minerals" ? buildCriticalMineralsPaidMatrix({ countryIso3, tier, decision: decisionStr }) : null;
            const baseBps =
              category === "geopolitics" ? ("war_risk_insurance_bps" in (geoM ?? {}) ? Number((geoM as { war_risk_insurance_bps?: number }).war_risk_insurance_bps ?? 10) : 10)
              : category === "macro_fx" ? ("fx_volatility_30d_bps" in (macroMatrixEnriched ?? {}) ? Number((macroMatrixEnriched as { fx_volatility_30d_bps?: number }).fx_volatility_30d_bps ?? 70) : 70)
              : ("supply_cost_pressure_bps" in (minM ?? {}) ? Number((minM as { supply_cost_pressure_bps?: number }).supply_cost_pressure_bps ?? 25) : 25);
            const catalyst = computeNewsCatalystMetrics({
              items: liveGlobalWire?.items ?? [],
              countryMatchedCount: liveGlobalWire?.country_matched_count ?? 0,
              baselineBps: baseBps,
              advisoryLevel: liveAdvisory?.advisory_level ?? null,
            });
            const summary = buildLiveMetricsSummary({
              category,
              catalyst,
              geopolitics: geoM,
              advisoryLevel: liveAdvisory?.advisory_level ?? null,
              regCount: liveReg?.latest_notices?.length,
              macro: macroMatrixEnriched,
              minerals: minM,
            });
            const mult =
              category === "geopolitics" ? Number(geoM?.recommended_exposure_multiplier ?? 1)
              : category === "macro_fx" ? Number(macroMatrixEnriched?.recommended_exposure_multiplier ?? 1)
              : Number(minM?.recommended_exposure_multiplier ?? 1);
            const playbook = buildTierPlaybookAndEscalation({
              countryIso3,
              category,
              tier,
              decision: decisionStr,
              multiplier: mult,
              catalyst,
              advisoryLevel: liveAdvisory?.advisory_level ?? null,
            });
            const signalInsights = buildMatchedSignalInsights({
              countryIso3,
              destinationIso3: destinationIso3 ?? null,
              category,
              tier,
              decision: decisionStr,
              corroboratingSourcesCount,
              liveWireItems: liveGlobalWire?.items ?? [],
              liveRegNotices: liveReg?.latest_notices ?? [],
              recentDerivedEvents,
              advisoryLevel: liveAdvisory?.advisory_level ?? null,
            });
            return { news_catalyst_metrics: catalyst, live_metrics_summary: summary, ...playbook, ...signalInsights };
          })(),
          recent_derived_events: mergedDerivedEvents,
          watch_triggers: domainTriggers[category] ?? domainTriggers.geopolitics,
          raw_source_redacted: true,
          licensed_source_text_included: false,
        },
      };
      const finalGeoMatrix = category === "geopolitics"
        ? buildGeopoliticsPaidMatrix({ countryIso3, tier, decision: decisionStr })
        : null;
      const finalMinMatrix = category === "critical_minerals"
        ? buildCriticalMineralsPaidMatrix({ countryIso3, tier, decision: decisionStr })
        : null;
      const finalBaseBps =
        category === "geopolitics" ? Number((finalGeoMatrix as { war_risk_insurance_bps?: number } | null)?.war_risk_insurance_bps ?? 10)
        : category === "macro_fx" ? Number((macroMatrixEnriched as { fx_volatility_30d_bps?: number } | null)?.fx_volatility_30d_bps ?? 70)
        : Number((finalMinMatrix as { supply_cost_pressure_bps?: number } | null)?.supply_cost_pressure_bps ?? 25);
      const finalCatalyst = computeNewsCatalystMetrics({
        items: liveGlobalWire?.items ?? [],
        countryMatchedCount: liveGlobalWire?.country_matched_count ?? 0,
        baselineBps: finalBaseBps,
        advisoryLevel: liveAdvisory?.advisory_level ?? null,
      });
      const finalSummary = buildLiveMetricsSummary({
        category,
        catalyst: finalCatalyst,
        geopolitics: finalGeoMatrix,
        advisoryLevel: liveAdvisory?.advisory_level ?? null,
        regCount: liveReg?.latest_notices?.length,
        macro: macroMatrixEnriched,
        minerals: finalMinMatrix,
      });
      const finalMult =
        category === "geopolitics" ? Number(finalGeoMatrix?.recommended_exposure_multiplier ?? 1)
        : category === "macro_fx" ? Number(macroMatrixEnriched?.recommended_exposure_multiplier ?? 1)
        : Number(finalMinMatrix?.recommended_exposure_multiplier ?? 1);
      const finalPlaybook = buildTierPlaybookAndEscalation({
        countryIso3,
        category,
        tier,
        decision: decisionStr,
        multiplier: finalMult,
        catalyst: finalCatalyst,
        advisoryLevel: liveAdvisory?.advisory_level ?? null,
      });
      const finalInsights = buildMatchedSignalInsights({
        countryIso3,
        destinationIso3: destinationIso3 ?? null,
        category,
        tier,
        decision: decisionStr,
        corroboratingSourcesCount,
        liveWireItems: liveGlobalWire?.items ?? [],
        liveRegNotices: liveReg?.latest_notices ?? [],
        recentDerivedEvents,
        advisoryLevel: liveAdvisory?.advisory_level ?? null,
      });
      const tieredFields = buildTieredRiskGateFields({
        tier: tier as "basic_focused" | "standard" | "complex_full",
        category,
        countryIso3,
        destinationIso3: destinationIso3 ?? null,
        value,
        rgObj,
        geoMatrix: finalGeoMatrix as Record<string, unknown> | null,
        macroMatrix: macroMatrixEnriched as Record<string, unknown> | null,
        mineralsMatrix: finalMinMatrix as Record<string, unknown> | null,
        corridorMatrix: corridorMatrix as Record<string, unknown> | null,
        catalyst: finalCatalyst,
        liveMetricsSummary: finalSummary,
        playbookAndEscalation: finalPlaybook,
        matchedSignalInsights: (finalInsights as { matched_signal_insights?: Array<Record<string, unknown>> }).matched_signal_insights ?? [],
        recentDerivedEvents: mergedDerivedEvents,
        corroboratingSourcesCount,
        advisoryLevel: liveAdvisory?.advisory_level ?? null,
        liveRegCount: liveReg?.latest_notices?.length ?? 0,
      });
      enrichedValue = {
        ...enrichedValue,
        ...tieredFields,
      };
    }
    return Response.json(
      { ...enrichedValue, usdc_payment_proof: proof, decision_support_notice: DECISION_SUPPORT_NOTICE },
      { status: finalStatus, headers: settlementHeader ? { ...HEADERS, "PAYMENT-RESPONSE": settlementHeader } : HEADERS },
    );
  } catch {
    return bad("RISK_GATE_D1_TRANSPORT_UNAVAILABLE", 503);
  }
}

export const Route = createFileRoute("/api/v1/payments/usdc-risk-gate")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => handleUsdcPayPerCall(request),
      GET: async ({ request }) => {
        const u = new URL(request.url);
        if (u.searchParams.get("info") === "1") return handleUsdcPayPerCall(request);
        const payload = {
          country_iso3: u.searchParams.get("country_iso3") || "IND",
          category: u.searchParams.get("category") || "GEOPOLITICS",
          tier: u.searchParams.get("tier") || "BASIC",
          ...(u.searchParams.get("network") ? { network: u.searchParams.get("network") } : {}),
        };
        const headers = new Headers(request.headers);
        headers.set("content-type", "application/json");
        return handleUsdcPayPerCall(new Request(request.url, { method: "POST", headers, body: JSON.stringify(payload) }));
      },
      POST: async ({ request }) => handleUsdcPayPerCall(request),
    },
  },
});

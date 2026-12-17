/**
 * Prediction-market MCP tool descriptors and dispatcher for the existing GeoMacro MCP server.
 * - Does not create a second MCP server or payment rail.
 * - Discovery is free ($0.00); intelligence delivery uses canonical x402 v2 USDC pricing.
 * - All tools are non-authorizing (execution_authorized: false).
 */
import {
  buildPolymarketIntelligence,
  POLYMARKET_TIER_PRICING_USDC,
  type CanonicalEngineFetcher,
  type PolymarketTier,
} from "./polymarket-intelligence";
import { lookupPolymarketMarkets } from "./polymarket-market-adapter";

export interface PolymarketMcpToolDescriptor {
  name:
    | "search_prediction_markets"
    | "get_market_intelligence"
    | "get_market_evidence"
    | "check_market_resolution_evidence";
  title: string;
  description: string;
  payment_required: boolean;
  pricing_usdc: Readonly<Record<PolymarketTier, string>> | null;
  x402_rail: "canonical_usdc_v2" | null;
  inputSchema: Record<string, unknown>;
}

export const POLYMARKET_MCP_TOOLS: ReadonlyArray<PolymarketMcpToolDescriptor> = [
  {
    name: "search_prediction_markets",
    title: "Search Prediction Markets",
    description:
      "Free, read-only Polymarket market discovery via Gamma API. Maps markets to GeoMacro category, ISO3 countries, and corridors without using odds as risk scores.",
    payment_required: false,
    pricing_usdc: null,
    x402_rail: null,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        market_id: { type: "string" },
        slug: { type: "string" },
        query: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: "get_market_intelligence",
    title: "Get Market Intelligence",
    description:
      "Returns structured, official-source-backed intelligence and delta cursor for a Polymarket market. Billed via canonical x402 v2 USDC only when sufficient official evidence exists ($0.00 otherwise).",
    payment_required: true,
    pricing_usdc: POLYMARKET_TIER_PRICING_USDC,
    x402_rail: "canonical_usdc_v2",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        market_id: { type: "string" },
        slug: { type: "string" },
        question: { type: "string" },
        tier: { type: "string", enum: ["BASIC", "STANDARD", "COMPLEX"] },
        since_cursor: { type: "string" },
      },
    },
  },
  {
    name: "get_market_evidence",
    title: "Get Market Official Evidence",
    description:
      "Returns official-source evidence items, what changed, and conflicting evidence notes for a mapped prediction market.",
    payment_required: true,
    pricing_usdc: POLYMARKET_TIER_PRICING_USDC,
    x402_rail: "canonical_usdc_v2",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        market_id: { type: "string" },
        slug: { type: "string" },
        question: { type: "string" },
        tier: { type: "string", enum: ["BASIC", "STANDARD", "COMPLEX"] },
      },
    },
  },
  {
    name: "check_market_resolution_evidence",
    title: "Check Market Resolution Evidence",
    description:
      "Checks whether official primary evidence exists for a market's resolution domain, flags conflicts, and returns a non-authorizing readiness summary.",
    payment_required: true,
    pricing_usdc: POLYMARKET_TIER_PRICING_USDC,
    x402_rail: "canonical_usdc_v2",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        market_id: { type: "string" },
        slug: { type: "string" },
        question: { type: "string" },
        since_cursor: { type: "string" },
      },
    },
  },
];

export async function dispatchPolymarketMcpTool(
  name: string,
  args: Record<string, unknown>,
  deps: { fetchImpl?: typeof fetch; engineFetcher: CanonicalEngineFetcher },
) {
  if (name === "search_prediction_markets") {
    const res = await lookupPolymarketMarkets(
      {
        market_id: typeof args.market_id === "string" ? args.market_id : undefined,
        slug: typeof args.slug === "string" ? args.slug : undefined,
        query: typeof args.query === "string" ? args.query : undefined,
        limit: typeof args.limit === "number" ? args.limit : undefined,
      },
      deps.fetchImpl,
    );
    return {
      tool: name,
      chargeable: false,
      quoted_usdc: "0.00",
      execution_authorized: false,
      ...res,
    };
  }

  if (
    name === "get_market_intelligence" ||
    name === "get_market_evidence" ||
    name === "check_market_resolution_evidence"
  ) {
    const tier: PolymarketTier =
      args.tier === "BASIC" || args.tier === "STANDARD" || args.tier === "COMPLEX"
        ? args.tier
        : name === "check_market_resolution_evidence"
          ? "BASIC"
          : "STANDARD";
    const result = await buildPolymarketIntelligence(
      {
        market_id: typeof args.market_id === "string" ? args.market_id : undefined,
        slug: typeof args.slug === "string" ? args.slug : undefined,
        question: typeof args.question === "string" ? args.question : undefined,
        tier,
        include_evidence: true,
        since_cursor: typeof args.since_cursor === "string" ? args.since_cursor : null,
      },
      deps,
    );

    if (!result.ok) {
      return { tool: name, ...result };
    }

    if (name === "get_market_evidence") {
      return {
        tool: name,
        ok: true,
        status: 200,
        official_evidence: result.data.intelligence.official_evidence,
        conflicting_evidence: result.data.intelligence.conflicting_evidence,
        what_changed: result.data.intelligence.what_changed,
        delta: result.data.delta,
        billing: result.data.billing,
        execution_authorized: false,
      };
    }

    if (name === "check_market_resolution_evidence") {
      const count = result.data.intelligence.official_evidence.length;
      const conflicts = result.data.intelligence.conflicting_evidence.length;
      return {
        tool: name,
        ok: true,
        status: 200,
        market_reference: result.data.market_reference,
        resolution_evidence_available: count > 0,
        official_evidence_count: count,
        conflict_detected: conflicts > 0,
        delta: result.data.delta,
        billing: result.data.billing,
        execution_authorized: false,
      };
    }

    return { tool: name, ...result };
  }

  return {
    tool: name,
    ok: false,
    status: 400,
    error: "UNKNOWN_POLYMARKET_MCP_TOOL",
    chargeable: false,
    quoted_usdc: "0.00",
    execution_authorized: false,
  };
}

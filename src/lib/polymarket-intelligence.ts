/**
 * Thin market-specific intelligence adapter for Polymarket.
 * - Reuses PR-2 Gamma discovery/classification and canonical GeoMacro evidence provider.
 * - Never creates a second intelligence engine or invented probability percentages.
 * - Supports monotonic delta cursors so bots avoid paying/acting on unchanged state.
 * - Fails closed with chargeable: false ($0.00) on unmapped markets or insufficient evidence.
 */
import { createHash } from "node:crypto";
import {
  classifyMarketText,
  lookupPolymarketMarkets,
  type GeoMacroCategory,
  type PolymarketMarketReference,
} from "./polymarket-market-adapter";

export type PolymarketTier = "BASIC" | "STANDARD" | "COMPLEX";

export const POLYMARKET_TIER_PRICING_USDC: Readonly<Record<PolymarketTier, string>> = {
  BASIC: "0.05",
  STANDARD: "0.15",
  COMPLEX: "0.25",
};

export interface PolymarketIntelligenceRequest {
  market_id?: string;
  slug?: string;
  question?: string;
  include_evidence?: boolean;
  tier?: PolymarketTier;
  since_cursor?: string | null;
}

export interface CanonicalEvidenceItem {
  id: string;
  source_id: string;
  published_at: string;
  summary: string;
  official: boolean;
  corridor_ids?: string[];
}

export interface CanonicalIntelligenceResult {
  verdict: "CONTINUE" | "REDUCE_LIMIT" | "REQUIRE_APPROVAL" | "PAUSE" | "INSUFFICIENT_EVIDENCE";
  developments: string[];
  evidence: CanonicalEvidenceItem[];
  conflicting_evidence?: string[];
  what_changed?: string[];
  why_it_matters?: string[];
  watch_next?: string[];
  limitations?: string[];
  signature?: string | null;
}

export type CanonicalEngineFetcher = (query: {
  country_iso3: string;
  category: Exclude<GeoMacroCategory, "UNMAPPED">;
  corridors: string[];
  tier: PolymarketTier;
  include_evidence: boolean;
}) => Promise<CanonicalIntelligenceResult>;

export function computeDeltaCursor(parts: {
  category: GeoMacroCategory;
  countries: string[];
  corridors: string[];
  verdict: string;
  evidence: CanonicalEvidenceItem[];
}): string {
  const sig = JSON.stringify({
    c: parts.category,
    co: [...parts.countries].sort(),
    cr: [...parts.corridors].sort(),
    v: parts.verdict,
    e: parts.evidence.map((item) => `${item.id}:${item.source_id}:${item.published_at}`).sort(),
  });
  return "pmv1_" + createHash("sha256").update(sig).digest("hex").slice(0, 24);
}

export async function buildPolymarketIntelligence(
  input: PolymarketIntelligenceRequest,
  deps: {
    fetchImpl?: typeof fetch;
    engineFetcher: CanonicalEngineFetcher;
  },
) {
  const tier: PolymarketTier =
    input.tier === "BASIC" || input.tier === "STANDARD" || input.tier === "COMPLEX"
      ? input.tier
      : "STANDARD";
  const includeEvidence = input.include_evidence !== false;

  let marketRef: PolymarketMarketReference | null = null;
  if (input.market_id?.trim() || input.slug?.trim()) {
    const lookup = await lookupPolymarketMarkets(
      { market_id: input.market_id, slug: input.slug, limit: 1 },
      deps.fetchImpl,
    );
    if (!lookup.ok || lookup.markets.length === 0) {
      return {
        ok: false as const,
        status: 404,
        error: lookup.ok ? "POLYMARKET_MARKET_NOT_FOUND" : lookup.error,
        chargeable: false as const,
        quoted_usdc: "0.00",
        execution_authorized: false as const,
      };
    }
    marketRef = lookup.markets[0];
  } else if (input.question?.trim()) {
    const q = input.question.trim().slice(0, 500);
    const classified = classifyMarketText(q);
    marketRef = {
      market_id: "question_only",
      slug: "",
      question: q,
      active: true,
      closed: false,
      end_date: null,
      resolution_source: null,
      category: classified.category,
      countries: classified.countries,
      corridors: classified.corridors,
      market_price_used_as_risk_score: false,
      raw_market_response_persisted: false,
      execution_authorized: false,
    };
  } else {
    return {
      ok: false as const,
      status: 400,
      error: "POLYMARKET_INPUT_REQUIRED",
      chargeable: false as const,
      quoted_usdc: "0.00",
      execution_authorized: false as const,
    };
  }

  if (marketRef.category === "UNMAPPED" || marketRef.countries.length === 0) {
    return {
      ok: true as const,
      status: 200,
      data: {
        provider: "GeoMacro",
        schema: "geomacro.polymarket-intelligence.v1",
        market_reference: {
          market_id: marketRef.market_id,
          slug: marketRef.slug,
          question: marketRef.question,
          end_date: marketRef.end_date,
          resolution_source: marketRef.resolution_source,
        },
        intelligence: {
          category: marketRef.category,
          countries: marketRef.countries,
          corridors: marketRef.corridors,
          verdict: "INSUFFICIENT_EVIDENCE",
          verified_developments: [],
          official_evidence: [],
          conflicting_evidence: [],
          what_changed: [],
          why_it_matters: [],
          watch_next: [],
        },
        delta: { changed: false, since_cursor: input.since_cursor ?? null, next_cursor: null },
        billing: {
          tier,
          quoted_usdc: "0.00",
          chargeable: false,
          insufficient_evidence_charge_usd: "0.00",
        },
        confidence: {
          level: "EVIDENCE_DEPENDENT",
          limitations: ["MARKET_OUTSIDE_SUPPORTED_DOMAINS_OR_NO_COUNTRY_MATCH"],
        },
        signature: null,
        market_price_used_as_risk_score: false,
        execution_authorized: false,
      },
    };
  }

  const engineResult = await deps.engineFetcher({
    country_iso3: marketRef.countries[0],
    category: marketRef.category,
    corridors: marketRef.corridors,
    tier,
    include_evidence: includeEvidence,
  });

  const officialEvidence = (engineResult.evidence ?? []).filter((e) => e.official === true);
  const hasSufficientEvidence =
    engineResult.verdict !== "INSUFFICIENT_EVIDENCE" && officialEvidence.length > 0;

  const nextCursor = computeDeltaCursor({
    category: marketRef.category,
    countries: marketRef.countries,
    corridors: marketRef.corridors,
    verdict: engineResult.verdict,
    evidence: officialEvidence,
  });
  const changed = !input.since_cursor || input.since_cursor !== nextCursor;

  return {
    ok: true as const,
    status: 200,
    data: {
      provider: "GeoMacro",
      schema: "geomacro.polymarket-intelligence.v1",
      market_reference: {
        market_id: marketRef.market_id,
        slug: marketRef.slug,
        question: marketRef.question,
        end_date: marketRef.end_date,
        resolution_source: marketRef.resolution_source,
      },
      intelligence: {
        category: marketRef.category,
        countries: marketRef.countries,
        corridors: marketRef.corridors,
        verdict: engineResult.verdict,
        verified_developments: engineResult.developments,
        official_evidence: includeEvidence ? officialEvidence : [],
        conflicting_evidence: engineResult.conflicting_evidence ?? [],
        what_changed: engineResult.what_changed ?? [],
        why_it_matters: engineResult.why_it_matters ?? [],
        watch_next: engineResult.watch_next ?? [],
      },
      delta: {
        changed,
        since_cursor: input.since_cursor ?? null,
        next_cursor: nextCursor,
      },
      billing: {
        tier,
        quoted_usdc: hasSufficientEvidence ? POLYMARKET_TIER_PRICING_USDC[tier] : "0.00",
        chargeable: hasSufficientEvidence,
        insufficient_evidence_charge_usd: "0.00",
      },
      confidence: {
        level: "EVIDENCE_DEPENDENT",
        limitations: engineResult.limitations ?? [],
      },
      signature: engineResult.signature ?? null,
      market_price_used_as_risk_score: false,
      execution_authorized: false,
    },
  };
}

/**
 * Stateless Polymarket watchlist delta and adverse-selection Quote-Guard evaluator.
 * - Zero new D1 database, queue, or external notification service.
 * - Suppresses duplicate alerts and charges ($0.00) when delta_cursor is unchanged.
 * - Price-only market moves never trigger chargeable intelligence alerts.
 * - Flags cancel_resting_orders: true when fresh official evidence arrives within max_freshness_seconds.
 */
import {
  buildPolymarketIntelligence,
  type CanonicalEngineFetcher,
  type PolymarketTier,
} from "./polymarket-intelligence";

export interface WatchlistEntry {
  market_id?: string;
  slug?: string;
  question?: string;
  tier?: PolymarketTier;
  last_cursor?: string | null;
  max_freshness_seconds?: number;
}

export interface WatchlistEvaluation {
  market_key: string;
  emit_alert: boolean;
  trigger:
    | "NONE"
    | "NEW_OFFICIAL_EVIDENCE"
    | "MATERIAL_CHANGE"
    | "RESOLUTION_EVIDENCE_UPDATE";
  cancel_resting_orders: boolean;
  freshest_evidence_age_seconds: number | null;
  official_evidence_count: number;
  previous_cursor: string | null;
  next_cursor: string | null;
  chargeable: boolean;
  quoted_usdc: string;
  execution_authorized: false;
}

export async function evaluateWatchlistEntry(
  entry: WatchlistEntry,
  deps: {
    fetchImpl?: typeof fetch;
    engineFetcher: CanonicalEngineFetcher;
    nowMs?: number;
  },
): Promise<WatchlistEvaluation> {
  const nowMs = deps.nowMs ?? Date.now();
  const maxFreshness = Math.min(Math.max(entry.max_freshness_seconds ?? 120, 10), 3600);
  const marketKey = entry.market_id || entry.slug || (entry.question ?? "unknown").slice(0, 80);

  const res = await buildPolymarketIntelligence(
    {
      market_id: entry.market_id,
      slug: entry.slug,
      question: entry.question,
      tier: entry.tier ?? "BASIC",
      include_evidence: true,
      since_cursor: entry.last_cursor ?? null,
    },
    deps,
  );

  if (!res.ok) {
    return {
      market_key: marketKey,
      emit_alert: false,
      trigger: "NONE",
      cancel_resting_orders: false,
      freshest_evidence_age_seconds: null,
      official_evidence_count: 0,
      previous_cursor: entry.last_cursor ?? null,
      next_cursor: entry.last_cursor ?? null,
      chargeable: false,
      quoted_usdc: "0.00",
      execution_authorized: false,
    };
  }

  const evidence = res.data.intelligence.official_evidence;
  const ages = evidence
    .map((e) => Date.parse(e.published_at))
    .filter((ts) => Number.isFinite(ts) && ts <= nowMs)
    .map((ts) => Math.floor((nowMs - ts) / 1000));
  const freshestAge = ages.length > 0 ? Math.min(...ages) : null;

  const changed = res.data.delta.changed;
  const chargeable = changed && res.data.billing.chargeable;

  let trigger: WatchlistEvaluation["trigger"] = "NONE";
  if (changed && evidence.length > 0) {
    if (res.data.intelligence.what_changed.length > 0) trigger = "MATERIAL_CHANGE";
    else if (res.data.market_reference.resolution_source) trigger = "RESOLUTION_EVIDENCE_UPDATE";
    else trigger = "NEW_OFFICIAL_EVIDENCE";
  }

  const cancelRestingOrders =
    changed && evidence.length > 0 && freshestAge !== null && freshestAge <= maxFreshness;

  return {
    market_key: marketKey,
    emit_alert: changed && evidence.length > 0,
    trigger,
    cancel_resting_orders: cancelRestingOrders,
    freshest_evidence_age_seconds: freshestAge,
    official_evidence_count: evidence.length,
    previous_cursor: entry.last_cursor ?? null,
    next_cursor: res.data.delta.next_cursor,
    chargeable,
    quoted_usdc: chargeable ? res.data.billing.quoted_usdc : "0.00",
    execution_authorized: false,
  };
}

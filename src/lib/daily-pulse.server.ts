import { publicFindCardsResponse } from "./public-find-card-feed.server";

export const DAILY_PULSE_SCHEMA = "geomacro.daily_pulse.v1";

const PULSE_HEADERS = {
  "Cache-Control": "public, max-age=120, must-revalidate",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Referrer-Policy": "no-referrer",
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Referrer-Policy": "no-referrer",
};

export type PulseStatus = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

export interface PulseSignal {
  id: string;
  domain: string;
  countries: string[];
  freshness: string;
  published_at: string;
  headline: string;
}

export function classifyPulseStatus(recentCards: any[]): PulseStatus {
  if (recentCards.length === 0) return "GREEN";
  const nearRealtimeDomains = new Set(
    recentCards.filter((c) => c?.freshness === "near_realtime").map((c) => String(c?.domain || "")),
  );
  if (recentCards.length >= 3 || nearRealtimeDomains.size >= 2) return "RED";
  return "YELLOW";
}

function isRecent24h(publishedAt: unknown, nowMs: number): boolean {
  const ts = Date.parse(String(publishedAt ?? ""));
  if (!Number.isFinite(ts) || ts > nowMs) return false;
  return nowMs - ts <= 86_400_000;
}

export function buildDailyPulsePayload(cards: any[], nowMs: number) {
  const safeCards = Array.isArray(cards) ? cards : [];
  const recent = safeCards
    .filter((c) => c && isRecent24h(c.published_at, nowMs))
    .sort((a, b) => Date.parse(String(b.published_at)) - Date.parse(String(a.published_at)));

  const status = classifyPulseStatus(recent);
  const domainCounts = { geopolitics: 0, macro: 0, rare_earth: 0 };
  for (const c of recent) {
    if (c?.domain === "geopolitics") domainCounts.geopolitics += 1;
    else if (c?.domain === "macro") domainCounts.macro += 1;
    else if (c?.domain === "rare_earth") domainCounts.rare_earth += 1;
  }

  const topSignals: PulseSignal[] = recent.slice(0, 3).map((c) => ({
    id: String(c.id || ""),
    domain: String(c.domain || ""),
    countries: Array.isArray(c?.subjects?.countries) ? c.subjects.countries.slice(0, 3) : [],
    freshness: String(c.freshness || "unknown"),
    published_at: String(c.published_at || ""),
    headline: String(c.headline || ""),
  }));

  return {
    schema: DAILY_PULSE_SCHEMA,
    ok: true,
    status,
    generated_at: new Date(nowMs).toISOString(),
    window_hours: 24,
    active_signal_count: recent.length,
    domain_counts: domainCounts,
    top_signals: topSignals,
    paid_risk_gate_recommended: status !== "GREEN",
    chargeable: false,
    execution_authorized: false,
    advisory_note:
      "Observed public-feed signal summary only. Never autonomous execution authorization; use signed Risk Gate for Ed25519-verified corridor and country context.",
    upgrade: {
      risk_gate_endpoint: "https://geomacro.live/api/v1/risk-gate",
      pricing_url: "https://geomacro.live/pricing",
      mcp_package: "geomacro-risk-gate-mcp",
      pricing_usdc: { FOCUSED: 0.05, STANDARD: 0.15, COMPLEX: 0.25, insufficient_evidence: 0 },
      chains: ["base", "polygon", "arc", "xlayer", "bsc"],
    },
  };
}

export async function dailyPulseResponse(
  request: Request,
  fetchCards: (req: Request) => Promise<Response> = publicFindCardsResponse,
  nowMs: number = Date.now(),
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  if ([...params.keys()].length > 0) {
    return Response.json(
      {
        schema: DAILY_PULSE_SCHEMA,
        ok: false,
        status: "UNKNOWN",
        error: "PULSE_QUERY_INVALID",
        chargeable: false,
        execution_authorized: false,
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const internalReq = new Request("https://geomacro.live/api/v1/finds", { method: "GET" });
    const upstream = await fetchCards(internalReq);
    if (!upstream || upstream.status !== 200) {
      return Response.json(
        {
          schema: DAILY_PULSE_SCHEMA,
          ok: false,
          status: "UNKNOWN",
          error: "PULSE_UPSTREAM_UNAVAILABLE",
          chargeable: false,
          execution_authorized: false,
        },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }
    const body = (await upstream.json().catch(() => null)) as any;
    const cards = Array.isArray(body?.cards)
      ? body.cards
      : Array.isArray(body?.items)
        ? body.items
        : Array.isArray(body?.data)
          ? body.data
          : null;
    if (cards === null) {
      return Response.json(
        {
          schema: DAILY_PULSE_SCHEMA,
          ok: false,
          status: "UNKNOWN",
          error: "PULSE_UPSTREAM_INVALID",
          chargeable: false,
          execution_authorized: false,
        },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }
    return Response.json(buildDailyPulsePayload(cards, nowMs), {
      status: 200,
      headers: PULSE_HEADERS,
    });
  } catch {
    return Response.json(
      {
        schema: DAILY_PULSE_SCHEMA,
        ok: false,
        status: "UNKNOWN",
        error: "PULSE_UPSTREAM_ERROR",
        chargeable: false,
        execution_authorized: false,
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

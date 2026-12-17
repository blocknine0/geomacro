/**
 * Read-only, on-demand Polymarket Gamma API discovery adapter.
 * - No scheduled polling and no raw market response persistence.
 * - Prediction prices/odds are never used as GeoMacro risk scores or evidence.
 * - All outputs are non-authorizing (execution_authorized: false).
 */

export type GeoMacroCategory = "GEOPOLITICS" | "MACRO_FX" | "CRITICAL_MINERALS" | "UNMAPPED";

export interface PolymarketMarketReference {
  market_id: string;
  slug: string;
  question: string;
  active: boolean;
  closed: boolean;
  end_date: string | null;
  resolution_source: string | null;
  category: GeoMacroCategory;
  countries: string[];
  corridors: string[];
  market_price_used_as_risk_score: false;
  raw_market_response_persisted: false;
  execution_authorized: false;
}

export interface PolymarketLookupInput {
  market_id?: string;
  slug?: string;
  query?: string;
  limit?: number;
}

const GAMMA_ORIGIN = "https://gamma-api.polymarket.com";
const TIMEOUT_MS = 8000;

const COUNTRY_RULES: ReadonlyArray<[string, RegExp]> = [
  ["USA", /\b(?:united states|u\.s\.|us |usa|federal reserve|fed |fomc|white house|treasury|cbp|trump|biden|senate|congress)\b/i],
  ["CHN", /\b(?:china|chinese|beijing|pboc|ccp|xi jinping|yuan|rmb)\b/i],
  ["IND", /\b(?:india|indian|new delhi|rbi|modi|rupee|inr)\b/i],
  ["RUS", /\b(?:russia|russian|moscow|kremlin|putin|ruble)\b/i],
  ["UKR", /\b(?:ukraine|ukrainian|kyiv|zelensky|zelenskyy)\b/i],
  ["IRN", /\b(?:iran|iranian|tehran|hormuz|khamenei)\b/i],
  ["ISR", /\b(?:israel|israeli|tel aviv|jerusalem|idf)\b/i],
  ["TWN", /\b(?:taiwan|taiwanese|taipei|tsmc)\b/i],
  ["EUR", /\b(?:eurozone|european union|eu |ecb|brussels|euro )\b/i],
  ["GBR", /\b(?:united kingdom|u\.k\.|uk |britain|british|bank of england|boe|london|sterling|gbp)\b/i],
  ["JPN", /\b(?:japan|japanese|tokyo|bank of japan|boj|yen|jpy)\b/i],
  ["AUS", /\b(?:australia|australian|canberra|rba|aud)\b/i],
  ["CAN", /\b(?:canada|canadian|ottawa|bank of canada|boc|cad)\b/i],
  ["ZAF", /\b(?:south africa|sarb|rand|zar)\b/i],
  ["COD", /\b(?:congo|drc|cobalt)\b/i],
  ["CHL", /\b(?:chile|chilean|lithium triangle)\b/i],
];

const CORRIDOR_RULES: ReadonlyArray<[string, RegExp]> = [
  ["strait_of_hormuz", /\b(?:strait of hormuz|hormuz)\b/i],
  ["red_sea", /\b(?:red sea|houthi)\b/i],
  ["bab_el_mandeb", /\b(?:bab el[- ]mandeb|bab-el-mandeb)\b/i],
  ["suez_canal", /\b(?:suez canal|suez)\b/i],
  ["panama_canal", /\b(?:panama canal)\b/i],
  ["taiwan_strait", /\b(?:taiwan strait)\b/i],
  ["south_china_sea", /\b(?:south china sea)\b/i],
  ["strait_of_malacca", /\b(?:strait of malacca|malacca)\b/i],
  ["black_sea_grain_kerch", /\b(?:black sea|kerch)\b/i],
];

const MINERALS_RE = /\b(?:rare earth|critical mineral|lithium|cobalt|nickel|graphite|gallium|germanium|uranium|copper export|mining ban|export control.*mineral|neodymium|dysprosium)\b/i;
const MACRO_FX_RE = /\b(?:interest rate|rate cuts?|rate hikes?|federal reserve|fomc|ecb|boj|boe|rbi|rba|inflation|cpi|gdp|recession|tariffs?|fx |currency|exchange rate|dollar|usd|eur|jpy|bond yield|central bank|default|debt ceiling)\b/i;
const GEOPOLITICS_RE = /\b(?:sanctions?|war|ceasefire|invasion|missiles?|strikes?|blockade|embargo|elections?|president|treaty|nato|un security|taiwan|ukraine|russia|iran|israel|gaza|red sea|hormuz|military|coup|diplomatic)\b/i;

export function classifyMarketText(text: string): {
  category: GeoMacroCategory;
  countries: string[];
  corridors: string[];
} {
  const normalized = String(text ?? "").trim();
  const countries = COUNTRY_RULES.filter(([, re]) => re.test(normalized)).map(([iso3]) => iso3);
  const corridors = CORRIDOR_RULES.filter(([, re]) => re.test(normalized)).map(([id]) => id);

  let category: GeoMacroCategory = "UNMAPPED";
  if (MINERALS_RE.test(normalized)) category = "CRITICAL_MINERALS";
  else if (GEOPOLITICS_RE.test(normalized)) category = "GEOPOLITICS";
  else if (MACRO_FX_RE.test(normalized)) category = "MACRO_FX";

  return {
    category,
    countries: [...new Set(countries)],
    corridors: [...new Set(corridors)],
  };
}

export function normalizeGammaMarket(raw: Record<string, unknown>): PolymarketMarketReference | null {
  const id = typeof raw.id === "string" || typeof raw.id === "number" ? String(raw.id).trim() : "";
  const slug = typeof raw.slug === "string" ? raw.slug.trim() : "";
  const question = typeof raw.question === "string" ? raw.question.trim() : "";
  if (!id || !question) return null;

  const description = typeof raw.description === "string" ? raw.description.slice(0, 1200) : "";
  const mapped = classifyMarketText(`${question} ${description}`);

  return {
    market_id: id,
    slug,
    question,
    active: Boolean(raw.active),
    closed: Boolean(raw.closed),
    end_date: typeof raw.endDate === "string" && raw.endDate.trim() ? raw.endDate.trim() : null,
    resolution_source:
      typeof raw.resolutionSource === "string" && raw.resolutionSource.trim()
        ? raw.resolutionSource.trim()
        : null,
    category: mapped.category,
    countries: mapped.countries,
    corridors: mapped.corridors,
    market_price_used_as_risk_score: false,
    raw_market_response_persisted: false,
    execution_authorized: false,
  };
}

export function buildGammaLookupUrl(input: PolymarketLookupInput): URL {
  const limit = Math.min(Math.max(Number(input.limit ?? 5) || 5, 1), 20);
  if (input.market_id && input.market_id.trim()) {
    const id = input.market_id.trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
      throw new Error("POLYMARKET_INVALID_MARKET_ID");
    }
    const url = new URL(`/markets/${encodeURIComponent(id)}`, GAMMA_ORIGIN);
    return url;
  }
  if (input.slug && input.slug.trim()) {
    const slug = input.slug.trim();
    if (!/^[a-zA-Z0-9_-]{1,200}$/.test(slug)) {
      throw new Error("POLYMARKET_INVALID_SLUG");
    }
    const url = new URL("/markets", GAMMA_ORIGIN);
    url.searchParams.set("slug", slug);
    url.searchParams.set("limit", String(limit));
    return url;
  }
  if (input.query && input.query.trim()) {
    const q = input.query.trim().slice(0, 200);
    const url = new URL("/markets", GAMMA_ORIGIN);
    url.searchParams.set("active", "true");
    url.searchParams.set("closed", "false");
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("search", q);
    return url;
  }
  throw new Error("POLYMARKET_LOOKUP_INPUT_REQUIRED");
}

export async function lookupPolymarketMarkets(
  input: PolymarketLookupInput,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; markets: PolymarketMarketReference[] } | { ok: false; error: string }> {
  let url: URL;
  try {
    url = buildGammaLookupUrl(input);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "POLYMARKET_INVALID_INPUT" };
  }
  if (url.origin !== GAMMA_ORIGIN) {
    return { ok: false, error: "POLYMARKET_ORIGIN_MISMATCH" };
  }

  let res: Response;
  try {
    res = await fetchImpl(url.toString(), {
      method: "GET",
      redirect: "error",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return { ok: false, error: isTimeout ? "POLYMARKET_UPSTREAM_TIMEOUT" : "POLYMARKET_UPSTREAM_UNAVAILABLE" };
  }

  if (!res.ok) {
    return { ok: false, error: `POLYMARKET_UPSTREAM_HTTP_${res.status}` };
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    return { ok: false, error: "POLYMARKET_UPSTREAM_INVALID_JSON" };
  }

  const rows = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? [payload]
      : [];

  const markets = rows
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .map(normalizeGammaMarket)
    .filter((m): m is PolymarketMarketReference => m !== null);

  return { ok: true, markets };
}

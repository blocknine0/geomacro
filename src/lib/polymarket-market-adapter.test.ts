import { describe, expect, it, vi } from "vitest";
import {
  buildGammaLookupUrl,
  classifyMarketText,
  lookupPolymarketMarkets,
  normalizeGammaMarket,
} from "./polymarket-market-adapter";

describe("polymarket market discovery adapter", () => {
  it("classifies geopolitics, macro-fx, and critical minerals with countries and corridors", () => {
    expect(classifyMarketText("Will Iran close the Strait of Hormuz before July?")).toEqual({
      category: "GEOPOLITICS",
      countries: ["IRN"],
      corridors: ["strait_of_hormuz"],
    });
    expect(classifyMarketText("Will the Federal Reserve cut interest rates in Q2?")).toEqual({
      category: "MACRO_FX",
      countries: ["USA"],
      corridors: [],
    });
    expect(classifyMarketText("Will China expand rare earth export controls?")).toEqual({
      category: "CRITICAL_MINERALS",
      countries: ["CHN"],
      corridors: [],
    });
  });

  it("pins Gamma API origin and validates lookup inputs", () => {
    expect(buildGammaLookupUrl({ market_id: "12345" }).toString()).toBe(
      "https://gamma-api.polymarket.com/markets/12345",
    );
    expect(buildGammaLookupUrl({ slug: "fed-rate-cut-2026" }).toString()).toBe(
      "https://gamma-api.polymarket.com/markets?slug=fed-rate-cut-2026&limit=5",
    );
    expect(() => buildGammaLookupUrl({ market_id: "../evil" })).toThrow("POLYMARKET_INVALID_MARKET_ID");
    expect(() => buildGammaLookupUrl({})).toThrow("POLYMARKET_LOOKUP_INPUT_REQUIRED");
  });

  it("normalizes market metadata without persisting prices or authorizing execution", () => {
    const out = normalizeGammaMarket({
      id: "987",
      slug: "us-china-tariffs",
      question: "Will the United States impose new tariffs on China?",
      active: true,
      closed: false,
      endDate: "2026-12-31T00:00:00Z",
      resolutionSource: "https://www.cbp.gov",
      outcomePrices: ["0.62", "0.38"],
    });
    expect(out).not.toBeNull();
    expect(out?.category).toBe("MACRO_FX");
    expect(out?.countries).toEqual(["USA", "CHN"]);
    expect(out?.market_price_used_as_risk_score).toBe(false);
    expect(out?.raw_market_response_persisted).toBe(false);
    expect(out?.execution_authorized).toBe(false);
    expect("outcomePrices" in (out ?? {})).toBe(false);
  });

  it("fetches cleanly via mocked fetch and handles upstream errors", async () => {
    const okFetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            id: "1",
            slug: "rbi-cut",
            question: "Will RBI cut interest rates in India?",
            active: true,
            closed: false,
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const okResult = await lookupPolymarketMarkets({ slug: "rbi-cut" }, okFetch);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.markets[0].countries).toEqual(["IND"]);
      expect(okResult.markets[0].category).toBe("MACRO_FX");
    }

    const errFetch = vi.fn(async () => new Response("rate limited", { status: 429 })) as unknown as typeof fetch;
    const errResult = await lookupPolymarketMarkets({ slug: "rbi-cut" }, errFetch);
    expect(errResult).toEqual({ ok: false, error: "POLYMARKET_UPSTREAM_HTTP_429" });
  });
});

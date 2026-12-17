import { describe, expect, it, vi } from "vitest";
import { POLYMARKET_MCP_TOOLS, dispatchPolymarketMcpTool } from "./polymarket-mcp-tools";
import type { CanonicalEngineFetcher } from "./polymarket-intelligence";

describe("polymarket MCP tool extensions", () => {
  it("exposes 4 tools using existing canonical x402 v2 rail without creating a second server", () => {
    expect(POLYMARKET_MCP_TOOLS.map((t) => t.name)).toEqual([
      "search_prediction_markets",
      "get_market_intelligence",
      "get_market_evidence",
      "check_market_resolution_evidence",
    ]);
    expect(POLYMARKET_MCP_TOOLS[0].payment_required).toBe(false);
    for (const tool of POLYMARKET_MCP_TOOLS.slice(1)) {
      expect(tool.payment_required).toBe(true);
      expect(tool.x402_rail).toBe("canonical_usdc_v2");
      expect(tool.pricing_usdc).toEqual({ BASIC: "0.05", STANDARD: "0.15", COMPLEX: "0.25" });
    }
  });

  it("keeps discovery free and returns resolution readiness on official evidence", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(
        JSON.stringify([{ id: "42", slug: "fed-cut", question: "Will the Federal Reserve cut rates?", active: true, closed: false }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const engineFetcher = vi.fn<CanonicalEngineFetcher>(async () => ({
      verdict: "CONTINUE",
      developments: ["FOMC minutes published"],
      evidence: [
        {
          id: "ev-42",
          source_id: "federal_reserve",
          published_at: "2026-12-17T09:00:00.000Z",
          summary: "Official minutes released.",
          official: true,
        },
      ],
      conflicting_evidence: [],
    }));

    const searchRes = await dispatchPolymarketMcpTool("search_prediction_markets", { slug: "fed-cut" }, { fetchImpl, engineFetcher });
    expect(searchRes.chargeable).toBe(false);
    expect(searchRes.execution_authorized).toBe(false);

    const resCheck = await dispatchPolymarketMcpTool(
      "check_market_resolution_evidence",
      { question: "Will the Federal Reserve cut rates?" },
      { fetchImpl, engineFetcher },
    );
    expect(resCheck).toMatchObject({
      ok: true,
      resolution_evidence_available: true,
      official_evidence_count: 1,
      conflict_detected: false,
      execution_authorized: false,
    });
  });
});

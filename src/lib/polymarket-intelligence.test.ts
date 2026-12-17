import { describe, expect, it, vi } from "vitest";
import { buildPolymarketIntelligence, type CanonicalEngineFetcher } from "./polymarket-intelligence";

describe("polymarket intelligence thin adapter", () => {
  const sampleEvidence = [
    {
      id: "ev-1",
      source_id: "federal_reserve",
      published_at: "2026-12-17T08:00:00.000Z",
      summary: "Official FOMC policy statement released.",
      official: true,
    },
  ];

  it("returns chargeable intelligence with deterministic delta cursor and repeat suppression", async () => {
    const engineFetcher = vi.fn<CanonicalEngineFetcher>(async () => ({
      verdict: "REQUIRE_APPROVAL",
      developments: ["FOMC statement published"],
      evidence: sampleEvidence,
      what_changed: ["New official statement detected"],
      signature: "ed25519:test",
    }));

    const first = await buildPolymarketIntelligence(
      { question: "Will the Federal Reserve cut interest rates in Q2?", tier: "STANDARD" },
      { engineFetcher },
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.billing.chargeable).toBe(true);
    expect(first.data.billing.quoted_usdc).toBe("0.15");
    expect(first.data.delta.changed).toBe(true);
    expect(first.data.delta.next_cursor).toMatch(/^pmv1_[0-9a-f]{24}$/);
    expect(first.data.market_price_used_as_risk_score).toBe(false);
    expect(first.data.execution_authorized).toBe(false);

    const repeat = await buildPolymarketIntelligence(
      {
        question: "Will the Federal Reserve cut interest rates in Q2?",
        tier: "STANDARD",
        since_cursor: first.data.delta.next_cursor,
      },
      { engineFetcher },
    );
    expect(repeat.ok).toBe(true);
    if (!repeat.ok) return;
    expect(repeat.data.delta.changed).toBe(false);
  });

  it("fails closed with $0.00 charge on insufficient evidence or unmapped markets", async () => {
    const emptyEngine = vi.fn<CanonicalEngineFetcher>(async () => ({
      verdict: "INSUFFICIENT_EVIDENCE",
      developments: [],
      evidence: [],
    }));

    const unmapped = await buildPolymarketIntelligence(
      { question: "Will it rain in Tokyo tomorrow?" },
      { engineFetcher: emptyEngine },
    );
    expect(unmapped.ok).toBe(true);
    if (!unmapped.ok) return;
    expect(unmapped.data.billing.chargeable).toBe(false);
    expect(unmapped.data.billing.quoted_usdc).toBe("0.00");
    expect(emptyEngine).not.toHaveBeenCalled();

    const noEvidence = await buildPolymarketIntelligence(
      { question: "Will China expand rare earth export controls?", tier: "COMPLEX" },
      { engineFetcher: emptyEngine },
    );
    expect(noEvidence.ok).toBe(true);
    if (!noEvidence.ok) return;
    expect(noEvidence.data.billing.chargeable).toBe(false);
    expect(noEvidence.data.billing.quoted_usdc).toBe("0.00");
  });
});

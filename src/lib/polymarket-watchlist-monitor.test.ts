import { describe, expect, it, vi } from "vitest";
import { evaluateWatchlistEntry } from "./polymarket-watchlist-monitor";
import type { CanonicalEngineFetcher } from "./polymarket-intelligence";

describe("polymarket watchlist delta and quote-guard monitor", () => {
  const nowMs = Date.parse("2026-12-17T10:01:00.000Z");

  it("emits alert, quote-guard cancel flag, and charges once on fresh official delta", async () => {
    const engineFetcher = vi.fn<CanonicalEngineFetcher>(async () => ({
      verdict: "PAUSE",
      developments: ["Emergency central bank notice"],
      what_changed: ["Rate decision published"],
      evidence: [
        {
          id: "ev-fresh",
          source_id: "federal_reserve",
          published_at: "2026-12-17T10:00:15.000Z",
          summary: "Official statement released.",
          official: true,
        },
      ],
    }));

    const first = await evaluateWatchlistEntry(
      { question: "Will the Federal Reserve cut rates?", tier: "BASIC", last_cursor: null },
      { engineFetcher, nowMs },
    );
    expect(first.emit_alert).toBe(true);
    expect(first.trigger).toBe("MATERIAL_CHANGE");
    expect(first.cancel_resting_orders).toBe(true);
    expect(first.freshest_evidence_age_seconds).toBe(45);
    expect(first.chargeable).toBe(true);
    expect(first.quoted_usdc).toBe("0.05");
    expect(first.execution_authorized).toBe(false);

    const dup = await evaluateWatchlistEntry(
      {
        question: "Will the Federal Reserve cut rates?",
        tier: "BASIC",
        last_cursor: first.next_cursor,
      },
      { engineFetcher, nowMs },
    );
    expect(dup.emit_alert).toBe(false);
    expect(dup.trigger).toBe("NONE");
    expect(dup.cancel_resting_orders).toBe(false);
    expect(dup.chargeable).toBe(false);
    expect(dup.quoted_usdc).toBe("0.00");
  });
});

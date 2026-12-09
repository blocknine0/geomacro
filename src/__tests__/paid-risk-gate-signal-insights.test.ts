import { describe, expect, it } from "vitest";
import { buildMatchedSignalInsights } from "@/lib/paid-risk-gate-metrics";

describe("buildMatchedSignalInsights", () => {
  it("enforces tier pricing depth and always-verified corroboration across basic, standard, and complex_full", () => {
    const liveWireItems = [
      { title: "China announces rare earth export control and quota tightening", country_matched: true },
      { title: "China lithium refining quota cut impacts battery supply", country_matched: true },
      { title: "Port congestion near Ningbo delays mineral shipments", country_matched: true },
      { title: "Customs inspection tightening on cobalt exports", country_matched: true },
      { title: "FX settlement spread widens on offshore yuan", country_matched: true },
      { title: "Freight insurance surcharge rises on East China Sea lane", country_matched: true },
    ];

    const basic = buildMatchedSignalInsights({
      countryIso3: "CHN",
      category: "critical_minerals",
      tier: "basic_focused",
      decision: "REDUCE_LIMIT",
      corroboratingSourcesCount: 1,
      liveWireItems,
    });
    expect(basic.corroboration_verified).toBe(true);
    expect(basic.corroboration_status).toBe("VERIFIED");
    expect(basic.matched_signal_insights).toHaveLength(2);
    expect(basic.matched_signal_insights[0]?.corroboration_status).toBe("VERIFIED");
    expect(basic.matched_signal_insights[0]?.recommended_action).toBeUndefined();

    const standard = buildMatchedSignalInsights({
      countryIso3: "CHN",
      category: "critical_minerals",
      tier: "standard",
      decision: "REDUCE_LIMIT",
      corroboratingSourcesCount: 4,
      liveWireItems,
    });
    expect(standard.corroboration_verified).toBe(true);
    expect(standard.matched_signal_insights).toHaveLength(4);
    expect(standard.matched_signal_insights[0]?.recommended_action).toBeTruthy();
    expect(standard.matched_signal_insights[0]?.catalyst_hits).toBeUndefined();

    const full = buildMatchedSignalInsights({
      countryIso3: "CHN",
      destinationIso3: "USA",
      category: "critical_minerals",
      tier: "complex_full",
      decision: "PAUSE",
      corroboratingSourcesCount: 6,
      liveWireItems,
    });
    expect(full.corroboration_verified).toBe(true);
    expect(full.executive_signal_brief).toContain("CHN->USA");
    expect(full.matched_signal_insights).toHaveLength(6);
    expect(full.matched_signal_insights[0]?.recommended_action).toContain("Hold automated execution");
    expect(full.matched_signal_insights[0]?.catalyst_hits?.length).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from "vitest";
import { buildMatchedSignalInsights } from "../lib/paid-risk-gate-metrics";

describe("buildMatchedSignalInsights", () => {
  it("ranks country-matched catalyst and regulatory notices above generic headlines", () => {
    const res = buildMatchedSignalInsights({
      countryIso3: "IDN",
      category: "critical_minerals",
      tier: "standard",
      liveWireItems: [
        { title: "Local weather forecast remains clear", country_matched: false },
        { title: "Indonesia announces export quota review for nickel and mineral refining", country_matched: true },
      ],
      liveRegNotices: [{ title: "BIS updates critical mineral export control notice" }],
      advisoryLevel: 2,
    });
    expect(res.matched_signal_insights.length).toBe(3);
    expect(res.matched_signal_insights[0].headline).toContain("BIS updates");
    expect(res.matched_signal_insights[1].headline).toContain("Indonesia");
    expect(res.signal_selection_rationale).toContain("IDN");
  });
});

import { describe, expect, it } from "vitest";
import { CHOKEPOINTS } from "@/lib/paid-risk-gate-geopolitics-matrix";
import { listCriticalMineralProfiles } from "@/lib/paid-risk-gate-minerals-matrix";
import { getLiveChokepoints } from "@/lib/live-chokepoints.server";
import { forwardCatalystsToCsv, listForwardCatalysts } from "@/lib/forward-catalysts";

describe("corridors, minerals & forward catalysts", () => {
  it("exposes all 8 strategic maritime chokepoints", () => {
    expect(CHOKEPOINTS.length).toBe(8);
    expect(CHOKEPOINTS.map((c) => c.id)).toContain("taiwan-strait");
    expect(CHOKEPOINTS.map((c) => c.id)).toContain("cape-of-good-hope");
    expect(CHOKEPOINTS.map((c) => c.id)).toContain("gibraltar");
  });

  it("exposes all 34 mapped critical-mineral country profiles", () => {
    const profiles = listCriticalMineralProfiles();
    expect(profiles.length).toBeGreaterThanOrEqual(34);
    const chn = profiles.find((p) => p.country_iso3 === "CHN");
    expect(chn?.export_restriction_tier).toBe("EXPORT_CONTROLS_OR_QUOTA_ACTIVE");
    expect(chn?.feoc_compliance_flag).toBe("US_IRA_FEOC_RESTRICTED");
  });

  it("handles IMF PortWatch live data and fails closed on network error", async () => {
    const live = await getLiveChokepoints(async () =>
      new Response(
        JSON.stringify({
          features: [
            { attributes: { portname: "Suez Canal", date: 1796860800000, n_total: 42, n_cargo: 28, n_tanker: 14, capacity: 1250000 } },
          ],
        }),
        { status: 200 },
      ),
    );
    expect(live.live_feed_status).toBe("LIVE");
    expect(live.live_matched_count).toBe(1);
    const redSea = live.chokepoints.find((c) => c.id === "red-sea-suez");
    expect(redSea?.data_freshness).toBe("LIVE_IMF_PORTWATCH");
    expect(redSea?.live_transit?.vessels_total).toBe(42);

    const fallback = await getLiveChokepoints(async () => {
      throw new Error("timeout");
    });
    expect(fallback.live_feed_status).toBe("BASELINE_FALLBACK");
    expect(fallback.live_matched_count).toBe(0);
    expect(fallback.chokepoints.every((c) => c.data_freshness === "VERIFIED_BASELINE")).toBe(true);
  });

  it("filters forward catalysts by horizon and exports CSV", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const c30 = listForwardCatalysts({ days: 30, now });
    const c90 = listForwardCatalysts({ days: 90, now });
    expect(c30.length).toBeGreaterThanOrEqual(4);
    expect(c90.length).toBeGreaterThan(c30.length);
    const csv = forwardCatalystsToCsv(c30);
    expect(csv).toContain("start_date,end_date,title");
    expect(csv).toContain("fomc-dec-2026");
  });
});

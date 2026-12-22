import { beforeEach, describe, expect, it } from "vitest";
import {
  buildDailyPulsePayload,
  classifyPulseStatus,
  dailyPulseResponse,
  resetDailyPulseCacheForTests,
} from "../lib/daily-pulse.server";

const NOW = Date.parse("2026-12-22T06:00:00.000Z");

function card(domain: string, hoursAgo: number, freshness = "daily", id = "c1") {
  return {
    id,
    domain,
    freshness,
    published_at: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    headline: `Observed ${domain} signal`,
    subjects: { countries: ["USA"] },
  };
}

describe("daily-pulse.server", () => {
  beforeEach(() => {
    resetDailyPulseCacheForTests();
  });

  it("returns GREEN and does not recommend paid check when no signals in last 24h", () => {
    const payload = buildDailyPulsePayload([card("geopolitics", 30, "weekly", "old")], NOW);
    expect(payload.status).toBe("GREEN");
    expect(payload.active_signal_count).toBe(0);
    expect(payload.paid_risk_gate_recommended).toBe(false);
    expect(payload.chargeable).toBe(false);
    expect(payload.execution_authorized).toBe(false);
  });

  it("returns YELLOW for 1-2 recent signals", () => {
    const payload = buildDailyPulsePayload([card("macro", 3, "daily", "m1")], NOW);
    expect(payload.status).toBe("YELLOW");
    expect(payload.domain_counts.macro).toBe(1);
    expect(payload.paid_risk_gate_recommended).toBe(true);
    expect(payload.top_signals.length).toBe(1);
  });

  it("returns RED for 3+ recent signals or 2+ near_realtime domains", () => {
    expect(
      classifyPulseStatus([
        card("geopolitics", 1, "near_realtime", "g1"),
        card("macro", 1, "near_realtime", "m1"),
      ]),
    ).toBe("RED");
    expect(
      classifyPulseStatus([
        card("geopolitics", 5, "daily", "g1"),
        card("macro", 6, "daily", "m1"),
        card("rare_earth", 7, "daily", "r1"),
      ]),
    ).toBe("RED");
  });

  it("fails closed with HTTP 503 UNKNOWN when upstream fails and no snapshot exists", async () => {
    const res = await dailyPulseResponse(
      new Request("https://geomacro.live/api/v1/pulse"),
      async () => Response.json({ ok: false }, { status: 500 }),
      NOW,
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as any;
    expect(body.status).toBe("UNKNOWN");
    expect(body.chargeable).toBe(false);
    expect(body.execution_authorized).toBe(false);
  });

  it("serves bounded stale_cache within 30 min when upstream briefly fails", async () => {
    const okRes = await dailyPulseResponse(
      new Request("https://geomacro.live/api/v1/pulse"),
      async () => Response.json({ cards: [card("macro", 2, "daily", "m1")] }, { status: 200 }),
      NOW,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toContain("stale-while-revalidate=600");

    const staleRes = await dailyPulseResponse(
      new Request("https://geomacro.live/api/v1/pulse"),
      async () => Response.json({ ok: false }, { status: 502 }),
      NOW + 5 * 60 * 1000,
    );
    expect(staleRes.status).toBe(200);
    const staleBody = (await staleRes.json()) as any;
    expect(staleBody.status).toBe("YELLOW");
    expect(staleBody.data_freshness).toBe("stale_cache");
    expect(staleBody.stale_age_seconds).toBe(300);
    expect(staleBody.chargeable).toBe(false);
  });

  it("fails closed again once cached snapshot exceeds 30 min", async () => {
    await dailyPulseResponse(
      new Request("https://geomacro.live/api/v1/pulse"),
      async () => Response.json({ cards: [card("macro", 2, "daily", "m1")] }, { status: 200 }),
      NOW,
    );
    const expiredRes = await dailyPulseResponse(
      new Request("https://geomacro.live/api/v1/pulse"),
      async () => Response.json({ ok: false }, { status: 503 }),
      NOW + 31 * 60 * 1000,
    );
    expect(expiredRes.status).toBe(503);
    const body = (await expiredRes.json()) as any;
    expect(body.status).toBe("UNKNOWN");
  });

  it("rejects unexpected query params with HTTP 400", async () => {
    const res = await dailyPulseResponse(new Request("https://geomacro.live/api/v1/pulse?foo=bar"), undefined, NOW);
    expect(res.status).toBe(400);
    const body = (await res.json()) as any;
    expect(body.error).toBe("PULSE_QUERY_INVALID");
  });
});

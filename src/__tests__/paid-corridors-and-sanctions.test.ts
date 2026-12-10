import { describe, expect, it } from "vitest";
import { authorizePaidGateRequest } from "@/lib/paid-gate-auth.server";
import { getAirspaceCorridorRisk } from "@/lib/airspace-risk.server";
import { screenSanctionsAndExportControls } from "@/lib/sanctions-screening.server";

describe("paid corridors, sanctions, airspace & watchlist gate", () => {
  it("fails closed with 402 Payment Required when unpaid", async () => {
    const req = new Request("https://geomacro.live/api/v1/corridors/gate", { method: "POST" });
    const res = await authorizePaidGateRequest(req, "0.05");
    expect(res.authorized).toBe(false);
    if (!res.authorized) {
      expect(res.response.status).toBe(402);
      const body = await res.response.json() as Record<string, unknown>;
      expect(body.execution_authorized).toBe(false);
      expect(body.chargeable).toBe(false);
      expect(body.price_usdc).toBe("0.05");
    }
  });

  it("rejects arbitrary dummy bearer tokens and dummy x402 headers fail-closed", async () => {
    const fakeBearer = new Request("https://geomacro.live/api/v1/corridors/gate", {
      method: "POST",
      headers: { Authorization: "Bearer gm_fake_unverified_token_123456" },
    });
    const bearerRes = await authorizePaidGateRequest(fakeBearer, "0.05", {
      fetcher: async () => new Response(JSON.stringify({ ok: false }), { status: 401 }),
    });
    expect(bearerRes.authorized).toBe(false);
    if (!bearerRes.authorized) {
      expect(bearerRes.response.status).toBe(401);
    }

    const fakeX402 = new Request("https://geomacro.live/api/v1/corridors/gate", {
      method: "POST",
      headers: { "X-PAYMENT": "fake_x402_payload_should_never_pass" },
    });
    const x402Res = await authorizePaidGateRequest(fakeX402, "0.05");
    expect(x402Res.authorized).toBe(false);
    if (!x402Res.authorized) {
      expect(x402Res.response.status).toBe(402);
    }
  });

  it("authorizes when control-plane verifies bearer key", async () => {
    const validBearer = new Request("https://geomacro.live/api/v1/corridors/gate", {
      method: "POST",
      headers: { Authorization: "Bearer gm_live_verified_key_123456" },
    });
    const res = await authorizePaidGateRequest(validBearer, "0.05", {
      fetcher: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    });
    expect(res).toEqual({ authorized: true, billing_mode: "bearer_api_key" });
  });

  it("evaluates airspace FIR restrictions and fails closed on FAA timeout", async () => {
    const data = await getAirspaceCorridorRisk("IRN", async () => {
      throw new Error("timeout");
    });
    expect(data.data_freshness).toBe("VERIFIED_FIR_BASELINE");
    expect(data.firs[0]?.fir_code).toBe("OIIX");
    expect(data.firs[0]?.restriction_level).toBe("RESTRICTED");
  });

  it("screens sanctions and HS codes with Federal Register live feed and baseline fallback", async () => {
    const res = await screenSanctionsAndExportControls(
      { country_iso3: "CHN", hs_code: "2846" },
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                document_number: "2026-99999",
                title: "BIS Export Control Update",
                publication_date: "2026-12-09",
                agencies: [{ name: "Industry and Security Bureau" }],
                html_url: "https://www.federalregister.gov/d/2026-99999",
              },
            ],
          }),
          { status: 200 },
        ),
    );
    expect(res.live_feed_status).toBe("LIVE_FEDERAL_REGISTER");
    expect(res.hs_code_flagged).toBe(true);
    expect(res.screening_verdict).toBe("ENHANCED_DUE_DILIGENCE");
    expect(res.recent_ofac_bis_notices.length).toBe(1);
  });
});

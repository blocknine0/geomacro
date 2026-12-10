import { describe, expect, it } from "vitest";
import { authorizePaidGateRequest } from "@/lib/paid-gate-auth.server";
import { getAirspaceCorridorRisk } from "@/lib/airspace-risk.server";
import { screenSanctionsAndExportControls } from "@/lib/sanctions-screening.server";

describe("paid corridors, sanctions, airspace & watchlist gate", () => {
  it("fails closed with 402 Payment Required when unpaid", async () => {
    const req = new Request("https://geomacro.live/api/v1/corridors/gate", { method: "POST" });
    const res = authorizePaidGateRequest(req, "0.15");
    expect(res.authorized).toBe(false);
    if (!res.authorized) {
      expect(res.response.status).toBe(402);
      const body = await res.response.json() as Record<string, unknown>;
      expect(body.execution_authorized).toBe(false);
      expect(body.chargeable).toBe(false);
      expect(body.price_usdc).toBe("0.15");
    }
  });

  it("authorizes with bearer key or x402 payment header", () => {
    const bearerReq = new Request("https://geomacro.live/api/v1/corridors/gate", {
      method: "POST",
      headers: { Authorization: "Bearer gm_live_test_key_123456" },
    });
    expect(authorizePaidGateRequest(bearerReq, "0.15")).toEqual({
      authorized: true,
      billing_mode: "bearer_api_key",
    });

    const x402Req = new Request("https://geomacro.live/api/v1/corridors/gate", {
      method: "POST",
      headers: { "X-PAYMENT": "x402_signed_payload_base64_abcdef" },
    });
    expect(authorizePaidGateRequest(x402Req, "0.15")).toEqual({
      authorized: true,
      billing_mode: "x402_payment_header",
    });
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

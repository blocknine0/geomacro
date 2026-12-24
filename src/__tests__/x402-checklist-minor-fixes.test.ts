import { describe, expect, it } from "vitest";
import { handleUsdcPayPerCall } from "../routes/api.v1.payments.usdc-risk-gate";

describe("x402 checklist minor fixes", () => {
  it("strips repeated v1 fields from GET PAYMENT-REQUIRED header while preserving JSON body", async () => {
    const res = await handleUsdcPayPerCall(
      new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate"),
    );
    expect(res.status).toBe(402);
    const header = res.headers.get("PAYMENT-REQUIRED");
    expect(header).toBeTruthy();
    const decoded = JSON.parse(Buffer.from(header!, "base64").toString("utf8"));
    for (const entry of decoded.accepts) {
      expect(entry.amount).toBeTruthy();
      expect(entry.maxAmountRequired).toBeUndefined();
      expect(entry.resource).toBeUndefined();
      expect(entry.description).toBeUndefined();
      expect(entry.mimeType).toBeUndefined();
    }
    const body = (await res.json()) as { accepts: Array<Record<string, unknown>> };
    expect(body.accepts[0].maxAmountRequired).toBeTruthy();
  });

  it("strips repeated v1 fields from POST PAYMENT-REQUIRED header while preserving JSON body", async () => {
    const res = await handleUsdcPayPerCall(
      new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ country_iso3: "IND", category: "GEOPOLITICS", tier: "BASIC" }),
      }),
    );
    expect(res.status).toBe(402);
    const header = res.headers.get("PAYMENT-REQUIRED");
    expect(header).toBeTruthy();
    const decoded = JSON.parse(Buffer.from(header!, "base64").toString("utf8"));
    for (const entry of decoded.accepts) {
      expect(entry.amount).toBeTruthy();
      expect(entry.maxAmountRequired).toBeUndefined();
      expect(entry.resource).toBeUndefined();
      expect(entry.description).toBeUndefined();
      expect(entry.mimeType).toBeUndefined();
      expect(entry.outputSchema).toBeUndefined();
    }
    const body = (await res.json()) as { accepts: Array<Record<string, unknown>> };
    expect(body.accepts[0].maxAmountRequired).toBeTruthy();
  });

  it("returns 503 retry_later_or_switch_facilitator on invalid_exact_evm_facilitator_insufficient_balance", async () => {
    const fakeHeader = Buffer.from(JSON.stringify({ x402Version: 2, accepted: { network: "eip155:137" } }), "utf8").toString("base64");
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/verify")) {
        return Response.json({ isValid: true, payer: "0x1111111111111111111111111111111111111111" }, { status: 200 });
      }
      if (url.endsWith("/settle")) {
        return Response.json({ success: false, errorReason: "invalid_exact_evm_facilitator_insufficient_balance" }, { status: 200 });
      }
      return Response.json({}, { status: 404 });
    }) as typeof fetch;

    const res = await handleUsdcPayPerCall(
      new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "payment-signature": fakeHeader,
        },
        body: JSON.stringify({ country_iso3: "IND", category: "GEOPOLITICS", tier: "BASIC", network: "polygon" }),
      }),
      mockFetch as never,
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("30");
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.error).toBe("invalid_exact_evm_facilitator_insufficient_balance");
    expect(json.retryable).toBe(true);
    expect(json.retry_action).toBe("retry_later_or_switch_facilitator");
  });
});

import { describe, expect, it } from "vitest";
import { handleUsdcPayPerCall } from "../routes/api.v1.payments.usdc-risk-gate";

describe("BNB Smart Chain (eip155:56) x402 Risk Gate", () => {
  it("returns 18-decimal Permit2 USDC requirements on GET ?network=bsc", async () => {
    const res = await handleUsdcPayPerCall(
      new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate?network=bsc"),
    );
    expect(res.status).toBe(402);
    const body = (await res.json()) as { accepts: Array<Record<string, unknown>> };
    expect(body.accepts).toHaveLength(1);
    expect(body.accepts[0]).toMatchObject({
      network: "eip155:56",
      asset: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
      amount: "50000000000000000",
      extra: { name: "USD Coin", version: "2", assetTransferMethod: "permit2", decimals: 18 },
    });
  });

  it("includes eip155:56 alongside base/polygon/arc in default POST 402 accepts and scales STANDARD tier", async () => {
    const res = await handleUsdcPayPerCall(
      new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ country_iso3: "USA", category: "GEOPOLITICS", tier: "STANDARD" }),
      }),
    );
    expect(res.status).toBe(402);
    const body = (await res.json()) as { accepts: Array<Record<string, unknown>> };
    const bscAccept = body.accepts.find((a) => a.network === "eip155:56");
    expect(bscAccept).toBeDefined();
    expect(bscAccept?.amount).toBe("150000000000000000");
  });
});

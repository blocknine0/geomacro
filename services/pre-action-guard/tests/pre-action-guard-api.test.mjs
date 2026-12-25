import test from "node:test";
import assert from "node:assert/strict";
import { handlePreActionGuardRequest, TIER_CONFIG } from "../src/api.mjs";
import { getPublicKeyMetadata, verifyReceipt } from "../src/lib/sign-receipt.mjs";

test("exact tier credit parity matches GeoMacro live pricing (5 / 15 / 25)", () => {
  assert.equal(TIER_CONFIG.basic_focused.credits, 5);
  assert.equal(TIER_CONFIG.basic_focused.usdc_price, "0.05");
  assert.equal(TIER_CONFIG.basic_focused.checks_per_30_pack, 800);
  assert.equal(TIER_CONFIG.standard.credits, 15);
  assert.equal(TIER_CONFIG.standard.usdc_price, "0.15");
  assert.equal(TIER_CONFIG.standard.checks_per_30_pack, 266);
  assert.equal(TIER_CONFIG.complex_full.credits, 25);
  assert.equal(TIER_CONFIG.complex_full.usdc_price, "0.25");
  assert.equal(TIER_CONFIG.complex_full.checks_per_30_pack, 160);
});

test("unknown parameter returns HTTP 400", async () => {
  const req = new Request("http://local/api/v1/pre-action-guard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tier: "standard", evil_extra_key: 123 })
  });
  const res = await handlePreActionGuardRequest(req);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /Unknown parameter/);
});

test("health and well-known guard-keys expose Ed25519 public key metadata", async () => {
  const h = await handlePreActionGuardRequest(new Request("http://local/api/v1/pre-action-guard/health"));
  assert.equal(h.status, 200);
  const hJson = await h.json();
  assert.equal(hJson.endpoint_coverage, "25/25");
  assert.equal(hJson.signing_key.alg, "Ed25519");

  const wk = await handlePreActionGuardRequest(new Request("http://local/.well-known/guard-keys.json"));
  assert.equal(wk.status, 200);
  const wkJson = await wk.json();
  assert.equal(wkJson.keys.length, 1);
});

test("all 3 tiers return valid signed receipts and demo mode is always non-chargeable", async () => {
  const pub = getPublicKeyMetadata().public_key_pem;
  const mockLayers = {
    crypto_macro: { ok: true, status: "ok", decision: "PROCEED", risk_score: 10 },
    onchain_exploit: { ok: true, flags: [] },
    stocks_hidden: { ok: true, sec_recent_8k_form4_hits: 5, fred: { VIXCLS: { value: 16 }, T10Y2Y: { value: 0.2 } } }
  };

  for (const tier of ["basic_focused", "standard", "complex_full"]) {
    const req = new Request("http://local/api/v1/pre-action-guard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier, mode: "demo" })
    });
    const res = await handlePreActionGuardRequest(req, process.env, { layerOverrides: mockLayers });
    assert.equal(res.status, 200);
    const receipt = await res.json();
    assert.equal(receipt.schema, "geomacro.pre_action_guard.v1");
    assert.equal(receipt.chargeable, false);
    assert.equal(receipt.execution_authorized, false);
    assert.equal(receipt.pricing.tier, tier);
    assert.equal(verifyReceipt(receipt, pub), true);

    const tampered = { ...receipt, verdict: receipt.verdict === "ALLOW" ? "BLOCK" : "ALLOW" };
    assert.equal(verifyReceipt(tampered, pub), false);
  }
});

test("fail-closed BLOCK and chargeable:false when fewer than 2 layers healthy in live mode", async () => {
  const req = new Request("http://local/api/v1/pre-action-guard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tier: "standard", mode: "live" })
  });
  const res = await handlePreActionGuardRequest(req, process.env, {
    layerOverrides: {
      crypto_macro: { ok: true, status: "ok", decision: "PROCEED" },
      onchain_exploit: { ok: false },
      stocks_hidden: { ok: false }
    }
  });
  const receipt = await res.json();
  assert.equal(receipt.verdict, "BLOCK");
  assert.equal(receipt.chargeable, false);
  assert.equal(receipt.execution_authorized, false);
  assert.ok(receipt.reason_codes.includes("insufficient_evidence_fail_closed"));
});

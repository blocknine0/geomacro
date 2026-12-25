import test from "node:test";
import assert from "node:assert/strict";
import { scoreCryptoMacroGate } from "../src/score.mjs";

test("fails closed when fewer than 2 pillars are healthy", () => {
  const r = scoreCryptoMacroGate({ perps: { ok: false }, options: { ok: false }, defi: { ok: true }, onchain: { ok: false } });
  assert.equal(r.status, "insufficient_evidence");
  assert.equal(r.decision, "FAIL_CLOSED");
  assert.equal(r.chargeable, false);
  assert.equal(r.execution_authorized, false);
});

test("triggers PAUSE on stablecoin depeg + high IV + extreme fear", () => {
  const r = scoreCryptoMacroGate({
    perps: { ok: true, btc_funding_rate: 0.0001 },
    options: { ok: true, avg_mark_iv: 72 },
    defi: { ok: true, stablecoin_depegs: [{ symbol: "USDT", price: 0.985 }], recent_hacks_usd_30d: 0 },
    onchain: { ok: true, fear_greed_value: 12, fastest_fee_sat_vb: 2 }
  });
  assert.equal(r.decision, "PAUSE");
  assert.equal(r.risk_score, 65);
  assert.equal(r.execution_authorized, false);
});

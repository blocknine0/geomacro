import test from "node:test";
import assert from "node:assert/strict";
import { evaluateUnifiedPreActionGuard, GUARD_CHECK_COUNTS_30_PACK } from "../src/unified-guard.mjs";

test("monthly $30 pack guard check counts match exact 800 / 266 / 160 math", () => {
  assert.equal(GUARD_CHECK_COUNTS_30_PACK.basic_focused_5cr, 800);
  assert.equal(GUARD_CHECK_COUNTS_30_PACK.standard_15cr, 266);
  assert.equal(GUARD_CHECK_COUNTS_30_PACK.complex_full_25cr, 160);
});

test("unified guard fails closed with BLOCK when fewer than 2 layers healthy", () => {
  const g = evaluateUnifiedPreActionGuard({ layer1: { status: "ok", decision: "PROCEED" }, layer2: { ok: false }, layer3: { ok: false } });
  assert.equal(g.action, "BLOCK");
  assert.equal(g.reason_code, "insufficient_evidence");
  assert.equal(g.chargeable, false);
});

test("unified guard hard-blocks on honeypot or scamsniffer hit", () => {
  const g = evaluateUnifiedPreActionGuard({
    layer1: { status: "ok", decision: "PROCEED", risk_score: 0 },
    layer2: { ok: true, is_honeypot: true, flags: ["goplus_honeypot"] },
    layer3: { ok: true, fred: {} }
  });
  assert.equal(g.action, "BLOCK");
  assert.equal(g.score, 100);
});

test("unified guard returns THROTTLE on CAUTION macro + elevated VIX", () => {
  const g = evaluateUnifiedPreActionGuard({
    layer1: { status: "ok", decision: "CAUTION", risk_score: 50 },
    layer2: { ok: true, flags: [] },
    layer3: { ok: true, fred: { VIXCLS: { value: 24 }, T10Y2Y: { value: 0.4 } }, finra_short_volume_ratio: 0.45 }
  });
  assert.equal(g.action, "THROTTLE");
  assert.equal(g.execution_authorized, false);
});

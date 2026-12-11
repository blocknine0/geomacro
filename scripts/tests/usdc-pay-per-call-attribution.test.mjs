import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  buildUsdcPayPerCallAttribution,
} from "../../workers/control-plane/src/store-risk-gate-usdc.mjs";

const signature = {
  decision_signature_scheme: "Ed25519",
  decision_signature_key_id: "geomacro-ed25519-v1",
  decision_payload_sha256: "a".repeat(64),
};
const base = {
  network: "base",
  txHash: "0x" + "b".repeat(64),
  parsed: {
    request_id: "riskgate:req-001",
    subject: { type: "country", id: "IND" },
    category: "macro",
    tier: "standard",
  },
  amountAtomic: "150000",
  payer: "0x" + "c".repeat(40).toUpperCase(),
  settledVia: "https://api.cdp.coinbase.com/platform/v2/x402",
  payload: { charge_usdc: "0.15", source_gro_id: "gro-ind-macro-001" },
  signature,
  nowIso: "2026-12-08T12:00:00.000Z",
};

test("USDC Risk Gate attribution binds settlement to the signed country decision", () => {
  const row = buildUsdcPayPerCallAttribution(base);
  assert.equal(row.schema_version, "geomacro.usdc-pay-per-call-attribution.v1");
  assert.equal(row.product, "risk_gate_bundle");
  assert.equal(row.network, "base");
  assert.equal(row.chain_id, 8453);
  assert.equal(row.tx_hash, base.txHash);
  assert.equal(row.request_id, "riskgate:req-001");
  assert.equal(row.idempotency_key, "riskgate:req-001");
  assert.equal(row.subject_type, "country");
  assert.equal(row.subject_id, "IND");
  assert.equal(row.country_iso3, "IND");
  assert.equal(row.category, "macro");
  assert.equal(row.tier, "standard");
  assert.equal(row.amount_atomic, "150000");
  assert.equal(row.amount_usdc, "0.15");
  assert.equal(row.payer, base.payer.toLowerCase());
  assert.equal(row.settlement_status, "SETTLED_VERIFIED");
  assert.equal(row.settlement_provider, base.settledVia);
  assert.equal(row.delivery_status, "SIGNED_OBJECT_CREATED");
  assert.equal(row.attribution_status, "FULL");
  assert.equal(row.decision_payload_sha256, "a".repeat(64));
  assert.equal(row.decision_signature_key_id, "geomacro-ed25519-v1");
  assert.equal(row.source_gro_id, "gro-ind-macro-001");
  assert.equal(row.signed_at, base.nowIso);
  assert.equal(row.created_at, base.nowIso);
});

test("transaction hash casing is canonicalized before idempotent persistence", () => {
  const row = buildUsdcPayPerCallAttribution({ ...base, txHash: base.txHash.toUpperCase() });
  assert.equal(row.tx_hash, base.txHash.toLowerCase());
});

test("corridor attribution preserves both endpoints without inventing a country", () => {
  const row = buildUsdcPayPerCallAttribution({
    ...base,
    parsed: {
      ...base.parsed,
      subject: { type: "corridor", id: "IND>CHN" },
    },
  });
  assert.equal(row.subject_type, "corridor");
  assert.equal(row.subject_id, "IND>CHN");
  assert.equal(row.country_iso3, null);
  assert.equal(row.origin_country_iso3, "IND");
  assert.equal(row.destination_country_iso3, "CHN");
});

test("Worker chain IDs stay aligned with the canonical native-USDC rail identities", () => {
  const worker = fs.readFileSync(new URL(
    "../../workers/control-plane/src/store-risk-gate-usdc.mjs",
    import.meta.url,
  ), "utf8");
  const identities = fs.readFileSync(new URL(
    "../../src/lib/usdc-native-rail-identities.ts",
    import.meta.url,
  ), "utf8");
  assert.match(worker, /CHAIN_ID_BY_NETWORK=Object\.freeze\(\{base:8453,polygon:137,arc:5042\}\)/);
  assert.match(identities, /id:"base",name:"Base",chain_id:8453/);
  assert.match(identities, /id:"arc",name:"Arc",chain_id:5042/);
  assert.match(identities, /id:"polygon",name:"Polygon",chain_id:137/);
});

test("official reviewer simulation is explicitly excluded from paid revenue", () => {
  const row = buildUsdcPayPerCallAttribution({
    ...base,
    settledVia: "okx_official_review_test",
  });
  assert.equal(row.is_simulated, true);
  assert.equal(row.settlement_status, "SIMULATED_REVIEW");
  assert.equal(row.attribution_status, "SIMULATED_NOT_REVENUE");
});

test("unknown chain ID is marked partial rather than inferred", () => {
  const row = buildUsdcPayPerCallAttribution({ ...base, network: "xlayer" });
  assert.equal(row.chain_id, null);
  assert.equal(row.attribution_status, "PARTIAL_CHAIN_ID_UNAVAILABLE");
});

test("attribution fails closed when payment or signed-object binding is incomplete", () => {
  assert.throws(
    () => buildUsdcPayPerCallAttribution({
      ...base,
      signature: { ...signature, decision_payload_sha256: "bad" },
    }),
    /USDC_ATTRIBUTION_BINDING_INVALID/,
  );
  assert.throws(
    () => buildUsdcPayPerCallAttribution({ ...base, amountAtomic: "100000" }),
    /USDC_ATTRIBUTION_BINDING_INVALID/,
  );
  assert.throws(
    () => buildUsdcPayPerCallAttribution({ ...base, network: "unknown" }),
    /USDC_ATTRIBUTION_BINDING_INVALID/,
  );
  assert.throws(
    () => buildUsdcPayPerCallAttribution({
      ...base,
      parsed: { ...base.parsed, subject: { type: "country", id: "INDIA" } },
    }),
    /USDC_ATTRIBUTION_SUBJECT_INVALID/,
  );
});

test("runtime bootstrap preserves old receipts as explicitly partial and creates append-only attribution indexes", () => {
  const worker = fs.readFileSync(new URL(
    "../../workers/control-plane/src/store-risk-gate-usdc.mjs",
    import.meta.url,
  ), "utf8");
  assert.match(worker, /CREATE TABLE IF NOT EXISTS usdc_pay_per_call_attribution/);
  assert.match(worker, /CREATE TABLE IF NOT EXISTS usdc_pay_per_call_attribution_meta/);
  assert.match(worker, /settlement_provider TEXT/);
  assert.match(worker, /INSERT OR IGNORE INTO usdc_pay_per_call_attribution/);
  assert.match(worker, /LOWER\(payer\)/);
  assert.match(worker, /legacy_receipts_backfilled_v1/);
  assert.match(worker, /LEGACY_SIGNED_HASH_UNAVAILABLE/);
  assert.match(worker, /request_id LIKE 'xlayer:okx-review:%' THEN 'SIMULATED_REVIEW'/);
  assert.match(worker, /LEGACY_PARTIAL/);
  assert.match(worker, /idx_usdc_pay_per_call_attribution_payer/);
  assert.match(worker, /idx_usdc_pay_per_call_attribution_idempotency/);
  assert.match(worker, /USDC_PAY_PER_CALL_ATTRIBUTION_APPEND_ONLY/);
  assert.match(worker, /BEFORE UPDATE ON usdc_pay_per_call_attribution/);
  assert.match(worker, /BEFORE DELETE ON usdc_pay_per_call_attribution/);
});

test("Risk Gate receipt and signed attribution are persisted in one D1 batch; daily report exposes counts only", () => {
  const worker = fs.readFileSync(new URL(
    "../../workers/control-plane/src/store-risk-gate-usdc.mjs",
    import.meta.url,
  ), "utf8");
  assert.match(worker, /await env\.DB\.batch\(batchStatements\)/);
  assert.match(worker, /payment_attribution:paymentAttribution/);
  assert.match(worker, /USDC_REQUEST_ALREADY_USED/);
  assert.match(worker, /if\(!paymentAttribution\.is_simulated\)batchStatements\.push\(receiptInsert\)/);
  assert.match(worker, /settled_via/);
  const apiRoute = fs.readFileSync(new URL("../../src/routes/api.v1.payments.usdc-risk-gate.ts", import.meta.url), "utf8");
  assert.match(apiRoute, /settled_via: proof\.settled_via/);
  assert.doesNotMatch(apiRoute, /INVALID_USDC_RECEIPT_BINDING/);
  assert.match(apiRoute, /let enrichedValue: Record<string, unknown> = value/);
  assert.match(apiRoute, /\.\.\.enrichedValue, usdc_payment_proof: proof/);
  const daily = fs.readFileSync(new URL("../ops/auto-gtm-daily.mjs", import.meta.url), "utf8");
  assert.match(daily, /FROM usdc_pay_per_call_attribution/);
  assert.match(daily, /COUNT\(DISTINCT payer\)/);
  assert.match(daily, /request_id NOT LIKE 'xlayer:okx-review:%'/);
  assert.match(daily, /simulated_review_calls/);
  assert.match(daily, /new_simulated_reviews/);
  assert.match(daily, /usdc_24h/);
  assert.match(daily, /total_usdc/);
  assert.match(daily, /settlement_providers/);
  assert.match(daily, /SIMULATED_REVIEW/);
  assert.match(daily, /payer wallets/);
});

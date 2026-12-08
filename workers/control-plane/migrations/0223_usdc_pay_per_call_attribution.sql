-- Durable per-payment attribution for direct USDC Risk Gate deliveries.
-- Preserve the existing minimal receipt ledger and explicitly mark historical rows
-- that predate signed-object attribution as partial rather than inventing missing fields.

CREATE TABLE IF NOT EXISTS usdc_pay_per_call_receipts (
  network TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  request_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  payer TEXT,
  occurred_at TEXT NOT NULL,
  PRIMARY KEY (network, tx_hash)
);

CREATE TABLE IF NOT EXISTS usdc_pay_per_call_attribution (
  network TEXT NOT NULL,
  chain_id INTEGER,
  tx_hash TEXT NOT NULL,
  request_id TEXT NOT NULL,
  idempotency_key TEXT,
  product TEXT NOT NULL,
  subject_type TEXT,
  subject_id TEXT,
  country_iso3 TEXT,
  origin_country_iso3 TEXT,
  destination_country_iso3 TEXT,
  category TEXT,
  tier TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  amount_usdc TEXT NOT NULL,
  payer TEXT,
  settlement_status TEXT NOT NULL,
  delivery_status TEXT NOT NULL,
  attribution_status TEXT NOT NULL,
  decision_payload_sha256 TEXT,
  decision_signature_key_id TEXT,
  decision_signature_scheme TEXT,
  source_gro_id TEXT,
  signed_at TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (network, tx_hash)
);

CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_created
  ON usdc_pay_per_call_attribution(created_at);
CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_payer
  ON usdc_pay_per_call_attribution(payer);
CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_request
  ON usdc_pay_per_call_attribution(request_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_idempotency
  ON usdc_pay_per_call_attribution(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_usdc_pay_per_call_attribution_tier
  ON usdc_pay_per_call_attribution(tier, category);

INSERT OR IGNORE INTO usdc_pay_per_call_attribution (
  network, chain_id, tx_hash, request_id, product, tier, amount_atomic, amount_usdc, payer,
  settlement_status, delivery_status, attribution_status, created_at
)
SELECT
  network, CASE network WHEN 'base' THEN 8453 WHEN 'polygon' THEN 137 WHEN 'arc' THEN 5042 ELSE NULL END,
  tx_hash, request_id, 'risk_gate_bundle', tier, amount_atomic,
  printf('%.6f', CAST(amount_atomic AS REAL) / 1000000.0), payer,
  'LEGACY_RECEIPT_RECORDED', 'LEGACY_SIGNED_HASH_UNAVAILABLE',
  'LEGACY_PARTIAL', occurred_at
FROM usdc_pay_per_call_receipts;

CREATE TRIGGER IF NOT EXISTS trg_usdc_pay_per_call_attribution_no_update
BEFORE UPDATE ON usdc_pay_per_call_attribution
BEGIN
  SELECT RAISE(ABORT, 'USDC_PAY_PER_CALL_ATTRIBUTION_APPEND_ONLY');
END;

CREATE TRIGGER IF NOT EXISTS trg_usdc_pay_per_call_attribution_no_delete
BEFORE DELETE ON usdc_pay_per_call_attribution
BEGIN
  SELECT RAISE(ABORT, 'USDC_PAY_PER_CALL_ATTRIBUTION_APPEND_ONLY');
END;

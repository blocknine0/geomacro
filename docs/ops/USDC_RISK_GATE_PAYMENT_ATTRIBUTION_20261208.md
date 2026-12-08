# USDC Risk Gate Payment Attribution

The direct USDC Risk Gate path keeps its existing `usdc_pay_per_call_receipts` transaction ledger and adds `usdc_pay_per_call_attribution` as the product-and-signed-object attribution layer.

## Full attribution fields

A new full record binds:
- Network, EVM chain ID (8453 Base, 137 Polygon, 5042 Arc), transaction hash and request-level idempotency key. Unsupported/unknown chain IDs remain explicitly partial.
- Request ID and product (`risk_gate_bundle`).
- Country or corridor subject, normalized category and tier.
- Atomic USDC amount and payer address.
- Facilitator settlement status.
- Ed25519 signed decision payload SHA-256, key ID and scheme.
- Source GRO ID and signed/created timestamps.

The receipt row and attribution row are inserted in one D1 batch. Duplicate transaction hashes and reused request IDs are rejected atomically.

## Status semantics

- `FACILITATOR_SETTLED`: the authenticated payment path reported a successful settlement.
- `SIGNED_OBJECT_CREATED`: Geomacro created and signed the decision object. This is not a client acknowledgement that the HTTP response was received.
- `FULL`: payment, chain ID, product, subject, tier and signed-object hash are all bound.
- `LEGACY_PARTIAL`: a historical receipt existed before signed-object attribution; missing subject/hash fields are intentionally left null.

## Privacy and reporting

Payer addresses are retained only in the internal D1 attribution ledger for reconciliation. The daily GTM report emits counts of distinct payer wallets and aggregate tier/category/network data; it does not emit wallet addresses or infer wallet owners.

No raw source text or third-party article content is stored. Migration `0223_usdc_pay_per_call_attribution.sql` does not move funds or activate payment routes.

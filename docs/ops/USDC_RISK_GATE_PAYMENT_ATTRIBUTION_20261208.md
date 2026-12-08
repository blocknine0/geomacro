# USDC Risk Gate Payment Attribution

The direct USDC Risk Gate path keeps its existing `usdc_pay_per_call_receipts` transaction ledger and lazily bootstraps `usdc_pay_per_call_attribution` in the same existing D1 database as the product-and-signed-object attribution layer. No paid D1 migration or new database is required.

## Full attribution fields

A new full record binds:
- Network, EVM chain ID (8453 Base, 137 Polygon, 5042 Arc), transaction hash and request-level idempotency key. Unsupported/unknown chain IDs remain explicitly partial.
- Request ID and product (`risk_gate_bundle`).
- Country or corridor subject, normalized category and tier.
- Atomic USDC amount and payer address.
- Verified settlement status and the exact `settled_via` provider identifier supplied by the payment-verification path.
- Ed25519 signed decision payload SHA-256, key ID and scheme.
- Source GRO ID and signed/created timestamps.

The receipt row and attribution row are inserted in one D1 batch. Duplicate transaction hashes and reused request IDs are rejected atomically. A one-time D1 batch backfills prior receipts as `LEGACY_PARTIAL`; the backfill marker is committed atomically with the new receipt. The request-ID uniqueness check protects the attribution ledger after settlement; it is not a pre-settlement reservation and does not by itself prevent a buyer from submitting a second independently settled transaction with the same request ID.

## Status semantics

- `SETTLED_VERIFIED`: the authenticated payment path reported a successful settlement; `settlement_provider` preserves the exact `settled_via` identifier. Legacy rows leave the provider null.
- `SIMULATED_REVIEW`: an official reviewer simulation; it is stored as a non-revenue audit event and is not inserted into the paid-receipt ledger. Historical rows with the exact `xlayer:okx-review:` request-ID prefix are classified the same way during one-time backfill.
- `SIGNED_OBJECT_CREATED`: Geomacro created and signed the decision object. This is not a client acknowledgement that the HTTP response was received.
- `FULL`: payment, chain ID, product, subject, tier and signed-object hash are all bound.
- `LEGACY_PARTIAL`: a historical receipt existed before signed-object attribution; missing subject/hash fields are intentionally left null.
- `SIMULATED_NOT_REVENUE`: reviewer-only simulation, excluded from settled USDC and unique paying-wallet totals.

## Privacy and reporting

Payer addresses are retained only in the internal D1 attribution ledger for reconciliation. The daily GTM report emits counts of distinct payer wallets and aggregate tier/category/network data; it does not emit wallet addresses or infer wallet owners.

No raw source text or third-party article content is stored. Runtime table creation/backfill does not move funds or activate payment routes; the daily report skips attribution metrics until the first successful paid delivery bootstraps the table.

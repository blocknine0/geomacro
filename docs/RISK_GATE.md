# Geomacro Risk Gate

## Status

Risk Gate API and MCP endpoints are deployed at `https://geomacro.live` for approved workflows, including the public free explorer and controlled integrations. Five-chain x402 v2 payment-network support is implemented in code and discovery; production real-money settlement and prepaid-pack funding remain gated pending coordinated launch authorization.

The current repository implements the commercial backend foundation for country and directional corridor pre-flight risk evaluation, including:

- versioned Geomacro Risk Objects (GROs);
- Ed25519 issuer signing and signature verification;
- persisted Risk Objects and read-back verification;
- fail-closed pre-flight evaluation;
- country and directional corridor subjects;
- authenticated external Risk Gate requests;
- database-backed per-client rate limiting;
- immutable decision audit records;
- caller-owned execution after an explicit customer-controlled decision.

The public API and MCP endpoints are deployed and live for approved and controlled workflows. This does not imply generally available paid production access, authorized real-money settlement, a general production SLA, custody of user funds, autonomous transaction authorization, forced wallet-level blocking without partner integration, full physical-route logistics modelling, or independently audited financial/legal advice.

`execution_authorized` remains `false` at the Geomacro boundary. Geomacro supplies risk context and a bounded recommendation; the customer retains identity, permissions, policy, funds and control of any downstream execution.

Commercial source eligibility is not yet fully verified across all candidate evidence sources. Restricted, research-only or license-review-pending sources must fail closed and remain outside paid delivery until their permitted use is confirmed.

## Thesis

Financial systems and autonomous agents increasingly have rails to move money, rebalance positions and initiate transactions. What they often lack is a verifiable way to understand when geopolitical, macroeconomic or strategic-resource conditions have changed enough that their financial behaviour should be reviewed.

Geomacro provides that external risk context.

> Geomacro turns changes in real-world risk into verifiable, machine-readable context that financial systems and autonomous agents can check before they act.

## Core principle

Geomacro should not ask a downstream system to blindly trust a risk score.

A Risk Object should expose enough information to inspect:

- what changed;
- by how much;
- which drivers contributed;
- which evidence supports the result;
- how confident the system is;
- when the object was generated and expires;
- which methodology/schema version produced it;
- whether its integrity and issuer signature verify.

The product primitive is therefore **decision context**, not merely a scalar score.

## Relationship to the public Risk Indices and audited GRI lineage

The separate public Geopolitical, Macroeconomic and Critical Minerals Risk Indices and Risk Gate share Geomacro's broader intelligence, provenance, attribution and verification principles, but they are not interchangeable outputs.

Risk Gate does **not** apply a public Risk Index score, or the historical combined GRI, as a universal transaction rule.

The public Risk Indices preserve the audited `gri-v1.2.0` parent methodology and `gri-proof-v1.2.0` proof lineage. Historical combined-GRI snapshots remain versioned audit records rather than a second current headline product.

The canonical current product architecture is:

```text
Real-world evidence and data
        -> Normalize, classify and preserve provenance
        -> Structured intelligence state
             +-- Separate Risk Indices - Live
             +-- Ask Geomacro - Live
             +-- Country Risk Object - Live --+
             +-- Corridor Risk Object - Live -+-> Risk Gate - Live

Risk Gate - Live
        -> Customer identity + permissions + policy
        -> Customer-controlled action
```

Country and directional corridor Risk Objects are the current live commercial wedge. Event-specific Risk Objects remain a broader product direction only and must not be labelled part of the current live scope until the corresponding implementation, production contract, verification path and commercial-eligibility boundary are separately established.

## First commercial wedge

Risk Gate v1 begins with country and directional corridor risk.

Example subjects:

```text
Country: India
Corridor: India -> UAE
```

Relevant risk drivers may include, where validated and commercially eligible:

- sanctions and restrictions context;
- conflict and political instability;
- macroeconomic stress;
- FX/currency stress;
- energy, commodity or critical-mineral stress;
- shipping or supply-chain disruption;
- relevant policy and regulatory shocks.

The buyer is not purchasing a prediction about one isolated headline. The intended value is continuously updated, explainable external-risk context that can be incorporated into an existing decision or approval process.

## Current corridor scope

The current corridor implementation is a **directional endpoint-composed pilot**.

It evaluates corridor context using the origin and destination country Risk Objects under the pilot corridor methodology and can add direct bilateral evidence only when eligible evidence explicitly links the pair. It is useful for validating the product/API/policy architecture, but it is **not** a claim of full physical-route risk modelling.

The current corridor pilot must not be described as modelling all of the following unless those capabilities are separately built and validated:

- maritime route/path exposure;
- port-by-port logistics risk;
- intermediary jurisdictions;
- counterparty-specific exposure;
- transaction- or entity-specific sanctions screening;
- vessel or shipment routing;
- correspondent-bank paths;
- full supply-chain dependency graphs.

## Geomacro Risk Object (GRO)

The **Geomacro Risk Object (GRO)** is the machine-readable risk primitive used by the live Risk Gate architecture.

A GRO is designed to carry subject, risk, attribution, evidence/confidence, freshness, methodology and integrity information so a downstream system can inspect and verify the context rather than trusting a naked score.

Conceptual shape:

```json
{
  "schema_version": "gro-...",
  "object_id": "gro_...",
  "subject": {
    "type": "country-or-corridor",
    "id": "..."
  },
  "risk": {
    "score": 74,
    "label": "ELEVATED",
    "previous_score": 61,
    "delta": 13
  },
  "attribution": [],
  "confidence": 0.91,
  "evidence": [],
  "methodology_version": "...",
  "generated_at": "...",
  "expires_at": "...",
  "integrity": {
    "payload_hash": "...",
    "signature_scheme": "Ed25519",
    "signing_key_id": "...",
    "signature": "..."
  }
}
```

The exact canonical schema is defined in code and versioned contracts. Documentation examples are illustrative and must not override the implemented schema.

## Signing and verification

Live GRO signing is implemented with Ed25519 issuer keys.

The signing path:

1. validates the supported GRO schema;
2. canonicalizes the signable payload;
3. computes a SHA-256 payload hash;
4. signs the canonical payload with the configured Ed25519 private key;
5. self-verifies the signature before returning the signed object.

Verification uses the signing key id and configured public-key registry. Old verification keys can be retained during controlled key rotation.

Operational rules:

- signing private keys must remain server-side and outside source control;
- public verification keys may be distributed as needed for verification;
- unsupported schema/signature states must fail closed;
- key rotation must preserve verification of already-issued objects where required by the pilot contract;
- signing implementation does not by itself constitute external security certification.

## Risk delta and change attribution

Risk delta is a first-class signal.

A downstream system should be able to understand not only the current risk state, but what changed since the previous trusted state and which drivers caused the movement.

Conceptually:

```text
Risk: 61 -> 78 (+17)

Sanctions            +8
Conflict             +5
FX stress            +3
Shipping disruption  +1
                     ---
                      17
```

For deterministic methodologies, material score movement should reconcile to its component contributions subject to explicitly documented normalization and rounding rules.

Risk Objects should preserve the previous score/state, current score/state, delta, attribution, methodology version and integrity data required to audit the change.

## Pre-flight Risk Gate

The preferred integration point is **before** a financial action is submitted by the customer's system.

```text
Signed Geomacro Risk Object
        |
        v
Risk Gate verification + freshness + bounded risk evaluation
        |
        v
Risk Gate advisory response: CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE
        |
        v
Customer identity + permissions + policy enforcement
        |
        v
Customer-controlled action
```

The current v1 machine decision contract has four advisory states:

- `CONTINUE`
- `REDUCE_LIMIT`
- `REQUIRE_APPROVAL`
- `PAUSE`

`REROUTE` is not a current v1 decision; it remains a future/advisory alternative only when a lower-risk corridor or route is separately validated.

The current service can accept a caller-supplied policy profile as an input to produce bounded decision context. That profile is an evaluation input inside the Risk Gate request, not customer-side policy enforcement. Customer identity, permissions, policy design and enforcement, compliance obligations and execution remain customer-controlled.

The current code also contains fail-closed adapters used to demonstrate pre-flight integration. Any caller-owned executor remains outside Geomacro's authorization boundary and may proceed only under the caller's own policy. This does **not** make Geomacro a wallet custodian or autonomous transaction signer.

## Policy boundary

Risk intelligence alone does not determine the customer's final financial action.

The canonical product boundary is:

```text
Country / directional corridor Risk Object
        -> Risk Gate - Live
        -> Customer identity + permissions + policy
        -> Customer-controlled action
```

Where an integration sends a customer-owned policy profile into the Risk Gate request, Geomacro may evaluate that supplied profile to return a bounded recommendation. The profile remains customer-owned, and the customer remains responsible for policy design, enforcement, permissions, compliance obligations and execution.

Geomacro Risk Gate does not itself:

- custody customer funds;
- submit customer trades;
- sign customer wallet transactions;
- move customer assets;
- own or enforce customer identity and permissions;
- replace sanctions/compliance screening;
- make the customer's final fiduciary or investment decision.

## External API (Live)

The current external Risk Gate API foundation supports authenticated country and directional corridor requests.

Key controls include:

- bearer API credentials;
- server-side SHA-256 API-key storage rather than plaintext keys;
- timing-safe hash comparison;
- enabled/disabled client state;
- database-backed per-client request limits;
- explicit JSON/content-type validation;
- country ISO3 validation;
- subject-aware country and corridor requests;
- immutable request/response audit records;
- `Cache-Control: no-store` responses;
- `execution_authorized=false` enforcement.

Legacy country request compatibility is retained while subject-aware requests provide the forward interface.

The API and MCP endpoints are deployed for approved integrations. Production entitlements and real-money settlement remain subject to the coordinated launch gates; authentication, rate limiting, and signed responses do not imply general availability or an unnegotiated custom enterprise SLA.

## Audit trail

Authenticated Risk Gate evaluations write an immutable audit record containing enough metadata to correlate the client, request, subject, risk object, methodology, supplied policy profile where applicable, recommendation, reason codes, status and request/response hashes.

Audit persistence is part of the commercial decision-context contract. A successful response must not silently bypass the required audit record.

Unauthenticated attacker-controlled traffic is not written into the commercial audit ledger merely for observability.

## Verification and degraded states

Risk Gate must distinguish a valid verified state from a degraded or unverifiable state.

Relevant states include, where supported by the implemented contracts:

- `VERIFIED` — required integrity/freshness checks passed;
- `STALE` — a last verified object exists but freshness has passed;
- `EXPIRED` — outside its policy-evaluation window;
- `INCOMPLETE` — required evidence/calculation inputs are missing;
- `UNVERIFIABLE` — integrity, schema, methodology, provenance or signature checks cannot be completed.

A stale, expired, malformed or unverifiable object must never be silently converted into fresh verified context or an implicit `CONTINUE`.

A temporary upstream failure should not destroy the last valid verified state. Where preserved, the last-known-good object must retain its actual timestamp and degraded/freshness status.

## Failure behaviour

Risk Gate is designed to fail closed at the Geomacro execution boundary.

Examples of conditions that should not silently authorize execution include:

- authentication backend failure;
- rate-limit backend failure;
- unsupported subject/schema/methodology;
- invalid or missing signature;
- expired Risk Object;
- audit persistence failure for an otherwise successful response;
- unavailable required risk inputs;
- malformed customer request.

The customer's own policy determines whether a degraded state should cause approval escalation, pause, reduced limits or another customer-defined fallback.

## Machine access and x402 boundary

The GRO can serve as a common machine-readable primitive across institutional integrations, autonomous agents and machine-to-machine workflows.

Conceptually:

```text
Agent / Financial System
        |
        v
Risk API / Risk Gate
        |
        +-- optional commercial access/payment rail
        |
        v
Signed GRO / bounded risk context
        |
        v
Customer identity + permissions + policy
        |
        v
Customer-controlled action
```

The x402 v2 payment contract and network support are implemented as an optional commercial rail, decoupled from the core risk methodology. Configured network support does not authorize real-money payment; production settlement remains disabled until coordinated launch gates and explicit owner authorization are satisfied:

- **Per-request x402 v2 network support (USDC):** Base (`eip155:8453`), Polygon (`eip155:137`), Arc (`eip155:5042`), X Layer (`eip155:196`), and BNB Smart Chain (`eip155:56`). Published conditional pilot prices are `$0.05` `FOCUSED` / `$0.15` `STANDARD` / `$0.25` `COMPLEX`; `insufficient_evidence` is non-chargeable.
- **One-time API Credit Packs:** `$15` / `$30` / `$60` catalog options. Unused credits never expire. Pack USDC network support is Base, Polygon, and Arc; real-money pack funding remains gated pending launch authorization.
- **Recommended B2B Integration Patterns (subject to payment activation):**
  1. **DApps / Payment Apps / Payroll Platforms:** Backend calls GeoMacro using a prepaid `gmk_live` credit pack or server-side x402 v2 auto-pay; end users see the risk insight without a per-transaction payment popup.
  2. **DAO / Treasury Teams (e.g., Safe Apps):** Organization connects one prepaid `gmk_live` key once; proposal checks draw from the shared credit balance.
  3. **AI Agent Wallets:** Agents pay per request programmatically via x402 v2 over HTTP or MCP (`geomacro-risk-gate-mcp`).

A payment, transport or agent protocol is an adapter over canonical Geomacro intelligence, not a separate risk engine and never an execution authorization path.

Production real-money provider activation remains disabled until coordinated launch gates and explicit owner authorization are satisfied.

## Why Risk Gate is different

Risk Gate combines five layers in one decision-context architecture:

1. **External-world intelligence** — geopolitical, macroeconomic and strategic-resource developments become structured risk rather than remaining only headlines or narrative research.
2. **Change intelligence** — the system exposes what changed, by how much and why instead of returning only a static score.
3. **Subject-specific risk** — public domain indices, country and corridor views share verification principles without applying one public/global scalar to every decision.
4. **Verifiable machine context** — Risk Objects carry versioning, freshness, integrity and issuer-verification primitives.
5. **Pre-flight separation** — Geomacro provides external risk context before action while customer identity, permissions, policy and execution remain customer-controlled.

```text
World change
    -> structured risk
    -> quantified delta
    -> attribution
    -> evidence + confidence
    -> signed/verifiable Risk Object
    -> Risk Gate recommendation
    -> customer identity + permissions + policy
    -> customer-controlled action
```

## Initial buyers and workflows

Initial design-partner profiles may include:

- investment and risk teams;
- treasury and cross-border payment teams;
- institutional wallet/financial infrastructure providers;
- commodity and critical-mineral research/operations teams;
- autonomous financial-agent builders.

The first commercial workflow should remain narrow enough to validate with real customers.

Example:

```text
Proposed action: India -> UAE payment or treasury movement
        |
        v
Request corridor risk context
        |
        v
Signed endpoint-composed corridor GRO
        |
        v
Current risk + previous risk + delta
        |
        v
Attribution + evidence + confidence + freshness
        |
        v
Risk Gate advisory response: CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE
        |
        v
Customer identity + permissions + policy enforcement
        |
        v
Customer-controlled action
```

For early pilots, the same underlying intelligence may be delivered through founder-supported workflows, controlled product access, structured reports/alerts and private machine-readable interfaces while the production service is hardened.

## Commercial data and source eligibility

Commercial Risk Gate outputs must use only sources and derived intelligence eligible for the intended commercial use.

For each source, Geomacro should maintain policy metadata sufficient to decide whether it may be used for:

- commercial analysis;
- raw-data storage;
- derived intelligence;
- redistribution;
- customer-facing evidence/citations;
- machine-readable commercial delivery.

Geomacro commercializes structured/derived risk intelligence, not unrestricted copies of third-party datasets.

Source rights must be evaluated **before** paid delivery. Payment or access mechanisms must never bypass source-license restrictions.

## Production security posture & ongoing expansion gates

Public security and trust records currently in place:

- **OpenSSF Scorecard:** `7.4/10` (`10/10` Vulnerabilities, SAST, Fuzzing, Dangerous-Workflow)
- **Self-Assessed Cloud Trust (CAIQ v4.1.0):** CSA STAR Level 1 self-assessment **Listed** (`2026-12-14`); this is not an independent certification.
- **NVIDIA SkillSpector v2.14.0:** `risk_score: 0` / `max_risk_score: 0` across 3 Official MCP Registry entries
- **Non-custodial boundary:** `execution_authorized` remains `false`; Geomacro never holds private keys or signing authority.

Ongoing expansion gates (for higher-tier institutional SLAs and partner-native wallet integrations):

### Product gates

- stable, documented and versioned GRO schema;
- validated production country/corridor risk inputs and methodology;
- deterministic delta and attribution generation where claimed;
- consistent evidence/confidence/provenance/freshness;
- explicit degraded-state handling;
- documented customer-owned policy input and decision-output contract.

### Interface gates

- authenticated production interface for approved customers;
- stable request/response contracts;
- rate limiting and abuse controls;
- documented compatibility/version rules;
- documented errors/retries/timeouts;
- no dependence on undocumented internal database interfaces.

### Integrity and security gates

- reproducible calculation and integrity verification;
- controlled production issuer identity/key management;
- secret/credential isolation;
- least-privilege authorization boundaries;
- externally reachable surface security review;
- stress/resilience testing;
- critical/high findings remediated and re-tested before Early Access launch;
- smart-contract/execution claims reviewed separately where applicable.

### Operational gates

- monitoring and structured logs;
- dependency/health visibility;
- incident and recovery procedures;
- last-known-good preservation where appropriate;
- controlled methodology/schema releases;
- rollback/compatibility plan for breaking changes.

### Commercial gates

- real design-partner validation;
- clear country/corridor customer workflow;
- verified commercially eligible source path;
- customer-facing terms and permitted-use boundaries;
- pilot pricing and support expectations;
- service/availability commitments documented only when they can actually be supported.

Passing these gates must be based on evidence rather than code existence alone.

## What this does not yet prove

Current repository implementation and internal tests do not, by themselves, prove:

- independent third-party security certification;
- independent methodology validation;
- production SLA evidence;
- full commercial source-rights clearance;
- full route/logistics modelling;
- customer adoption or willingness-to-pay proof.

Those remain explicit commercialization gates rather than implied claims.

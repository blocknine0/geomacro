# GeoMacro

**Real-Time Geopolitical, Macroeconomic & Critical-Minerals Risk Gate for AI Agents, Traders, and Treasury Workflows.**

[Free Risk Gate Explorer](https://geomacro.live/risk-gate) · [Pricing & Custom Packs](https://geomacro.live/pricing) · [OpenAPI 3.1](https://geomacro.live/openapi.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.blocknine0/geomacro) · [Glama](https://glama.ai/mcp/connectors/io.github.blocknine0/geomacro) · [x402scan](https://www.x402scan.com/recipient/0x95ba71d21c41bda8bba9533f96d25f793e4137b5/resources) · [Security Policy](SECURITY.md)

GeoMacro gives autonomous agents, algo-trading bots, and cross-border payment pipelines a deterministic pre-execution check before capital moves. Instead of raw news feeds, GeoMacro delivers structured, explainable risk intelligence and **Ed25519-signed** advisory verdicts (`CONTINUE`, `REDUCE_LIMIT`, `REQUIRE_APPROVAL`, or `PAUSE`) across **Geopolitics**, **Macro / FX**, and **Critical Minerals**.

---

## Live Product Walkthrough (72s)

https://github.com/user-attachments/assets/22329b44-f9bf-4cbc-be6a-f3cd32d464e4

Real live capture of the GeoMacro homepage, an Ed25519-signed Risk Gate verdict, and [Pre-Action Guard](https://guard.geomacro.live) health proof. UI checkout and x402 payment-network examples are demonstrations of configured paths; production real-money settlement and pack funding remain gated pending explicit authorization.

## High-Level Architecture

```mermaid
flowchart LR
  A[AI Agents, Traders & Treasury Systems] -->|MCP / OpenAPI / llms.txt| B[GeoMacro Discovery Layer]
  B -->|Free Interactive Check| C[Risk Gate Explorer]
  B -->|x402 v2 configured networks: Base / Polygon / Arc / X Layer / BSC| D[GeoMacro Risk Gate API]
  D -->|Ed25519-Signed Verdict| E[CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE]
  E -->|execution_authorized = false| F[Customer Policy & Execution]
```

* **Zero Raw Content Leakage:** GeoMacro never resells or exposes raw third-party article bodies or private source internals.
* **Fail-Closed by Default:** Stale, incomplete, or uncorroborated signals never authorize execution (`execution_authorized=false`).
* **NVIDIA SkillSpector (v2.14.0):** Static Official MCP Registry scan returned `risk_score: 0` across all 3 GeoMacro entries (checked Dec 21, 2026; 1 `info` note `MCP-PACKAGE-SHA256` unavailable on `geomacro-risk-gate-mcp@1.0.2`).

---

## 10-Second Developer Quickstart

### 1. Connect via Streamable HTTP MCP (13 Tools, Free Discovery)
Compatible with **Claude, Cursor, VS Code, and Cline**:

```json
{
  "mcpServers": {
    "geomacro": {
      "type": "http",
      "url": "https://geomacro.live/api/mcp"
    }
  }
}
```

### 2. Inspect x402 v2 payment-network support (settlement gated)
The payment code and discovery manifests configure five networks: **Base (`eip155:8453`)**, **Polygon (`eip155:137`)**, **Arc (`eip155:5042`)**, **X Layer (`eip155:196`)**, and **BNB Smart Chain (`eip155:56`)**. Production real-money settlement remains gated pending coordinated authorization. Published pilot prices are `$0.05` FOCUSED / `$0.15` STANDARD / `$0.25` COMPLEX:

```bash
curl -sS "https://geomacro.live/api/v1/payments/networks"
```

### 3. Verify Ed25519 Signed Receipts
```bash
curl -sS "https://geomacro.live/v1/risk-stream/commercial-public-key"
```

### 4. Machine Discovery Endpoints
* **OpenAPI 3.1 Spec:** `https://geomacro.live/openapi.json`
* **MCP Server Card:** `https://geomacro.live/.well-known/mcp/server-card.json`
* **API Catalog (RFC 9727):** `https://geomacro.live/.well-known/api-catalog`
* **A2A Agent Card:** `https://geomacro.live/.well-known/agent-card.json`
* **LLMs Discovery:** `https://geomacro.live/llms.txt`

---

## Pricing & One-Time Credit Packs

* **Free Public Explorer:** Test live country and corridor checks at [geomacro.live/risk-gate](https://geomacro.live/risk-gate).
* **x402 v2:** Five payment networks are configured; production real-money settlement remains gated. Published pilot prices are `$0.05` FOCUSED · `$0.15` STANDARD · `$0.25` COMPLEX (`$0` on insufficient evidence).
* **One-Time Team Packs:** `$15` / `$30` / `$60`; unused credits never expire. Pack funding remains gated. See [geomacro.live/pricing](https://geomacro.live/pricing).
* **Custom Monthly Packs:** Need specific target countries, domains, or custom update cadence? Email **contact@geomacro.live** to design a monthly pack tailored to your workflow.

---

## Governance & Canonical Contract Boundary

GeoMacro operates on one governed intelligence foundation. Website, MCP, API, and x402 payment rails are delivery layers around the same intelligence state.

```text
Real-world evidence and data
  -> Normalize, classify and preserve provenance
  -> Structured intelligence state
  +-- Ask Geomacro - Live
  +-- Country Risk Object - Live --+
  +-- Corridor Risk Object - Live -+-> Risk Gate - Live
  +-- Commercial API / agent delivery - Production Gated

Risk Gate advisory response: CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE
  -> Customer identity + permissions + policy enforcement
  -> Customer-controlled action
```

The Risk Gate boundary is non-authorizing: `execution_authorized=false`. Identity, permissions, compliance policy, funds, and downstream execution remain customer-controlled. A caller-supplied policy profile may be evaluated as bounded Risk Gate input; that input is not customer-side policy enforcement.

---

## Local Development

```bash
bun install --frozen-lockfile
bun run dev
```

Never commit production secrets. Keep server credentials server-side and do not expose them through `VITE_` environment variables.

## License

GeoMacro application code and product implementation are proprietary unless a file or dependency states otherwise. See [SECURITY.md](SECURITY.md) for security reporting.


## Why Pay $0.05-$0.25 Instead of Calling Free APIs Yourself?

Instead of polling and reconciling 30+ disparate feeds (OFAC/BIS, US State Dept 195-country advisories, World Bank WDI, IMF WEO, ECB FX, US Treasury yields, Kraken crypto/stablecoin peg, and 26 continental RSS wires), a single paid call returns deterministic, decision-ready JSON with `news_risk_surcharge_bps`, `recommended_exposure_multiplier`, and an `Ed25519` cryptographic signature (`execution_authorized: false`).

## 3 Live Commercial Demos (x402 v2 Mainnet: Base, Polygon, Arc, X Layer, BNB Smart Chain)

### 1. AI Trading & DeFi Guardrail (`POST /api/v1/payments/crypto-macro-gate`)
```bash
curl -sS -X POST https://geomacro.live/api/v1/payments/crypto-macro-gate \
  -H "Content-Type: application/json" \
  -d '{"country_iso3":"USA","tier":"STANDARD","network":"polygon"}'
```
Returns `algo_trade_guardrail` (`market_maker_posture`: `KEEP_QUOTING` | `WIDEN_SPREAD_2X` | `PULL_QUOTES_PAUSE`, `spread_bps_multiplier`, `usdc_peg_deviation_bps`), BTC/ETH/SOL 24h volatility, ECB FX, IMF WEO, and US Treasury benchmarks.

### 2. Supply-Chain & Critical Minerals Corridor (`POST /api/v1/payments/usdc-risk-gate`)
```bash
curl -sS -X POST https://geomacro.live/api/v1/payments/usdc-risk-gate \
  -H "Content-Type: application/json" \
  -d '{"country_iso3":"CHL","destination_country_iso3":"DEU","category":"CRITICAL_MINERALS","tier":"COMPLEX"}'
```
Returns bilateral `corridor_matrix`, affected HS codes (`2836`, `2603`, `2613`), US IRA FEOC status, `supply_lead_time_delay_days`, `executive_playbook`, and `escalation_thresholds`.

### 3. Cross-Border Treasury & FX Settlement (`POST /api/v1/payments/usdc-risk-gate`)
```bash
curl -sS -X POST https://geomacro.live/api/v1/payments/usdc-risk-gate \
  -H "Content-Type: application/json" \
  -d '{"country_iso3":"NGA","category":"MACRO_FX","tier":"STANDARD"}'
```
Returns `settlement_currency`, `fx_convertibility_tier`, `fx_repatriation_delay_days`, `import_cover_alert_tier`, World Bank WDI (`CPI`, `GDP`, `Import Cover months`), and IMF WEO Debt/Current Account forecasts.

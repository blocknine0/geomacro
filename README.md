# GeoMacro

**Real-Time Geopolitical, Macroeconomic & Critical-Minerals Risk Gate for AI Agents, Traders, and Treasury Workflows.**

[Free Risk Gate Explorer](https://geomacro.live/risk-gate) · [Pricing & Custom Packs](https://geomacro.live/pricing) · [OpenAPI 3.1](https://geomacro.live/openapi.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.blocknine0/geomacro) · [Glama](https://glama.ai/mcp/connectors/io.github.blocknine0/geomacro) · [x402scan](https://www.x402scan.com/recipient/0x95ba71d21c41bda8bba9533f96d25f793e4137b5/resources) · [Security Policy](SECURITY.md)

GeoMacro gives autonomous agents, algo-trading bots, and cross-border payment pipelines a deterministic pre-execution check before capital moves. Instead of raw news feeds, GeoMacro delivers structured, explainable risk intelligence and **Ed25519-signed** advisory verdicts (`CONTINUE`, `REDUCE_LIMIT`, `REQUIRE_APPROVAL`, or `PAUSE`) across **Geopolitics**, **Macro / FX**, and **Critical Minerals**.

---

## High-Level Architecture

```mermaid
flowchart LR
  A[AI Agents, Traders & Treasury Systems] -->|MCP / OpenAPI / llms.txt| B[GeoMacro Discovery Layer]
  B -->|Free Interactive Check| C[Risk Gate Explorer]
  B -->|x402 v2 USDC: Base / Polygon / Arc| D[GeoMacro Risk Gate API]
  D -->|Ed25519-Signed Verdict| E[CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE]
  E -->|execution_authorized = false| F[Customer Policy & Execution]
```

* **Zero Raw Content Leakage:** GeoMacro never resells or exposes raw third-party article bodies or private source internals.
* **Fail-Closed by Default:** Stale, incomplete, or uncorroborated signals never authorize execution (`execution_authorized=false`).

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

### 2. Call the x402 v2 USDC Risk Gate
Pay per call in USDC (`$0.05` FOCUSED / `$0.15` STANDARD / `$0.25` COMPLEX) across **Base (`eip155:8453`)**, **Polygon (`eip155:137`)**, and **Arc (`eip155:5042`)**:

```bash
curl -sS "https://geomacro.live/api/v1/payments/usdc-risk-gate?country=IND&category=GEOPOLITICS&tier=BASIC&network=base"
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

## Pricing & Custom Enterprise Monthly Packs

* **Free Public Explorer:** Test live country and corridor checks at [geomacro.live/risk-gate](https://geomacro.live/risk-gate).
* **Pay-Per-Call (x402 v2 USDC):** `$0.05` FOCUSED · `$0.15` STANDARD · `$0.25` COMPLEX (`$0` on insufficient evidence).
* **Prepaid Team Packs:** `$15` / `$30` / `$60` at [geomacro.live/pricing](https://geomacro.live/pricing).
* **Custom Monthly Packs:** Need specific target countries, domains, or custom update cadence? Email **contact@geomacro.live** to design a monthly pack tailored to your workflow.

---

## Governance & Canonical Contract Boundary

GeoMacro operates on one governed intelligence foundation. Website, MCP, API, and x402 payment rails are delivery layers around the same intelligence state.

```text
Real-world evidence and data
  -> Normalize, classify and preserve provenance
  -> Structured intelligence state
  +-- Ask Geomacro - Live
  +-- Country Risk Object - Private Pilot --+
  +-- Corridor Risk Object - Private Pilot -+-> Risk Gate - Private Pilot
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

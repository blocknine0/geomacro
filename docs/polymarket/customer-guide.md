# GeoMacro for Polymarket

**The Independent Intelligence and Risk Layer for Prediction Markets.**

GeoMacro provides official-source-backed geopolitical, macroeconomic, and critical-minerals intelligence for prediction-market traders and automated AI agents. It does not execute trades, custody funds, or guarantee profitable outcomes (`execution_authorized: false`).

## What You Get

- **Market Discovery (Free)**: Map a Polymarket `market_id`, `slug`, or question to GeoMacro intelligence categories (`GEOPOLITICS`, `MACRO_FX`, `CRITICAL_MINERALS`), ISO3 countries, and maritime corridors.
- **Official-Source Intelligence**: Structured evidence from verified official publishers (central banks, trade bodies, government releases) with Ed25519-signed payloads.
- **Delta Cursors and Quote-Guard**: Pass `since_cursor` on repeat checks so unchanged state returns `delta.changed: false` (`$0.00`). Fresh official releases trigger `cancel_resting_orders: true` inside your configured freshness window.
- **Zero Charge on Insufficient Evidence**: Unmapped markets or requests lacking verified official evidence return `chargeable: false` (`$0.00`).

## Pricing (Existing Canonical x402 v2 USDC)

| Tier | Per-Call USDC | Intended Use |
| --- | --- | --- |
| `BASIC` | `$0.05` | Focused market check and Quote-Guard delta evaluation |
| `STANDARD` | `$0.15` | Full evidence-backed market intelligence report |
| `COMPLEX` | `$0.25` | Multi-source research and cross-domain analysis |

No auto-renewing subscription is required. Prepaid packs remain credit-based balances per the live GeoMacro pricing page.

## MCP Tools (Existing Server: `https://geomacro.live/api/mcp`)

- `search_prediction_markets` (Free discovery)
- `get_market_intelligence` (Paid via x402 v2 USDC when evidence is sufficient)
- `get_market_evidence` (Paid official evidence and conflict summary)
- `check_market_resolution_evidence` (Paid resolution-domain evidence readiness check)

## Boundaries and Eligibility

- Polymarket odds and prices are never treated as GeoMacro risk scores or independent factual evidence.
- Raw third-party article text and full upstream market responses are never persisted or redistributed.
- Users are responsible for complying with Polymarket geographic eligibility and applicable local rules.

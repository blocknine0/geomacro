# GeoMacro x Polymarket Architecture (Integration Branch)

All Polymarket integration work lands on `feat/polymarket-integration` via independent, reviewable PRs. Nothing in this track edits `main`, creates a second intelligence engine, adds a new D1 database, adds a second MCP server, or creates a parallel payment rail.

## Verified Existing Infrastructure (Reused)

| Component | Repository Path | Status | Action |
| --- | --- | --- | --- |
| Canonical Intelligence Query | `src/routes/api.v1.intelligence.query.ts` | Live | Reuse |
| Risk Gate | `src/routes/api.v1.risk-gate.ts` | Live | Reuse |
| Crypto-Macro Gate | `src/routes/api.v1.payments.crypto-macro-gate.ts` | Live (`MACRO_FX` + `USA` default) | Extend via thin adapter |
| x402 v2 USDC Rail | `src/routes/api.v1.payments.usdc-risk-gate.ts` | Live (`BASIC 0.05`, `STANDARD 0.15`, `COMPLEX 0.25`) | Reuse |
| Remote Streamable HTTP MCP | `src/routes/api.mcp.ts` | Live | Extend existing registry |
| Gamma API Source Entry | `config/operator-76-source-attribution-intake.v1.json` | Registered (`polymarket`) | Reconcile rights before prod |
| Gamma API Crosswalk Entry | `config/operator-country-source-crosswalk.v1.json` | Registered (`gamma-api.polymarket.com`) | Reuse (no duplicate polling) |

## Non-Overlap With Open PRs

- `#4440`: MCP buyer discovery and availability-first selection (do not duplicate discovery tools).
- `#4395`: USDC Risk Gate receipt attribution to signed delivery (do not add a parallel receipt ledger).
- `#4491` & `#4500`: Autonomous SEO audit foundation and GSC/Bing analytics hardening (reuse for distribution).

## Strict Boundaries

- Read-only intelligence only: `execution_authorized: false`.
- Prediction-market odds/prices are never used as GeoMacro risk scores or independent factual evidence.
- No raw third-party article or market-response redistribution.
- Commercial delivery of Polymarket-derived metadata requires rights/terms verification prior to production activation.
- Insufficient evidence results in `$0` charged.

## PR Roadmap (All Target `feat/polymarket-integration`)

1. **PR-1 (`feat/polymarket-readiness-audit`)**: Architecture, coverage matrix, and contract tests (this PR).
2. **PR-2 (`feat/polymarket-market-adapter`)**: Read-only on-demand Gamma API market discovery adapter (no aggressive polling).
3. **PR-3 (`feat/polymarket-intelligence`)**: Thin market-specific intelligence endpoint reusing canonical engine + Ed25519 signing.
4. **PR-4 (`feat/polymarket-paid-agent-tools`)**: Paid API + existing MCP tool extensions (`x402` v2 USDC, `$0` on insufficient evidence).
5. **PR-5 (`feat/polymarket-watchlist-monitor`)**: Continuous watchlist & delta monitoring reusing existing Cloudflare Worker + D1 control-plane.
6. **PR-6 (`feat/polymarket-customer-conversion`)**: `/polymarket` customer landing page, sample reports, and MCP docs.
7. **PR-7 (`feat/polymarket-monitoring-entitlements`)**: Conditional recurring billing only after real paid demand and entitlement verification.

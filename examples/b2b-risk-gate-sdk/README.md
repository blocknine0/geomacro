# GeoMacro B2B Pre-Execution Risk Gate Example

Drop-in, non-custodial geopolitical and macro corridor risk screening before stablecoin transfers, crypto payroll, DAO treasury approvals, or autonomous AI agent actions.

Zero runtime dependencies. Works in Node 18+, Bun, Cloudflare Workers, and Wagmi/Viem/Ethers backends.

## Payment Integration Patterns (Subject to Launch Authorization)

Do not ask retail wallet users to pay per transaction in a wallet popup. The patterns below describe the configured integration shape; pack funding and production real-money x402 settlement remain gated pending coordinated authorization.

1. **DApp Backend / Crypto Payroll / Safe Treasury (`gmk_live` API key):**
   When pack funding is enabled, your organization can buy a one-time credit pack (`$15`, `$30` for 4,000 credits, or `$60`) at `https://geomacro.live/pricing`. Your backend calls GeoMacro silently before showing the wallet confirmation screen. End users see the risk insight with zero checkout popup.
2. **AI Agent Wallets (x402 v2 auto-pay):**
   The x402 v2 implementation has payment-network support for Base, Polygon, Arc, X Layer, and BNB Smart Chain. Production real-money settlement remains gated; do not infer payment availability from this code example:
   - `FOCUSED`: `$0.05` (5 credits)
   - `STANDARD`: `$0.15` (15 credits)
   - `COMPLEX`: `$0.25` (25 credits)
   - `insufficient_evidence`: `$0` charge

## Quickstart

See `check-corridor-risk.mjs` for the complete zero-dependency helper:

- Pass `apiKey: process.env.GEOMACRO_API_KEY` for prepaid B2B backend / Safe treasury checks.
- Omit `apiKey` and pass `paymentHeader` for programmatic x402 v2 AI agent calls.
- On HTTP `402`, the helper returns `paymentRequired: true`, `checkoutUrl: "https://geomacro.live/pricing"`, and `paymentRequirements` from the `PAYMENT-REQUIRED` header.
- `executionAuthorized` is always `false`; your application or treasury policy makes the final decision and controls signing.

## Public Security & Verification Posture

- **OpenSSF Scorecard:** 7.4/10 (10/10 Vulnerabilities, SAST, Fuzzing, Dangerous-Workflow)
- **Self-Assessed Cloud Trust (CAIQ v4.1.0):** CSA STAR Level 1 self-assessment listed (Dec 14, 2026); not an independent certification.
- **NVIDIA SkillSpector v2.14.0:** `risk_score: 0/100` across 3 Official MCP Registry entries
- **MCP Package:** `geomacro-risk-gate-mcp` (13 tools)
- **Discovery Manifests:** `/.well-known/agent.json`, `/.well-known/x402.json`, `/openapi-x402.json`, `/llms.txt`

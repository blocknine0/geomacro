# GeoMacro Authentication & Agent Access Guide

GeoMacro is an autonomous, agent-native pre-execution Risk Gate API. **No user account, password, or OAuth login is required** for pay-per-call API access.

## 1. Authentication Method: x402 Pay-Per-Call (Permissionless)

AI agents authenticate and settle per call using cryptographic **x402** payments (USDC / USDt0) with zero registration friction:

1. **Discover pricing and payment requirements** via a standard unauthenticated request:
   - `GET https://geomacro.live/api/v1/payments/usdc-risk-gate` (Base `eip155:8453`, Polygon `eip155:137`, Arc `eip155:5042`)
   - `GET https://geomacro.live/api/v1/payments/xlayer-risk-gate` (X Layer `eip155:196`)
2. The server responds with **`HTTP 402 Payment Required`** and machine-readable payment instructions.
3. Sign and attach the x402 payment header (`PAYMENT-SIGNATURE` / `X-PAYMENT`) and retry the request to receive the Ed25519-signed GeoMacro Risk Object (GRO).

## 2. Pricing Tiers

- **BASIC (`$0.15`)**: Rapid country/category pulse and baseline signal check (`15` credits).
- **STANDARD (`$0.20`)**: Signed GeoMacro Risk Object (`GRO`) with `corroboration_verified` status (`20` credits).
- **COMPLEX (`$0.30`)**: Extended multi-corridor / complex risk assessment (`30` credits).
- **Insufficient evidence**: **`$0`** (no charge when evidence is insufficient).
- **Monthly Packs**: `$15`, `$30`, and `$60` options documented at `https://geomacro.live/pricing`.

## 3. Machine-Readable Discovery Endpoints

- **OpenAPI Spec**: `https://geomacro.live/openapi-x402.json`
- **x402 Discovery**: `https://geomacro.live/.well-known/x402`
- **MCP Server (`13` tools)**: `https://geomacro.live/api/mcp` and `https://geomacro.live/.well-known/mcp/server-card.json`
- **ERC-8004 On-Chain Identity (Base Agent ID `1233018`)**: `https://geomacro.live/.well-known/agent-registration.json`

## 4. Enterprise / Support Contact

For monthly pack keys or custom corridor inquiries, contact `support@geomacro.live`.

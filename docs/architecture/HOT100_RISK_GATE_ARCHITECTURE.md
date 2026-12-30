# GeoMacro Hot 100+ Risk Gate Architecture & Verification

GeoMacro provides a pre-action geopolitical, macro/FX, and critical minerals risk gate covering **100+ countries** across three core domains mapped into the Risk Gate v2 taxonomy:

- `GEOPOLITICS` -> `geopolitical_security`
- `MACRO_FX` -> `macro_monetary`
- `CRITICAL_MINERALS` -> `energy_commodities`

Private country pin lists, raw feed registries, and ingestion schedules remain strictly private. Only aggregated, verifiable, English-normalized risk outputs are exposed across GeoMacro's public surfaces.

## Four-Layer Signal Pipeline

### 1. English Normalization & Noise Filtering
Every incoming headline from non-English local, macro, central bank, and commodities feeds is normalized into English prior to classification and scoring. Sports, entertainment, and lifestyle noise are filtered before scoring, and unmatched headlines do not fall back into `GEOPOLITICS`. Original titles are retained in private audit storage for provenance verification.

### 2. Strict Native Publisher Clocks
Freshness calculations accept only native publisher timestamps (`pubDate`, `published`, or `dc:date`). Synthetic collection times and Atom `<updated>` fallback clocks are excluded from freshness scoring.

### 3. Multi-Source Corroboration & Recency Decay
Implemented in `src/lib/risk-gate-mesh-adapter.ts`:

- **Coverage states:**
  - `FULL`: `>= 3` independent outlets and `>= 3` corroborated items
  - `PARTIAL`: `>= 2` independent outlets
  - `LIMITED`: `1` item (single-source signal, reduced confidence)
  - `INSUFFICIENT`: `0` fresh items (explicitly reported rather than padded)
- **Recency-decayed confidence (`0.00` to `1.00`):** Base confidence scales with independent outlet count (`3+ -> 0.90`, `2 -> 0.72`, `1 -> 0.45`, `0 -> 0.15`) and decays by newest native publisher age (`<= 6h -> 1.00x`, `<= 24h -> 0.85x`, `<= 72h -> 0.60x`, older/missing -> `0.35x`).
- **Calibrated score (`0` to `100`):** Combines independent outlet breadth (`max 50`) and item volume (`max 50`), scaled by native recency. Delta tracking (`previous_score`, `delta`) captures both escalation spikes and quiet recovery.

### 4. Tamper-Evident Attestation & Safety Invariants
Implemented in `src/risk/hot100Attestation.ts` and `scripts/ops/sync-hot100-mesh-bundle.mjs`:

- Validates `>= 100` unique ISO3 countries and all 3 categories per country
- Requires `english_normalized: true`
- Requires valid 64-hex `evidence_sha256` digests per cell
- Hard-enforces `execution_authorized: false` (advisory risk signal only; never authorizes autonomous fund movement)
- Syncs via single-GET read-only pull (`GEOMACRO_NEWS_MESH_READ_TOKEN`), keeping private source directories isolated with `$0.00` extra edge compute overhead

## Live Access & Verification Surfaces

- **Manifest:** `https://geomacro.live/.well-known/x402.json` (`x402Version: 2`)
- **Primary x402 Risk Gate:** `https://geomacro.live/api/v1/payments/usdc-risk-gate` (`PAYMENT-REQUIRED` header optimized to `2,888` Base64 bytes across Base, Polygon, Arc, and BSC)
- **Metered API Keys (`gmk_live`), MCP (`geomacro-risk-gate-mcp`), and Pre-Action Guard (`https://guard.geomacro.live`)** consume the same normalized Risk Gate contract

## Security & Release Gates

All changes pass GeoMacro's CI gates before merging to `main`, including CodeQL security scanning, dependency advisory enforcement (`bun audit`, `0` known vulnerabilities), database schema safety, million-agent security gate, live x402 prelaunch safety, and website lock verification.

import fs from "node:fs";
import path from "node:path";
import { fetchPerpsStress } from "./adapters/perps.mjs";
import { fetchOptionsStress } from "./adapters/options.mjs";
import { fetchDefiRisk } from "./adapters/defi.mjs";
import { fetchOnchainAndSentiment } from "./adapters/onchain.mjs";
import { scoreCryptoMacroGate } from "./score.mjs";

const [perps, options, defi, onchain] = await Promise.all([
  fetchPerpsStress(),
  fetchOptionsStress(),
  fetchDefiRisk(),
  fetchOnchainAndSentiment()
]);

const endpointStatus = {
  hyperliquid_meta: Boolean(perps.hl_assets_count > 0),
  okx_btc_funding: perps.okx?.BTC?.funding_rate !== null && perps.okx?.BTC?.funding_rate !== undefined,
  okx_btc_oi: perps.okx?.BTC?.oi_usd !== null && perps.okx?.BTC?.oi_usd !== undefined,
  deribit_options: Boolean(options.by_currency?.BTC?.ok),
  defillama_stablecoins: Boolean(defi.endpoints_ok?.stablecoins),
  defillama_stablecoinchains: Boolean(defi.endpoints_ok?.stablecoinchains),
  defillama_fees: Boolean(defi.endpoints_ok?.protocol_fees),
  defillama_yields: Boolean(defi.endpoints_ok?.yields),
  defillama_hacks: Boolean(defi.endpoints_ok?.hacks),
  mempool_fees: Boolean(onchain.endpoints_ok?.fees),
  mempool_difficulty: Boolean(onchain.endpoints_ok?.difficulty),
  mempool_hashrate_1m: Boolean(onchain.endpoints_ok?.hashrate_1m),
  fear_greed: Boolean(onchain.endpoints_ok?.fear_greed)
};

const totalOk = Object.values(endpointStatus).filter(Boolean).length;
const gate = scoreCryptoMacroGate({ perps, options, defi, onchain });

const snapshot = {
  generated_at: new Date().toISOString(),
  mode: "offline_premium_draft_not_live",
  endpoint_coverage: `${totalOk}/13`,
  endpoint_status: endpointStatus,
  gate,
  pillars: { perps, options, defi, onchain }
};

const outDir = path.join(process.cwd(), "reports");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "crypto-macro-snapshot.json"), JSON.stringify(snapshot, null, 2) + "\n");
console.log(JSON.stringify({
  endpoint_coverage: snapshot.endpoint_coverage,
  endpoint_status: endpointStatus,
  gate,
  highlights: {
    hl_assets: perps.hl_assets_count,
    okx_btc_oi_usd: perps.okx?.BTC?.oi_usd,
    deribit_btc_iv: options.by_currency?.BTC?.avg_mark_iv,
    deribit_eth_iv: options.by_currency?.ETH?.avg_mark_iv,
    total_daily_protocol_fees_usd: defi.total_daily_protocol_fees_usd,
    yield_pools_count: defi.yield_pools_count,
    top_stablecoin_chains: defi.top_stablecoin_chains?.slice(0, 3),
    btc_hashrate_eh_s: onchain.current_hashrate_eh_s,
    fear_greed: `${onchain.fear_greed_value} (${onchain.fear_greed_label})`
  }
}, null, 2));

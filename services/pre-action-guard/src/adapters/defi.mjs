export async function fetchDefiRisk({ fetchImpl = fetch } = {}) {
  const out = {
    ok: false,
    source: "defillama",
    endpoints_ok: {
      stablecoins: false,
      stablecoinchains: false,
      protocol_fees: false,
      yields: false,
      hacks: false
    },
    stablecoin_depegs: [],
    top_stablecoin_chains: [],
    total_daily_protocol_fees_usd: null,
    top_fee_protocols: [],
    yield_pools_count: 0,
    top_yield_pools: [],
    recent_hacks_30d: 0,
    recent_hacks_usd_30d: 0
  };
  try {
    const [stRes, chRes, feeRes, yRes, hRes] = await Promise.all([
      fetchImpl("https://stablecoins.llama.fi/stablecoins?includePrices=true", { signal: AbortSignal.timeout(12000) }),
      fetchImpl("https://stablecoins.llama.fi/stablecoinchains", { signal: AbortSignal.timeout(12000) }),
      fetchImpl("https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyFees", { signal: AbortSignal.timeout(12000) }),
      fetchImpl("https://yields.llama.fi/pools", { signal: AbortSignal.timeout(15000) }),
      fetchImpl("https://api.llama.fi/hacks", { signal: AbortSignal.timeout(12000) })
    ]);

    if (stRes.ok) {
      out.endpoints_ok.stablecoins = true;
      const d = await stRes.json();
      const assets = Array.isArray(d?.peggedAssets) ? d.peggedAssets : [];
      const topUsd = assets.filter((a) => String(a.pegType || "") === "peggedUSD").slice(0, 10);
      out.stablecoin_depegs = topUsd
        .filter((a) => typeof a.price === "number" && a.price > 0 && a.price < 0.99)
        .map((a) => ({ symbol: a.symbol, name: a.name, price: Number(a.price.toFixed(4)) }));
    }

    if (chRes.ok) {
      out.endpoints_ok.stablecoinchains = true;
      const chains = await chRes.json();
      out.top_stablecoin_chains = (Array.isArray(chains) ? chains : [])
        .map((c) => ({ name: c.name, total_usd: Math.round(Number(c.totalCirculatingUSD?.peggedUSD || 0)) }))
        .sort((a, b) => b.total_usd - a.total_usd)
        .slice(0, 5);
    }

    if (feeRes.ok) {
      out.endpoints_ok.protocol_fees = true;
      const f = await feeRes.json();
      out.total_daily_protocol_fees_usd = f.total24h ? Math.round(Number(f.total24h)) : null;
      out.top_fee_protocols = (Array.isArray(f.protocols) ? f.protocols : [])
        .filter((p) => typeof p.total24h === "number")
        .sort((a, b) => b.total24h - a.total24h)
        .slice(0, 5)
        .map((p) => ({ name: p.name, daily_fees_usd: Math.round(p.total24h) }));
    }

    if (yRes.ok) {
      out.endpoints_ok.yields = true;
      const y = await yRes.json();
      const pools = Array.isArray(y?.data) ? y.data : [];
      out.yield_pools_count = pools.length;
      out.top_yield_pools = pools
        .filter((p) => Number(p.tvlUsd || 0) >= 50_000_000 && typeof p.apy === "number")
        .sort((a, b) => b.tvlUsd - a.tvlUsd)
        .slice(0, 5)
        .map((p) => ({ project: p.project, chain: p.chain, symbol: p.symbol, tvl_usd: Math.round(p.tvlUsd), apy: Number(p.apy.toFixed(2)) }));
    }

    if (hRes.ok) {
      out.endpoints_ok.hacks = true;
      const hacks = await hRes.json();
      const cutoffSec = Math.floor(Date.now() / 1000) - 30 * 86400;
      const recent = (Array.isArray(hacks) ? hacks : []).filter((h) => Number(h.date || 0) >= cutoffSec);
      out.recent_hacks_30d = recent.length;
      out.recent_hacks_usd_30d = Math.round(recent.reduce((sum, h) => sum + Number(h.amount || 0), 0));
    }

    out.ok = Object.values(out.endpoints_ok).some(Boolean);
  } catch (err) {
    out.error = String(err?.message || err);
  }
  return out;
}

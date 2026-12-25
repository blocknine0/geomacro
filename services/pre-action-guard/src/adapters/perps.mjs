async function fetchOkxAsset(instId, markPx, fetchImpl) {
  const [fundRes, oiRes] = await Promise.all([
    fetchImpl(`https://www.okx.com/api/v5/public/funding-rate?instId=${instId}`, {
      headers: { "User-Agent": "crypto-macro-gate/0.2" },
      signal: AbortSignal.timeout(10000)
    }),
    fetchImpl(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${instId}`, {
      headers: { "User-Agent": "crypto-macro-gate/0.2" },
      signal: AbortSignal.timeout(10000)
    })
  ]);
  let funding_rate = null;
  let oi_usd = null;
  if (fundRes.ok) {
    const f = await fundRes.json();
    const row = f?.data?.[0];
    if (row?.fundingRate !== undefined) funding_rate = Number(row.fundingRate);
  }
  if (oiRes.ok) {
    const oi = await oiRes.json();
    const row = oi?.data?.[0];
    if (row?.oiUsd !== undefined) oi_usd = Number(row.oiUsd);
    else if (row?.oiCcy !== undefined && markPx) oi_usd = Number(row.oiCcy) * markPx;
  }
  return { instId, funding_rate, oi_usd, ok: Boolean(fundRes.ok && oiRes.ok) };
}

export async function fetchPerpsStress({ fetchImpl = fetch } = {}) {
  const out = {
    ok: false,
    source: ["hyperliquid", "okx"],
    hl_assets_count: 0,
    hl_top: {},
    okx: {},
    btc_funding_rate: null,
    btc_oi_usd: null
  };
  try {
    const hlRes = await fetchImpl("https://api.hyperliquid.xyz/info", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "crypto-macro-gate/0.2" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      signal: AbortSignal.timeout(10000)
    });

    if (hlRes.ok) {
      const hl = await hlRes.json();
      if (Array.isArray(hl) && Array.isArray(hl[0]?.universe) && Array.isArray(hl[1])) {
        out.hl_assets_count = hl[0].universe.length;
        for (const sym of ["BTC", "ETH", "SOL"]) {
          const idx = hl[0].universe.findIndex((u) => u.name === sym);
          if (idx >= 0 && hl[1][idx]) {
            out.hl_top[sym] = {
              funding: Number(hl[1][idx].funding),
              open_interest: Number(hl[1][idx].openInterest),
              mark_px: Number(hl[1][idx].markPx)
            };
          }
        }
      }
    }

    const [btc, eth, sol] = await Promise.all([
      fetchOkxAsset("BTC-USDT-SWAP", out.hl_top.BTC?.mark_px, fetchImpl),
      fetchOkxAsset("ETH-USDT-SWAP", out.hl_top.ETH?.mark_px, fetchImpl),
      fetchOkxAsset("SOL-USDT-SWAP", out.hl_top.SOL?.mark_px, fetchImpl)
    ]);
    out.okx = { BTC: btc, ETH: eth, SOL: sol };
    out.btc_funding_rate = btc.funding_rate;
    out.btc_oi_usd = btc.oi_usd;
    out.ok = Boolean(out.hl_assets_count > 0 || btc.ok);
  } catch (err) {
    out.error = String(err?.message || err);
  }
  return out;
}

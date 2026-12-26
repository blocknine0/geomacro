function parseLastFredCsvValue(csvText) {
  const lines = String(csvText || "").trim().split(/\r?\n/).slice(1);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const [date, val] = lines[i].split(",");
    if (val && val !== "." && !Number.isNaN(Number(val))) {
      return { date, value: Number(val) };
    }
  }
  return null;
}

function recentDates(maxDaysBack = 6) {
  const out = [];
  const d = new Date();
  for (let i = 0; i <= maxDaysBack; i += 1) {
    const copy = new Date(d.getTime() - i * 86400_000);
    const dow = copy.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const yyyy = copy.getUTCFullYear();
    const mm = String(copy.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(copy.getUTCDate()).padStart(2, "0");
    out.push(`${yyyy}${mm}${dd}`);
  }
  return out;
}

export async function fetchStocksHiddenLayer({ fetchImpl = fetch, ticker = "NVDA" } = {}) {
  const out = {
    ok: false,
    ticker: ticker.toUpperCase(),
    endpoints_ok: {
      sec_edgar: false,
      finra_regsho: false,
      fred_vixcls: false,
      fred_dgs10: false,
      fred_t10y2y: false
    },
    sec_recent_8k_form4_hits: 0,
    finra_short_volume_ratio: null,
    finra_date: null,
    fred: { VIXCLS: null, DGS10: null, T10Y2Y: null }
  };

  const secUrl = `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(out.ticker)}&forms=8-K,4`;
  const fredSince = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
  const fredHeaders = { "User-Agent": "GeoMacroResearch/1.0 (contact@geomacro.live)", "Accept": "text/csv" };
  const [secRes, vixRes, dgsRes, t10Res] = await Promise.allSettled([
    fetchImpl(secUrl, {
      headers: { "User-Agent": "GeoMacroResearch/1.0 (contact@geomacro.live)", "Accept": "application/json" },
      signal: AbortSignal.timeout(10000)
    }),
    fetchImpl(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=VIXCLS&cosd=${fredSince}`, { headers: fredHeaders, signal: AbortSignal.timeout(10000) }),
    fetchImpl(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=${fredSince}`, { headers: fredHeaders, signal: AbortSignal.timeout(10000) }),
    fetchImpl(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=T10Y2Y&cosd=${fredSince}`, { headers: fredHeaders, signal: AbortSignal.timeout(10000) })
  ]);

  if (secRes.status === "fulfilled" && secRes.value.ok) {
    out.endpoints_ok.sec_edgar = true;
    try {
      const d = await secRes.value.json();
      out.sec_recent_8k_form4_hits = Number(d?.hits?.total?.value ?? 0);
    } catch {}
  }

  if (vixRes.status === "fulfilled" && vixRes.value.ok) {
    const p = parseLastFredCsvValue(await vixRes.value.text());
    if (p) {
      out.endpoints_ok.fred_vixcls = true;
      out.fred.VIXCLS = p;
    }
  }
  if (dgsRes.status === "fulfilled" && dgsRes.value.ok) {
    const p = parseLastFredCsvValue(await dgsRes.value.text());
    if (p) {
      out.endpoints_ok.fred_dgs10 = true;
      out.fred.DGS10 = p;
    }
  }
  if (t10Res.status === "fulfilled" && t10Res.value.ok) {
    const p = parseLastFredCsvValue(await t10Res.value.text());
    if (p) {
      out.endpoints_ok.fred_t10y2y = true;
      out.fred.T10Y2Y = p;
    }
  }

  for (const ds of recentDates(5)) {
    try {
      const r = await fetchImpl(`https://cdn.finra.org/equity/regsho/daily/CNMSshvol${ds}.txt`, {
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) continue;
      const txt = await r.text();
      out.endpoints_ok.finra_regsho = true;
      out.finra_date = ds;
      const line = txt.split(/\r?\n/).find((l) => l.includes(`|${out.ticker}|`));
      if (line) {
        const parts = line.split("|");
        const shortVol = Number(parts[2]);
        const totalVol = Number(parts[4]);
        if (totalVol > 0) {
          out.finra_short_volume_ratio = Number((shortVol / totalVol).toFixed(4));
        }
      }
      break;
    } catch {}
  }

  out.ok = Object.values(out.endpoints_ok).filter(Boolean).length >= 2;
  return out;
}

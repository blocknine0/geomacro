export type LiveMacroFeedSnapshot = {
  world_bank_wdi: {
    source: string;
    cpi_inflation_pct: number | null;
    cpi_year: string | null;
    real_gdp_growth_pct: number | null;
    gdp_year: string | null;
    import_cover_months: number | null;
    import_cover_year: string | null;
  } | null;
  ecb_daily_fx: {
    source: string;
    reference_date: string | null;
    currency: string;
    fx_per_usd: number | null;
  } | null;
  imf_weo: {
    source: string;
    govt_debt_pct_gdp_2025: number | null;
    govt_debt_pct_gdp_2026: number | null;
    current_account_pct_gdp_2025: number | null;
    current_account_pct_gdp_2026: number | null;
  } | null;
  us_treasury_benchmark: {
    source: string;
    record_date: string | null;
    treasury_bills_pct: number | null;
    treasury_notes_pct: number | null;
  } | null;
  crypto_macro_liquidity: {
    source: string;
    btc_usd: number | null;
    btc_change_pct: number | null;
    eth_usd: number | null;
    eth_change_pct: number | null;
    sol_usd: number | null;
    sol_change_pct: number | null;
    usdc_usd: number | null;
    usdc_peg_deviation_bps: number | null;
    usdt_usd: number | null;
    usdt_peg_deviation_bps: number | null;
    crypto_risk_regime: "CALM" | "ELEVATED_VOLATILITY" | "DEPEG_OR_SHOCK";
  } | null;
};

export type LiveRegulatoryNotice = {
  document_number: string | null;
  publication_date: string | null;
  title: string | null;
  html_url: string | null;
};


export async function fetchPaidLiveStateDeptAdvisory(input: {
  countryAliases: readonly string[];
  fetcher: typeof fetch;
}): Promise<{
  source: string;
  advisory_level: number | null;
  advisory_title: string | null;
  published_at: string | null;
} | null> {
  try {
    if (input.countryAliases.length === 0) return null;
    const res = await input.fetcher("https://travel.state.gov/_res/rss/TAsTWs.xml", {
      method: "GET",
      redirect: "manual",
      headers: { accept: "application/xml,text/xml", "user-agent": "GeoMacroRiskGate/1.0" },
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const aliases = input.countryAliases.map((a) => a.toUpperCase());
    for (const itemMatch of xml.matchAll(/<item>([\s\S]*?)<\/item>/gu)) {
      const block = itemMatch[1];
      const titleM = block.match(/<title>([\s\S]*?)<\/title>/u);
      const title = titleM ? titleM[1].replace(/<!\[CDATA\[|\]\]>/gu, "").trim() : "";
      if (!title) continue;
      const upperTitle = title.toUpperCase();
      if (!aliases.some((a) => upperTitle.startsWith(a) || upperTitle.includes(" " + a + " ") || upperTitle.includes(a + " -"))) {
        continue;
      }
      const levelM = title.match(/Level\s+([1-4])/iu);
      const dateM = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/u);
      return {
        source: "US Dept of State Travel & Security Advisories",
        advisory_level: levelM ? Number(levelM[1]) : null,
        advisory_title: title,
        published_at: dateM ? dateM[1].trim() : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}


async function fetchCryptoMacroLiquidity(fetcher: typeof fetch) {
  try {
    const res = await fetcher("https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD,SOLUSD,USDCUSD,USDTZUSD", {
      method: "GET", redirect: "manual", headers: { accept: "application/json" }, signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { error?: unknown[]; result?: Record<string, { c?: string[]; o?: string }> };
    if (Array.isArray(body?.error) && body.error.length > 0) return null;
    const r = body?.result ?? {};
    const parsePair = (key: string, dec: number) => {
      const last = Number(r[key]?.c?.[0]), open = Number(r[key]?.o);
      const price = Number.isFinite(last) && last > 0 ? Number(last.toFixed(dec)) : null;
      const pct = Number.isFinite(last) && Number.isFinite(open) && open > 0 ? Number((((last - open) / open) * 100).toFixed(2)) : null;
      return { price, pct };
    };
    const btc = parsePair("XXBTZUSD", 2), eth = parsePair("XETHZUSD", 2), sol = parsePair("SOLUSD", 2);
    const usdc = parsePair("USDCUSD", 4), usdt = parsePair("USDTZUSD", 4);
    const usdcBps = usdc.price !== null ? Math.round(Math.abs(usdc.price - 1) * 10000) : null;
    const usdtBps = usdt.price !== null ? Math.round(Math.abs(usdt.price - 1) * 10000) : null;
    const regime = (usdcBps !== null && usdcBps >= 50) || (usdtBps !== null && usdtBps >= 100) || (btc.pct !== null && Math.abs(btc.pct) >= 8)
      ? "DEPEG_OR_SHOCK" : (btc.pct !== null && Math.abs(btc.pct) >= 3.5) || (eth.pct !== null && Math.abs(eth.pct) >= 5) ? "ELEVATED_VOLATILITY" : "CALM";
    return { source: "Kraken Public Market Ticker", btc_usd: btc.price, btc_change_pct: btc.pct, eth_usd: eth.price, eth_change_pct: eth.pct, sol_usd: sol.price, sol_change_pct: sol.pct, usdc_usd: usdc.price, usdc_peg_deviation_bps: usdcBps, usdt_usd: usdt.price, usdt_peg_deviation_bps: usdtBps, crypto_risk_regime: regime as "CALM" | "ELEVATED_VOLATILITY" | "DEPEG_OR_SHOCK" };
  } catch { return null; }
}

async function fetchUsTreasuryBenchmark(fetcher: typeof fetch) {
  try {
    const url = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page%5Bsize%5D=4";
    const res = await fetcher(url, {
      method: "GET",
      redirect: "manual",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const rows = Array.isArray(body?.data) ? body.data : [];
    if (rows.length === 0) return null;
    let bills: number | null = null;
    let notes: number | null = null;
    let recordDate: string | null = null;
    for (const r of rows) {
      if (!recordDate && typeof r?.record_date === "string") recordDate = r.record_date;
      const desc = String(r?.security_desc ?? "");
      const rate = Number(r?.avg_interest_rate_amt);
      if (desc === "Treasury Bills" && Number.isFinite(rate)) bills = rate;
      if (desc === "Treasury Notes" && Number.isFinite(rate)) notes = rate;
    }
    return {
      source: "US Treasury Fiscal Data API",
      record_date: recordDate,
      treasury_bills_pct: bills,
      treasury_notes_pct: notes,
    };
  } catch {
    return null;
  }
}

export async function fetchPaidLiveRegulatoryNotices(input: {
  fetcher: typeof fetch;
}): Promise<{ source: string; latest_notices: LiveRegulatoryNotice[] } | null> {
  try {
    const url =
      "https://www.federalregister.gov/api/v1/documents.json" +
      "?conditions%5Bagencies%5D%5B%5D=foreign-assets-control-office" +
      "&conditions%5Bagencies%5D%5B%5D=industry-and-security-bureau" +
      "&per_page=3" +
      "&fields%5B%5D=title&fields%5B%5D=publication_date&fields%5B%5D=document_number&fields%5B%5D=html_url";
    const res = await input.fetcher(url, {
      method: "GET",
      redirect: "manual",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const rows = Array.isArray(body?.results) ? body.results : [];
    return {
      source: "US Federal Register (OFAC & BIS)",
      latest_notices: rows.slice(0, 3).map((r) => ({
        document_number: typeof r?.document_number === "string" ? r.document_number : null,
        publication_date: typeof r?.publication_date === "string" ? r.publication_date : null,
        title: typeof r?.title === "string" ? r.title : null,
        html_url: typeof r?.html_url === "string" ? r.html_url : null,
      })),
    };
  } catch {
    return null;
  }
}

async function fetchImfSeries(indicator: string, isoUpper: string, fetcher: typeof fetch) {
  try {
    const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(indicator)}?periods=2025,2026`;
    const res = await fetcher(url, {
      method: "GET",
      redirect: "manual",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { values?: Record<string, Record<string, Record<string, number>>> };
    const countryObj = body?.values?.[indicator]?.[isoUpper];
    if (!countryObj || typeof countryObj !== "object") return null;
    const y2025 = typeof countryObj["2025"] === "number" && Number.isFinite(countryObj["2025"]) ? Number(countryObj["2025"].toFixed(2)) : null;
    const y2026 = typeof countryObj["2026"] === "number" && Number.isFinite(countryObj["2026"]) ? Number(countryObj["2026"].toFixed(2)) : null;
    return { y2025, y2026 };
  } catch {
    return null;
  }
}

export async function fetchPaidLiveMacroSnapshot(input: {
  countryIso3: string;
  currency: string;
  fetcher: typeof fetch;
}): Promise<LiveMacroFeedSnapshot> {
  const iso = input.countryIso3.toLowerCase();
  const isoUpper = input.countryIso3.toUpperCase();
  const ccy = input.currency.toUpperCase();

  const wdiPromise = (async () => {
    try {
      const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/FP.CPI.TOTL.ZG;NY.GDP.MKTP.KD.ZG;FI.RES.TOTL.MO?source=2&format=json&mrnev=1`;
      const res = await input.fetcher(url, {
        method: "GET",
        redirect: "manual",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(1200),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as unknown;
      if (!Array.isArray(body) || !Array.isArray(body[1])) return null;
      let cpi: number | null = null;
      let cpiYear: string | null = null;
      let gdp: number | null = null;
      let gdpYear: string | null = null;
      let reserves: number | null = null;
      let reservesYear: string | null = null;
      for (const row of body[1] as Array<Record<string, unknown>>) {
        const ind = (row?.indicator as { id?: string } | undefined)?.id;
        const val = typeof row?.value === "number" && Number.isFinite(row.value) ? Number(row.value.toFixed(2)) : null;
        const yr = typeof row?.date === "string" ? row.date : null;
        if (ind === "FP.CPI.TOTL.ZG" && val !== null) { cpi = val; cpiYear = yr; }
        if (ind === "NY.GDP.MKTP.KD.ZG" && val !== null) { gdp = val; gdpYear = yr; }
        if (ind === "FI.RES.TOTL.MO" && val !== null) { reserves = val; reservesYear = yr; }
      }
      return {
        source: "World Bank WDI (CC-BY-4.0)",
        cpi_inflation_pct: cpi,
        cpi_year: cpiYear,
        real_gdp_growth_pct: gdp,
        gdp_year: gdpYear,
        import_cover_months: reserves,
        import_cover_year: reservesYear,
      };
    } catch {
      return null;
    }
  })();

  const ecbPromise = (async () => {
    try {
      if (ccy === "USD") {
        return { source: "ECB Daily Reference Rates", reference_date: null, currency: "USD", fx_per_usd: 1.0 };
      }
      const res = await input.fetcher("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", {
        method: "GET",
        redirect: "manual",
        headers: { accept: "application/xml,text/xml" },
        signal: AbortSignal.timeout(1200),
      });
      if (!res.ok) return null;
      const xml = await res.text();
      const dateMatch = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/u);
      const rates = new Map<string, number>();
      for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/gu)) {
        const v = Number(m[2]);
        if (Number.isFinite(v) && v > 0) rates.set(m[1], v);
      }
      const usdPerEur = rates.get("USD") ?? NaN;
      if (!Number.isFinite(usdPerEur) || usdPerEur <= 0) return null;
      if (ccy === "EUR") {
        return {
          source: "ECB Daily Reference Rates",
          reference_date: dateMatch?.[1] ?? null,
          currency: "EUR",
          fx_per_usd: Number((1 / usdPerEur).toFixed(4)),
        };
      }
      const ccyPerEur = rates.get(ccy) ?? NaN;
      if (!Number.isFinite(ccyPerEur) || ccyPerEur <= 0) return null;
      return {
        source: "ECB Daily Reference Rates",
        reference_date: dateMatch?.[1] ?? null,
        currency: ccy,
        fx_per_usd: Number((ccyPerEur / usdPerEur).toFixed(4)),
      };
    } catch {
      return null;
    }
  })();

  const debtPromise = fetchImfSeries("GGXWDG_NGDP", isoUpper, input.fetcher);
  const caPromise = fetchImfSeries("BCA_NGDPD", isoUpper, input.fetcher);
  const treasuryPromise = fetchUsTreasuryBenchmark(input.fetcher);
  const cryptoPromise = fetchCryptoMacroLiquidity(input.fetcher);

  const [wdi, ecb, debt, ca, us_treasury_benchmark, crypto_macro_liquidity] = await Promise.all([wdiPromise, ecbPromise, debtPromise, caPromise, treasuryPromise, cryptoPromise]);
  const imf_weo = debt || ca
    ? {
        source: "IMF DataMapper WEO",
        govt_debt_pct_gdp_2025: debt?.y2025 ?? null,
        govt_debt_pct_gdp_2026: debt?.y2026 ?? null,
        current_account_pct_gdp_2025: ca?.y2025 ?? null,
        current_account_pct_gdp_2026: ca?.y2026 ?? null,
      }
    : null;
  return { world_bank_wdi: wdi, ecb_daily_fx: ecb, imf_weo, us_treasury_benchmark, crypto_macro_liquidity };
}

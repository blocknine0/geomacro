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
};

export async function fetchPaidLiveMacroSnapshot(input: {
  countryIso3: string;
  currency: string;
  fetcher: typeof fetch;
}): Promise<LiveMacroFeedSnapshot> {
  const iso = input.countryIso3.toLowerCase();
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

  const [wdi, ecb] = await Promise.all([wdiPromise, ecbPromise]);
  return { world_bank_wdi: wdi, ecb_daily_fx: ecb };
}

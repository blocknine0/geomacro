async function fetchDeribitCurrency(currency, fetchImpl) {
  const url = `https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${encodeURIComponent(currency)}&kind=option`;
  const res = await fetchImpl(url, {
    headers: { "User-Agent": "crypto-macro-gate/0.2" },
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) return { ok: false, currency, contracts: 0, avg_mark_iv: null, total_oi: 0, put_call_oi_ratio: null };

  const d = await res.json();
  const list = Array.isArray(d?.result) ? d.result : [];
  let ivSum = 0;
  let ivCount = 0;
  let putOi = 0;
  let callOi = 0;
  let totalOi = 0;

  for (const item of list) {
    const oi = Number(item.open_interest || 0);
    totalOi += oi;
    if (typeof item.mark_iv === "number" && item.mark_iv > 0) {
      ivSum += item.mark_iv;
      ivCount += 1;
    }
    if (String(item.instrument_name || "").endsWith("-P")) putOi += oi;
    if (String(item.instrument_name || "").endsWith("-C")) callOi += oi;
  }

  return {
    ok: list.length > 0,
    currency,
    contracts: list.length,
    avg_mark_iv: ivCount > 0 ? Number((ivSum / ivCount).toFixed(2)) : null,
    total_oi: Number(totalOi.toFixed(2)),
    put_call_oi_ratio: callOi > 0 ? Number((putOi / callOi).toFixed(3)) : null
  };
}

export async function fetchOptionsStress({ fetchImpl = fetch } = {}) {
  try {
    const [btc, eth] = await Promise.all([
      fetchDeribitCurrency("BTC", fetchImpl),
      fetchDeribitCurrency("ETH", fetchImpl)
    ]);
    return {
      ok: Boolean(btc.ok || eth.ok),
      source: "deribit",
      currency: "BTC",
      contracts: btc.contracts,
      avg_mark_iv: btc.avg_mark_iv,
      total_oi: btc.total_oi,
      put_call_oi_ratio: btc.put_call_oi_ratio,
      by_currency: { BTC: btc, ETH: eth }
    };
  } catch (err) {
    return { ok: false, source: "deribit", error: String(err?.message || err) };
  }
}

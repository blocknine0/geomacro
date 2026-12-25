export async function fetchOnchainAndSentiment({ fetchImpl = fetch } = {}) {
  const out = {
    ok: false,
    source: ["mempool.space", "alternative.me"],
    endpoints_ok: {
      fees: false,
      difficulty: false,
      hashrate_1m: false,
      fear_greed: false
    },
    fastest_fee_sat_vb: null,
    half_hour_fee_sat_vb: null,
    difficulty_progress_pct: null,
    difficulty_est_change_pct: null,
    current_hashrate_eh_s: null,
    hashrate_points_1m: 0,
    fear_greed_value: null,
    fear_greed_label: null
  };
  try {
    const [feeRes, diffRes, hrRes, fngRes] = await Promise.all([
      fetchImpl("https://mempool.space/api/v1/fees/recommended", { signal: AbortSignal.timeout(8000) }),
      fetchImpl("https://mempool.space/api/v1/difficulty-adjustment", { signal: AbortSignal.timeout(8000) }),
      fetchImpl("https://mempool.space/api/v1/mining/hashrate/1m", { signal: AbortSignal.timeout(10000) }),
      fetchImpl("https://api.alternative.me/fng/?limit=2", { signal: AbortSignal.timeout(8000) })
    ]);

    if (feeRes.ok) {
      out.endpoints_ok.fees = true;
      const f = await feeRes.json();
      out.fastest_fee_sat_vb = f.fastestFee ?? null;
      out.half_hour_fee_sat_vb = f.halfHourFee ?? null;
    }
    if (diffRes.ok) {
      out.endpoints_ok.difficulty = true;
      const diff = await diffRes.json();
      out.difficulty_progress_pct = typeof diff.progressPercent === "number" ? Number(diff.progressPercent.toFixed(1)) : null;
      out.difficulty_est_change_pct = typeof diff.difficultyChange === "number" ? Number(diff.difficultyChange.toFixed(2)) : null;
    }
    if (hrRes.ok) {
      out.endpoints_ok.hashrate_1m = true;
      const hr = await hrRes.json();
      const series = Array.isArray(hr?.hashrates) ? hr.hashrates : [];
      out.hashrate_points_1m = series.length;
      if (typeof hr?.currentHashrate === "number") {
        out.current_hashrate_eh_s = Number((hr.currentHashrate / 1e18).toFixed(2));
      }
    }
    if (fngRes.ok) {
      out.endpoints_ok.fear_greed = true;
      const g = await fngRes.json();
      const row = g?.data?.[0];
      if (row) {
        out.fear_greed_value = Number(row.value);
        out.fear_greed_label = row.value_classification || null;
      }
    }

    out.ok = Object.values(out.endpoints_ok).some(Boolean);
  } catch (err) {
    out.error = String(err?.message || err);
  }
  return out;
}

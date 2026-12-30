import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const CATEGORIES = ["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"];
const CATEGORY_LABELS = {
  GEOPOLITICS: "geopolitical security",
  MACRO_FX: "macro and FX",
  CRITICAL_MINERALS: "critical minerals and energy",
};
const MAX_PROOF_EVENTS = 200;
const MAX_LIVE_SIGNALS = 30;

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
    : Math.round(sorted[mid] * 10) / 10;
}

function parseMs(iso) {
  if (!iso) return null;
  const t = Date.parse(String(iso));
  return Number.isFinite(t) ? t : null;
}

/**
 * Derive strictly privacy-safe public artifacts from a private Hot 100+ mesh bundle.
 * Never exports raw feed URLs, copied headlines, or the full private country list.
 */
export function buildPublicMeshArtifacts(bundle, prevProof = null, nowIso = new Date().toISOString()) {
  const nowMs = parseMs(nowIso) ?? Date.now();
  const cells = bundle?.cells && typeof bundle.cells === "object" ? bundle.cells : {};
  const bundleSha = sha256(
    JSON.stringify({
      generated_at: bundle?.generated_at ?? "",
      populated_cells: bundle?.populated_cells ?? 0,
      rolling_72h_signals: bundle?.rolling_72h_signals ?? 0,
    }),
  );

  const prevScoreMap = new Map();
  const existingEvents = Array.isArray(prevProof?.events) ? prevProof.events : [];
  for (const ev of existingEvents) {
    if (ev?.country_iso3 && ev?.category && typeof ev.signal_score_0_100 === "number") {
      const k = `${ev.country_iso3}:${ev.category}`;
      if (!prevScoreMap.has(k)) prevScoreMap.set(k, ev.signal_score_0_100);
    }
  }

  const latencies = [];
  const activeAlerts = [];
  for (const [iso3, byCat] of Object.entries(cells)) {
    if (!/^[A-Z]{3}$/.test(iso3) || !byCat || typeof byCat !== "object") continue;
    for (const cat of CATEGORIES) {
      const cell = byCat[cat];
      if (!cell || typeof cell !== "object") continue;
      const score = Number(cell.signal_score_0_100 ?? 0);
      const corr = Number(cell.corroboration_sources_count ?? 0);
      const top = Array.isArray(cell.top_signals) ? cell.top_signals[0] : null;
      const pubMs = parseMs(top?.native_published_at);
      if (pubMs !== null && pubMs <= nowMs) {
        const mins = Math.round((nowMs - pubMs) / 60000);
        if (mins >= 0 && mins <= 72 * 60) latencies.push(mins);
      }
      if (score >= 50 && corr >= 2) {
        const k = `${iso3}:${cat}`;
        const prevScore = prevScoreMap.has(k) ? prevScoreMap.get(k) : null;
        const delta = prevScore === null ? 0 : score - prevScore;
        const evHash = String(cell.evidence_sha256 || sha256(`${k}:${score}:${corr}`));
        activeAlerts.push({
          event_id: `gm-${evHash.slice(0, 12)}`,
          observed_at: nowIso,
          native_published_at: top?.native_published_at || nowIso,
          lead_time_minutes: pubMs !== null && pubMs <= nowMs ? Math.max(0, Math.round((nowMs - pubMs) / 60000)) : null,
          country_iso3: iso3,
          category: cat,
          signal_score_0_100: score,
          previous_score: prevScore,
          delta,
          corroboration_sources_count: corr,
          evidence_sha256: evHash,
          execution_authorized: false,
        });
      }
    }
  }

  activeAlerts.sort(
    (a, b) =>
      b.signal_score_0_100 - a.signal_score_0_100 ||
      b.corroboration_sources_count - a.corroboration_sources_count,
  );

  // Deduplicate rolling proof archive by evidence_sha256
  const seen = new Set();
  const mergedEvents = [];
  for (const ev of [...activeAlerts, ...existingEvents]) {
    if (!ev?.evidence_sha256 || seen.has(ev.evidence_sha256)) continue;
    seen.add(ev.evidence_sha256);
    mergedEvents.push(ev);
    if (mergedEvents.length >= MAX_PROOF_EVENTS) break;
  }

  const countriesCount = Number(bundle?.countries_count ?? 0);
  const scorecard = {
    schema_version: "geomacro.public-mesh-scorecard.v1",
    generated_at: nowIso,
    source_generated_at: bundle?.generated_at ?? null,
    window_hours: Number(bundle?.window_hours ?? 72),
    coverage_tier: countriesCount >= 100 ? "100+" : String(countriesCount),
    total_cells: Number(bundle?.total_cells ?? 0),
    populated_cells: Number(bundle?.populated_cells ?? 0),
    rolling_72h_signals: Number(bundle?.rolling_72h_signals ?? bundle?.total_input_signals ?? 0),
    translated_count: Number(bundle?.translated_count ?? 0),
    dropped_noise: Number(bundle?.dropped_noise ?? 0),
    active_corroborated_alerts: activeAlerts.length,
    median_ingest_latency_minutes: median(latencies),
    bundle_sha256: bundleSha,
    english_normalized: Boolean(bundle?.english_normalized),
    execution_authorized: false,
  };

  const proofArchive = {
    schema_version: "geomacro.public-mesh-proof-archive.v1",
    generated_at: nowIso,
    events_count: mergedEvents.length,
    execution_authorized: false,
    events: mergedEvents,
  };

  const liveSignals = {
    schema_version: "geomacro.public-live-signals.v1",
    generated_at: nowIso,
    active_count: Math.min(activeAlerts.length, MAX_LIVE_SIGNALS),
    execution_authorized: false,
    signals: activeAlerts.slice(0, MAX_LIVE_SIGNALS).map((a) => ({
      id: a.event_id,
      domain: a.category,
      published_at: a.native_published_at,
      country_iso3: a.country_iso3,
      risk_score_0_100: a.signal_score_0_100,
      corroboration_sources_count: a.corroboration_sources_count,
      delta: a.delta,
      summary: `Corroborated ${CATEGORY_LABELS[a.category] || "risk"} posture elevated (${a.signal_score_0_100}/100 across ${a.corroboration_sources_count} independent sources).`,
      evidence_sha256: a.evidence_sha256,
      execution_authorized: false,
    })),
  };

  return { scorecard, proofArchive, liveSignals };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const inputPath = process.argv[2] || "/tmp/hot100-mesh-bundle.json";
  const outDir = process.argv[3] || "data/public-mesh";
  const bundle = JSON.parse(readFileSync(inputPath, "utf8"));
  const proofPath = path.join(outDir, "proof-archive.json");
  const prevProof = existsSync(proofPath) ? JSON.parse(readFileSync(proofPath, "utf8")) : null;
  const { scorecard, proofArchive, liveSignals } = buildPublicMeshArtifacts(bundle, prevProof);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "scorecard.json"), JSON.stringify(scorecard, null, 2) + "\n", "utf8");
  writeFileSync(proofPath, JSON.stringify(proofArchive, null, 2) + "\n", "utf8");
  writeFileSync(path.join(outDir, "live-signals.json"), JSON.stringify(liveSignals, null, 2) + "\n", "utf8");

  console.log(
    `PUBLIC_MESH_ARTIFACTS_OK | tier=${scorecard.coverage_tier} | populated=${scorecard.populated_cells}/${scorecard.total_cells} | alerts=${scorecard.active_corroborated_alerts} | proof_events=${proofArchive.events_count} | median_latency_min=${scorecard.median_ingest_latency_minutes}`,
  );
}

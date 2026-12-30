import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicMeshArtifacts } from "../ops/build-public-mesh-artifacts.mjs";
import { selectAlertCandidates } from "../ops/dispatch-risk-alerts.mjs";

const SAMPLE_BUNDLE = {
  generated_at: "2026-12-30T17:30:00Z",
  window_hours: 72,
  english_normalized: true,
  countries_count: 109,
  total_cells: 327,
  populated_cells: 49,
  rolling_72h_signals: 153,
  translated_count: 118,
  dropped_noise: 5,
  cells: {
    AAA: {
      GEOPOLITICS: {
        signal_score_0_100: 88,
        corroboration_sources_count: 3,
        evidence_sha256: "hash-aaa-geo-1",
        top_signals: [{ native_published_at: "2026-12-30T16:30:00Z", url: "https://secret.example/feed", title_en: "Secret raw headline" }],
      },
    },
    BBB: {
      MACRO_FX: {
        signal_score_0_100: 55,
        corroboration_sources_count: 2,
        evidence_sha256: "hash-bbb-macro-1",
        top_signals: [{ native_published_at: "2026-12-30T15:30:00Z", url: "https://secret2.example/feed", title_en: "Another raw headline" }],
      },
    },
  },
};

test("buildPublicMeshArtifacts strips raw URLs, copied headlines, and private country list from scorecard", () => {
  const { scorecard, proofArchive, liveSignals } = buildPublicMeshArtifacts(
    SAMPLE_BUNDLE,
    null,
    "2026-12-30T18:00:00Z",
  );
  const raw = JSON.stringify({ scorecard, proofArchive, liveSignals });
  assert.equal(raw.includes("secret.example"), false);
  assert.equal(raw.includes("Secret raw headline"), false);
  assert.equal(JSON.stringify(scorecard).includes("AAA"), false);
  assert.equal(scorecard.coverage_tier, "100+");
  assert.equal(scorecard.execution_authorized, false);
  assert.equal(scorecard.active_corroborated_alerts, 2);
  assert.equal(scorecard.median_ingest_latency_minutes, 120);
  assert.equal(proofArchive.events_count, 2);
  assert.equal(liveSignals.active_count, 2);
});

test("selectAlertCandidates filters strictly by score >= 75 or delta >= 15 and deduplicates", () => {
  const events = [
    { evidence_sha256: "h1", signal_score_0_100: 88, delta: 0 },
    { evidence_sha256: "h2", signal_score_0_100: 55, delta: 20 },
    { evidence_sha256: "h3", signal_score_0_100: 60, delta: 5 },
  ];
  const picked = selectAlertCandidates(events, new Set(["h1"]));
  assert.deepEqual(picked.map((x) => x.evidence_sha256), ["h2"]);
});

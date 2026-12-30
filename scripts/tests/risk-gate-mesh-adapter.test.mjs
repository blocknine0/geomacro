import test from "node:test";
import assert from "node:assert/strict";
import {
  mapMeshBundleToCountryStates,
  computeCoverage,
  computeRecencyDecayedConfidence,
} from "../../src/lib/risk-gate-mesh-adapter.ts";

const NOW = "2026-12-30T12:00:00Z";

function makeBundle(overrides = {}) {
  return {
    schema_version: "risk-gate-mesh-bundle.v2-en",
    generated_at: NOW,
    english_normalized: true,
    countries_count: 109,
    total_cells: 327,
    populated_cells: 1,
    execution_authorized: false,
    cells: {
      IND: {
        GEOPOLITICS: {
          country_iso3: "IND",
          category: "GEOPOLITICS",
          item_count: 3,
          corroboration_sources_count: 3,
          signal_score_0_100: 66,
          evidence_sha256: "a".repeat(64),
          execution_authorized: false,
          top_signals: [
            {
              outlet: "Source A",
              lane: "LOCAL_NEWS",
              title_en: "Border security talks resume",
              translated: false,
              url: "https://example.org/a",
              native_published_at: "2026-12-30T10:00:00Z",
            },
          ],
        },
        MACRO_FX: {
          country_iso3: "IND",
          category: "MACRO_FX",
          item_count: 0,
          corroboration_sources_count: 0,
          signal_score_0_100: 0,
          evidence_sha256: "b".repeat(64),
          execution_authorized: false,
          top_signals: [],
        },
        CRITICAL_MINERALS: {
          country_iso3: "IND",
          category: "CRITICAL_MINERALS",
          item_count: 2,
          corroboration_sources_count: 2,
          signal_score_0_100: 44,
          evidence_sha256: "c".repeat(64),
          execution_authorized: false,
          top_signals: [
            {
              outlet: "Source B",
              lane: "CRITICAL_MINERALS",
              title_en: "Lithium auction expanded",
              translated: true,
              url: "https://example.org/b",
              native_published_at: "2026-12-28T10:00:00Z",
            },
          ],
        },
      },
    },
    ...overrides,
  };
}

test("maps 3 categories into RiskGateV2 modules with recency decay", () => {
  const states = mapMeshBundleToCountryStates(makeBundle(), "IND", { nowIso: NOW });
  assert.equal(states.length, 3);
  const geo = states.find((s) => s.category === "GEOPOLITICS");
  assert.equal(geo.module, "geopolitical_security");
  assert.equal(geo.coverage, "FULL");
  assert.equal(geo.confidence, 0.9);
  assert.equal(geo.freshness_age_minutes, 120);
  assert.equal(geo.execution_authorized, false);
  const macro = states.find((s) => s.category === "MACRO_FX");
  assert.equal(macro.module, "macro_monetary");
  assert.equal(macro.coverage, "INSUFFICIENT");
  assert.equal(macro.score, 0);
  const min = states.find((s) => s.category === "CRITICAL_MINERALS");
  assert.equal(min.module, "energy_commodities");
  assert.equal(min.coverage, "PARTIAL");
  assert.ok(min.confidence < 0.72);
});

test("rejects non-english or execution-authorized bundles", () => {
  assert.throws(
    () => mapMeshBundleToCountryStates(makeBundle({ english_normalized: false }), "IND"),
    /ENGLISH_NORMALIZATION_REQUIRED/,
  );
  assert.throws(
    () => mapMeshBundleToCountryStates(makeBundle({ execution_authorized: true }), "IND"),
    /EXECUTION_AUTHORIZATION_FORBIDDEN/,
  );
});

test("coverage and confidence helpers match institutional thresholds", () => {
  assert.equal(computeCoverage({ item_count: 1, corroboration_sources_count: 1 }), "LIMITED");
  assert.equal(computeRecencyDecayedConfidence(2, 180), 0.72);
  assert.equal(computeRecencyDecayedConfidence(3, 5000), 0.32);
});

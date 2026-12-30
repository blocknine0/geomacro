import test from "node:test";
import assert from "node:assert/strict";
import { validateHot100AttestationBundle } from "../../src/risk/hot100Attestation.ts";

function makeSyntheticBundle(count = 100) {
  const cells = {};
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let idx = 0;
  while (Object.keys(cells).length < count) {
    const a = letters[Math.floor(idx / 676) % 26];
    const b = letters[Math.floor(idx / 26) % 26];
    const c = letters[idx % 26];
    const code = `${a}${b}${c}`;
    idx += 1;
    cells[code] = {};
    for (const cat of ["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"]) {
      cells[code][cat] = {
        country_iso3: code,
        category: cat,
        item_count: 2,
        corroboration_sources_count: 2,
        signal_score_0_100: 50,
        evidence_sha256: "a".repeat(64),
        execution_authorized: false,
      };
    }
  }
  return {
    schema_version: "risk-gate-mesh-bundle.v2-en",
    generated_at: "2026-12-30T12:00:00Z",
    english_normalized: true,
    countries_count: count,
    total_cells: count * 3,
    execution_authorized: false,
    cells,
  };
}

test("validates 100+ country 3-category English-normalized attestation", () => {
  const res = validateHot100AttestationBundle(makeSyntheticBundle(109));
  assert.equal(res.ok, true);
  assert.equal(res.countries_count, 109);
  assert.equal(res.total_cells, 327);
  assert.equal(res.corroborated_cells, 327);
});

test("rejects bundles below 100 countries or without English normalization", () => {
  assert.throws(
    () => validateHot100AttestationBundle(makeSyntheticBundle(50)),
    /BELOW_MIN_COUNTRIES/,
  );
  const bad = makeSyntheticBundle(100);
  bad.english_normalized = false;
  assert.throws(
    () => validateHot100AttestationBundle(bad),
    /ENGLISH_NORMALIZATION_REQUIRED/,
  );
});

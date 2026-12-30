#!/usr/bin/env node
/**
 * Option A read-only pull: fetches the English-normalized 109x3 bundle in 1 GET
 * from the private mesh repository without leaking pinned countries or feed URLs.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DEFAULT_URL =
  "https://api.github.com/repos/blocknine0/geomacro-news-mesh-private/contents/data/risk_gate_signals_by_country.json";

export async function fetchHot100MeshBundle({
  token = process.env.GEOMACRO_NEWS_MESH_READ_TOKEN,
  url = DEFAULT_URL,
  fetchImpl = fetch,
} = {}) {
  if (!token) {
    throw new Error("MISSING_GEOMACRO_NEWS_MESH_READ_TOKEN");
  }
  const resp = await fetchImpl(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.raw",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "geomacro-hot100-mesh-sync/1.0",
    },
  });
  if (!resp.ok) {
    throw new Error(`HOT100_MESH_FETCH_FAILED_${resp.status}`);
  }
  const bundle = await resp.json();
  if (bundle?.english_normalized !== true) {
    throw new Error("HOT100_MESH_NOT_ENGLISH_NORMALIZED");
  }
  if (bundle?.execution_authorized !== false) {
    throw new Error("HOT100_MESH_EXECUTION_AUTHORIZED_MUST_BE_FALSE");
  }
  if (typeof bundle?.countries_count !== "number" || bundle.countries_count < 100) {
    throw new Error("HOT100_MESH_COUNTRIES_BELOW_100");
  }
  return bundle;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outPath = process.argv[2] || "";
  const bundle = await fetchHot100MeshBundle();
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(bundle, null, 2) + "\n", "utf8");
  }
  // Log non-sensitive aggregate telemetry only
  console.log(
    JSON.stringify({
      ok: true,
      schema_version: bundle.schema_version,
      generated_at: bundle.generated_at,
      countries_count: bundle.countries_count,
      total_cells: bundle.total_cells,
      populated_cells: bundle.populated_cells,
      english_normalized: bundle.english_normalized,
      execution_authorized: bundle.execution_authorized,
    }),
  );
}

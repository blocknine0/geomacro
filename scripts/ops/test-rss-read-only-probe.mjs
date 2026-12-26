import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

const script = readFileSync("scripts/run-rss-live-cycle.mjs", "utf8");
const workflow = readFileSync(".github/workflows/rss-private-d1-15m.yml", "utf8");

test("RSS read-only probe does not require DB credentials or persist records", () => {
  assert.match(script, /READ_ONLY_PROBE = TRANSPORT === "read_only_probe"/);
  assert.match(script, /!D1_PRIVATE && !READ_ONLY_PROBE && \(!DB_URL/);
  assert.match(script, /execution_mode: "read_only_ephemeral_probe"/);
  assert.match(script, /database_write_performed: false/);
  assert.match(script, /d1_exact_readback_performed: false/);
  assert.match(script, /persisted: false/);
  assert.match(script, /rss_source_quarantined/);
  assert.match(script, /quarantined_source_count/);
  assert.match(script, /if \(D1_PRIVATE \|\| READ_ONLY_PROBE\)/);
});

test("RSS PR probe covers the eight requested source repairs across all three categories", () => {
  for (const source of [
    "india_pib_licensed_minerals_rss",
    "mining_com_critical_minerals_rss",
    "xinhua_english_china_rss",
    "eu_council_press_rss",
    "bis_rss_media_releases",
    "uk_fcdo_ogl_official_atom",
    "uk_mod_ogl_security_atom",
    "uk_obr_ogl_macro_atom",
  ]) assert.ok(workflow.includes(source), "missing live-probe source: " + source);
  for (const category of ["GEOPOLITICS", "MACRO", "CRITICAL_MINERALS"]) {
    assert.ok(workflow.includes("category: " + category));
  }
});

test("PR live probes use no secrets, no durable D1 writer, and no payment route", () => {
  const start = workflow.indexOf("  read-only-live-source-probe:");
  const end = workflow.indexOf("  ingest:", start);
  assert.ok(start >= 0 && end > start);
  const probe = workflow.slice(start, end);
  assert.ok(probe.includes("RSS_LIVE_CYCLE_TRANSPORT: read_only_probe"));
  assert.ok(probe.includes("contents: read"));
  assert.ok(!probe.includes("GEOMACRO_COMMERCE_LEDGER_TOKEN:"));
  assert.ok(probe.includes("database_writes == 0"));
  assert.ok(probe.includes("d1_exact_readback_performed == false"));
  assert.ok(probe.includes("payment_performed == false"));
});

test("protected D1 ingest remains main-only and uses the existing canonical credential", () => {
  assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
  assert.ok(workflow.includes("RSS_LIVE_CYCLE_TRANSPORT: d1_private"));
  assert.ok(workflow.includes("GEOMACRO_COMMERCE_LEDGER_TOKEN: ${{ secrets.GEOMACRO_COMMERCE_LEDGER_TOKEN }}"));
});

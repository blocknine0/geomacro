import test from "node:test";
import assert from "node:assert/strict";
import { mergeSignalTelemetryIntoFacts } from "../../workers/control-plane/src/signal-only-risk-gate.mjs";
import { generateProgressiveRiskGateDecision } from "../../workers/control-plane/src/progressive-risk-gate.mjs";

const parsedBase = {
  request_id: "req-signal-test-1",
  subject: { type: "country", id: "IND" },
  category: "geopolitics",
  policy: {
    policy_id: "default-v1",
    policy_version: "1.0.0",
    continue_max_score: 25,
    reduce_limit_max_score: 55,
    require_approval_max_score: 75,
    minimum_confidence_for_auto_continue: 0.6,
    require_commercial_verification_for_continue: false
  }
};

test("single OSINT/media signal activates BASIC without STANDARD", () => {
  const merged = mergeSignalTelemetryIntoFacts(
    { distinct_events: 0, corroboration_sources_count: 0, standard_ready: false },
    { total_signal_events: 1, distinct_signal_hosts: 1, official_signals: 0, osint_signals: 1, media_signals: 0, latest_signal_at: "2026-12-04T05:00:00.000Z" }
  );
  assert.equal(merged.standard_ready, false);
  assert.equal(merged.signal_only_telemetry.raw_source_redacted, true);
  const basic = generateProgressiveRiskGateDecision(parsedBase, merged, "basic_focused", false, false, Date.now(), false);
  assert.equal(basic.tierReady, true);
});

test("2+ independent signal hosts activate STANDARD immediately", () => {
  const merged = mergeSignalTelemetryIntoFacts(
    { distinct_events: 0, corroboration_sources_count: 0, standard_ready: false },
    { total_signal_events: 2, distinct_signal_hosts: 2, official_signals: 0, osint_signals: 1, media_signals: 1, latest_signal_at: "2026-12-04T05:00:00.000Z" }
  );
  assert.equal(merged.standard_ready, true);
  assert.equal(merged.complex_signal_ready, false);
  const std = generateProgressiveRiskGateDecision(parsedBase, merged, "standard", false, false, Date.now(), false);
  assert.equal(std.tierReady, true);
});

test("3+ independent signal hosts & 3+ events activate COMPLEX in signal-only mode", () => {
  const merged = mergeSignalTelemetryIntoFacts(
    { distinct_events: 0, corroboration_sources_count: 0, standard_ready: false },
    { total_signal_events: 4, distinct_signal_hosts: 3, official_signals: 1, osint_signals: 1, media_signals: 2, latest_signal_at: "2026-12-04T05:00:00.000Z" }
  );
  assert.equal(merged.complex_signal_ready, true);
  const cpx = generateProgressiveRiskGateDecision(parsedBase, merged, "complex_full", true, false, Date.now(), true);
  assert.equal(cpx.tierReady, true);
});

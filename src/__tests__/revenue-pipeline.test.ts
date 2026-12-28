import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  decryptRevenuePipelineState,
  encryptRevenuePipelineState,
  parseRevenuePipelineKey,
} from "../../scripts/marketing/seal-revenue-pipeline-state.mjs";
import {
  applyRevenuePipelineUpdates,
  buildRevenuePipelineReport,
  createRevenuePipelineState,
  mergeDiscoveredProspects,
} from "../../scripts/marketing/revenue-pipeline.mjs";

const NOW = new Date("2026-12-28T12:00:00.000Z");
const prospect = (overrides = {}) => ({
  full_name: "sample/treasury-mcp",
  html_url: "https://github.com/sample/treasury-mcp",
  description: "MCP integration for treasury and FX workflows.",
  fit_score: 62,
  fit_band: "strong",
  fit_reasons: ["MCP integration", "treasury workflow"],
  matched_segments: ["MCP finance and risk"],
  outreach_draft: "A factual one-to-one draft.",
  ...overrides,
});

const qualify = (state) => applyRevenuePipelineUpdates(state, [{
  lead_key: "sample/treasury-mcp",
  stage: "QUALIFIED",
  buyer_signal_type: "integration_request",
  evidence_url: "https://github.com/sample/treasury-mcp/issues/12",
  evidence_summary: "Maintainer explicitly requested an integration example for a treasury workflow.",
}], NOW);

describe("Geomacro revenue conversion pipeline", () => {
  it("keeps technical fit separate from verified buying intent", () => {
    const state = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);
    const report = buildRevenuePipelineReport(state, NOW);

    expect(report.summary.total_leads).toBe(1);
    expect(report.summary.stage_counts.DISCOVERED).toBe(1);
    expect(report.leads[0].buying_intent_verified).toBe(false);
    expect(report.leads[0].stage).toBe("DISCOVERED");
    expect(report.leads[0].next_action).toContain("buyer-specific signal");
    expect(report.summary.qualified_or_later).toBe(0);
  });

  it("deduplicates repeat discovery without resetting stage or original discovery time", () => {
    const initial = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);
    const qualified = qualify(initial);
    const later = new Date("2026-12-29T12:00:00.000Z");
    const merged = mergeDiscoveredProspects(qualified, [prospect({ fit_score: 78 })], later);
    const lead = merged.leads[0];

    expect(merged.leads).toHaveLength(1);
    expect(lead.stage).toBe("QUALIFIED");
    expect(lead.buying_intent_verified).toBe(true);
    expect(lead.fit_score).toBe(78);
    expect(lead.first_discovered_at).toBe(NOW.toISOString());
    expect(lead.last_seen_at).toBe(later.toISOString());
  });

  it("requires a concrete buying signal and evidence to qualify", () => {
    const state = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);

    expect(() => applyRevenuePipelineUpdates(state, [{
      lead_key: "sample/treasury-mcp",
      stage: "QUALIFIED",
      buyer_signal_type: "technical_fit",
      evidence_summary: "The project uses MCP.",
    }], NOW)).toThrow(/buying signal/);

    expect(() => applyRevenuePipelineUpdates(state, [{
      lead_key: "sample/treasury-mcp",
      stage: "QUALIFIED",
      buyer_signal_type: "integration_request",
      evidence_summary: "A buyer requested an integration.",
    }], NOW)).toThrow(/HTTPS URL or a non-sensitive reference/);
  });

  it("records contact only after an owner-confirmed permitted manual contact", () => {
    const state = qualify(mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW));
    const update = {
      lead_key: "sample/treasury-mcp",
      stage: "CONTACTED",
      human_contact_confirmed: true,
      contact_basis: "official_business_inquiry_channel",
      contact_channel: "website_form",
      contacted_at: "2026-12-28T11:00:00Z",
      follow_up_at: "2026-12-30T11:00:00Z",
    };
    const contacted = applyRevenuePipelineUpdates(state, [update], NOW);

    expect(contacted.leads[0].stage).toBe("CONTACTED");
    expect(contacted.leads[0].contact.manual_confirmation).toBe(true);
    expect(contacted.leads[0].contact.channel).toBe("website_form");
    expect(contacted.leads[0].contact.email).toBeUndefined();
    expect(buildRevenuePipelineReport(contacted, NOW).summary.owner_confirmed_contacts).toBe(1);

    expect(() => applyRevenuePipelineUpdates(state, [{
      ...update,
      human_contact_confirmed: false,
    }], NOW)).toThrow(/system never sends prospect messages/);
  });

  it("tracks reply, meeting, trial and owner-reconciled payment in order", () => {
    const discovered = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);
    const qualified = qualify(discovered);
    const contacted = applyRevenuePipelineUpdates(qualified, [{
      lead_key: "sample/treasury-mcp",
      stage: "CONTACTED",
      human_contact_confirmed: true,
      contact_basis: "recipient_requested_contact",
      contact_channel: "email",
      contacted_at: "2026-12-28T10:00:00Z",
    }], NOW);
    const replied = applyRevenuePipelineUpdates(contacted, [{
      lead_key: "sample/treasury-mcp",
      stage: "REPLIED",
      reply_outcome: "interested",
      reply_summary: "Asked for a short product walkthrough and API details.",
      replied_at: "2026-12-28T11:00:00Z",
    }], NOW);
    const meeting = applyRevenuePipelineUpdates(replied, [{
      lead_key: "sample/treasury-mcp",
      stage: "MEETING",
      meeting_at: "2026-12-30T09:00:00Z",
      meeting_summary: "Discovery call booked to confirm treasury workflow fit.",
    }], NOW);
    const trial = applyRevenuePipelineUpdates(meeting, [{
      lead_key: "sample/treasury-mcp",
      stage: "TRIAL",
      trial_reference: "pilot-2026-001",
      trial_summary: "Buyer agreed to evaluate a bounded integration.",
    }], NOW);

    expect(() => applyRevenuePipelineUpdates(trial, [{
      lead_key: "sample/treasury-mcp",
      stage: "VERIFIED_PAID",
      payment_reference: "base:0xabc123",
      payment_amount_usdc: 0.15,
      payment_verified_by_owner: false,
      payment_verified_at: "2026-12-30T10:00:00Z",
    }], NOW)).toThrow(/owner payment reconciliation/);

    const paid = applyRevenuePipelineUpdates(trial, [{
      lead_key: "sample/treasury-mcp",
      stage: "VERIFIED_PAID",
      payment_reference: "base:0xabc123",
      payment_amount_usdc: 0.15,
      payment_verified_by_owner: true,
      payment_verified_at: "2026-12-30T10:00:00Z",
    }], NOW);
    const report = buildRevenuePipelineReport(paid, NOW);

    expect(report.summary.owner_verified_paid_customers).toBe(1);
    expect(report.summary.owner_verified_paid_usdc).toBe(0.15);
    expect(report.summary.payment_verification_mode).toContain("OWNER_ATTESTED");
    expect(report.summary.outbound_messages_sent_by_automation).toBe(0);
  });

  it("rejects stage skips, non-HTTPS evidence links and duplicate updates", () => {
    const state = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);
    expect(() => applyRevenuePipelineUpdates(state, [{
      lead_key: "sample/treasury-mcp",
      stage: "CONTACTED",
      human_contact_confirmed: true,
      contact_basis: "recipient_requested_contact",
      contact_channel: "email",
      contacted_at: "2026-12-28T10:00:00Z",
    }], NOW)).toThrow(/invalid stage transition/);

    expect(() => applyRevenuePipelineUpdates(state, [{
      lead_key: "sample/treasury-mcp",
      stage: "QUALIFIED",
      buyer_signal_type: "integration_request",
      evidence_url: "http://example.com/request",
      evidence_summary: "A buyer requested a demonstration.",
    }], NOW)).toThrow(/HTTPS URL/);

    expect(() => applyRevenuePipelineUpdates(state, [
      { lead_key: "sample/treasury-mcp", stage: "DISQUALIFIED", disqualification_reason: "No buyer fit." },
      { lead_key: "sample/treasury-mcp", stage: "DO_NOT_CONTACT", do_not_contact_reason: "Opted out." },
    ], NOW)).toThrow(/only one update per lead/);
  });

  it("supports a manually recorded inbound buyer signal without inventing a contact", () => {
    const state = applyRevenuePipelineUpdates(createRevenuePipelineState(NOW), [{
      action: "add_inbound",
      lead_key: "acme-treasury",
      lead_name: "Acme Treasury",
      buyer_signal_type: "inbound_demo_request",
      evidence_ref: "inbound:form:2026-12-28:001",
      evidence_summary: "A company representative requested a Geomacro demo through the official contact form.",
    }], NOW);
    const report = buildRevenuePipelineReport(state, NOW);

    expect(report.leads[0].stage).toBe("QUALIFIED");
    expect(report.leads[0].buying_intent_verified).toBe(true);
    expect(report.leads[0].contact_channel).toBeNull();
    expect(report.summary.owner_confirmed_contacts).toBe(0);
  });

  it("flags due follow-ups but never sends reminders automatically", () => {
    const discovered = mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW);
    const qualified = qualify(discovered);
    const contacted = applyRevenuePipelineUpdates(qualified, [{
      lead_key: "sample/treasury-mcp",
      stage: "CONTACTED",
      human_contact_confirmed: true,
      contact_basis: "existing_business_relationship",
      contact_channel: "email",
      contacted_at: "2026-12-25T10:00:00Z",
      follow_up_at: "2026-12-27T10:00:00Z",
    }], NOW);
    const report = buildRevenuePipelineReport(contacted, NOW);

    expect(report.summary.due_follow_ups).toBe(1);
    expect(report.due_follow_ups[0].lead_key).toBe("sample/treasury-mcp");
    expect(report.due_follow_ups[0].next_action).toContain("manually");
  });

  it("permanently suppresses a do-not-contact lead", () => {
    const qualified = qualify(mergeDiscoveredProspects(createRevenuePipelineState(NOW), [prospect()], NOW));
    const suppressed = applyRevenuePipelineUpdates(qualified, [{
      lead_key: "sample/treasury-mcp",
      stage: "DO_NOT_CONTACT",
      do_not_contact_reason: "Recipient asked not to receive further messages.",
    }], NOW);

    expect(buildRevenuePipelineReport(suppressed, NOW).leads[0].next_action).toContain("Do not contact");
    expect(() => applyRevenuePipelineUpdates(suppressed, [{
      lead_key: "sample/treasury-mcp",
      stage: "CONTACTED",
      human_contact_confirmed: true,
      contact_basis: "existing_business_relationship",
      contact_channel: "email",
      contacted_at: "2026-12-29T10:00:00Z",
    }], NOW)).toThrow(/invalid stage transition/);
  });

  it("encrypts private CRM state with authenticated AES-256-GCM", () => {
    const key = "a".repeat(64);
    const plaintext = JSON.stringify({ lead: "sample/treasury-mcp", stage: "CONTACTED", amount_usdc: 0.15 });
    const encrypted = encryptRevenuePipelineState(plaintext, key);
    expect(encrypted.algorithm).toBe("aes-256-gcm");
    expect(JSON.stringify(encrypted)).not.toContain("sample/treasury-mcp");
    expect(decryptRevenuePipelineState(encrypted, key)).toBe(plaintext);
    expect(() => decryptRevenuePipelineState(encrypted, "b".repeat(64))).toThrow();
    const tampered = { ...encrypted, ciphertext: encrypted.ciphertext.slice(0, -4) + "AAAA" };
    expect(() => decryptRevenuePipelineState(tampered, key)).toThrow();
  });

  it("rejects malformed encryption keys", () => {
    expect(() => parseRevenuePipelineKey("too-short")).toThrow(/64 hexadecimal/);
    expect(() => parseRevenuePipelineKey("g".repeat(64))).toThrow(/64 hexadecimal/);
  });

  it("wires encrypted state persistence and owner updates into the existing daily GTM workflow", () => {
    const workflow = readFileSync(".github/workflows/auto-gtm-daily.yml", "utf8");
    expect(workflow).toContain("actions/cache/restore@5a3ec84eff668545956fd18022155c47e93e2684");
    expect(workflow).toContain("actions/cache/save@5a3ec84eff668545956fd18022155c47e93e2684");
    expect(workflow).toContain(".private-revenue-state/revenue-pipeline-state.enc");
    expect(workflow).toContain("REVENUE_PIPELINE_STATE_KEY");
    expect(workflow).toContain("node scripts/marketing/seal-revenue-pipeline-state.mjs --encrypt");
    expect(workflow).toContain("pipeline_updates");
    expect(workflow).toContain("node scripts/marketing/revenue-pipeline.mjs");
    const publicUpload = workflow.split("      - name: Upload structured public GTM and prospect report")[1]
      ?.split("      - name: Upload encrypted private conversion report")[0] || "";
    const privateUpload = workflow.split("      - name: Upload encrypted private conversion report")[1] || "";
    expect(publicUpload).toContain("path: artifacts/gtm/latest-run.json");
    expect(publicUpload).not.toContain("revenue-pipeline-state.json");
    expect(publicUpload).not.toContain("revenue-pipeline-report.json");
    expect(privateUpload).toContain(".private-revenue-state/revenue-pipeline-state.enc");
    expect(privateUpload).toContain(".private-revenue-state/revenue-pipeline-report.enc");
  });
});

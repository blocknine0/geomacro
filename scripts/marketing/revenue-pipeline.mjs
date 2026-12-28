import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseRevenuePipelineKey } from "./seal-revenue-pipeline-state.mjs";

export const PIPELINE_SCHEMA_VERSION = "geomacro.revenue-pipeline-state.v1";

const BUYER_SIGNAL_TYPES = new Set([
  "inbound_demo_request",
  "integration_request",
  "vendor_evaluation",
  "commercial_rfp",
  "pricing_question",
  "explicit_purchase_question",
  "existing_customer_expansion",
]);

const CONTACT_BASES = new Set([
  "recipient_requested_contact",
  "existing_business_relationship",
  "official_business_inquiry_channel",
  "explicit_platform_opt_in",
]);

const CONTACT_CHANNELS = new Set(["email", "linkedin", "community", "website_form", "other"]);
const REPLY_OUTCOMES = new Set(["interested", "needs_information", "not_now", "declined"]);

const TRANSITIONS = {
  DISCOVERED: new Set(["QUALIFIED", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  QUALIFIED: new Set(["CONTACTED", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  CONTACTED: new Set(["REPLIED", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  REPLIED: new Set(["MEETING", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  MEETING: new Set(["TRIAL", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  TRIAL: new Set(["VERIFIED_PAID", "DISQUALIFIED", "DO_NOT_CONTACT"]),
  VERIFIED_PAID: new Set(["DO_NOT_CONTACT"]),
  DISQUALIFIED: new Set(["DO_NOT_CONTACT"]),
  DO_NOT_CONTACT: new Set(),
};

function cleanText(value, field, max = 400, required = true) {
  if (value == null || String(value).trim() === "") {
    if (required) throw new Error(field + " is required");
    return null;
  }
  const result = String(value).replace(/\s+/g, " ").trim();
  if (result.length > max) throw new Error(field + " exceeds " + max + " characters");
  return result;
}

function normalizeIso(value, field) {
  const timestamp = Date.parse(String(value || ""));
  if (!Number.isFinite(timestamp)) throw new Error(field + " must be a valid ISO date/time");
  return new Date(timestamp).toISOString();
}

function normalizeHttpsUrl(value, field, required = true) {
  const text = cleanText(value, field, 1000, required);
  if (!text) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error(field + " must be a valid HTTPS URL");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error(field + " must be a credential-free HTTPS URL");
  }
  return url.toString();
}

function normalizeEvidence(input, prefix = "evidence") {
  const url = normalizeHttpsUrl(input[prefix + "_url"], prefix + "_url", false);
  const reference = cleanText(input[prefix + "_ref"], prefix + "_ref", 200, false);
  const summary = cleanText(input[prefix + "_summary"], prefix + "_summary", 360, true);
  if (!url && !reference) throw new Error(prefix + " requires an HTTPS URL or a non-sensitive reference");
  return { reference: url || reference, summary };
}

export function normalizeLeadKey(value) {
  const key = String(value || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._:/-]{2,179}$/.test(key)) {
    throw new Error("lead_key must be a 3-180 character lowercase slug or owner/repository key");
  }
  return key;
}

export function createRevenuePipelineState(now = new Date()) {
  return {
    schema_version: PIPELINE_SCHEMA_VERSION,
    created_at: new Date(now).toISOString(),
    updated_at: new Date(now).toISOString(),
    leads: [],
  };
}

function assertState(state) {
  if (!state || state.schema_version !== PIPELINE_SCHEMA_VERSION || !Array.isArray(state.leads)) {
    throw new Error("revenue pipeline state has an unsupported schema");
  }
  const keys = new Set();
  for (const lead of state.leads) {
    const key = normalizeLeadKey(lead.lead_key);
    if (keys.has(key)) throw new Error("revenue pipeline state contains duplicate lead keys");
    keys.add(key);
    if (!TRANSITIONS[lead.stage]) throw new Error("revenue pipeline state contains an invalid stage");
  }
}

export function mergeDiscoveredProspects(state, prospects, now = new Date()) {
  assertState(state);
  if (!Array.isArray(prospects)) throw new TypeError("prospects must be an array");
  const next = structuredClone(state);
  const timestamp = new Date(now).toISOString();

  for (const prospect of prospects) {
    const fullName = cleanText(prospect?.full_name, "prospect.full_name", 180);
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) continue;
    const key = normalizeLeadKey(fullName);
    const existing = next.leads.find((lead) => lead.lead_key === key);
    const projectUrl = normalizeHttpsUrl(prospect.html_url || "https://github.com/" + fullName, "prospect.html_url");
    const fitScore = Number.isFinite(Number(prospect.fit_score))
      ? Math.max(0, Math.min(100, Number(prospect.fit_score)))
      : null;

    if (existing) {
      existing.last_seen_at = timestamp;
      existing.source_reference = projectUrl;
      existing.source_url = projectUrl;
      existing.fit_score = fitScore;
      existing.fit_band = cleanText(prospect.fit_band, "prospect.fit_band", 24, false) || existing.fit_band;
      existing.fit_reasons = Array.isArray(prospect.fit_reasons)
        ? prospect.fit_reasons.slice(0, 10).map((item) => cleanText(item, "fit_reason", 100)).filter(Boolean)
        : existing.fit_reasons;
      existing.matched_segments = Array.isArray(prospect.matched_segments)
        ? prospect.matched_segments.slice(0, 6).map((item) => cleanText(item, "matched_segment", 80)).filter(Boolean)
        : existing.matched_segments;
      if (typeof prospect.outreach_draft === "string" && existing.stage === "QUALIFIED") {
        existing.outreach_draft = prospect.outreach_draft.slice(0, 4000);
      }
      existing.updated_at = timestamp;
      continue;
    }

    next.leads.push({
      lead_key: key,
      lead_name: fullName,
      source_kind: "PUBLIC_GITHUB_PROJECT",
      source_url: projectUrl,
      source_reference: projectUrl,
      source_summary: cleanText(prospect.description, "prospect.description", 240, false) || "",
      fit_score: fitScore,
      fit_band: cleanText(prospect.fit_band, "prospect.fit_band", 24, false) || "exploratory",
      fit_reasons: Array.isArray(prospect.fit_reasons)
        ? prospect.fit_reasons.slice(0, 10).map((item) => cleanText(item, "fit_reason", 100)).filter(Boolean)
        : [],
      matched_segments: Array.isArray(prospect.matched_segments)
        ? prospect.matched_segments.slice(0, 6).map((item) => cleanText(item, "matched_segment", 80)).filter(Boolean)
        : [],
      stage: "DISCOVERED",
      buying_intent_verified: false,
      outreach_draft: typeof prospect.outreach_draft === "string" ? prospect.outreach_draft.slice(0, 4000) : null,
      first_discovered_at: timestamp,
      last_seen_at: timestamp,
      updated_at: timestamp,
      stage_history: [{ stage: "DISCOVERED", at: timestamp, reason: "recent_public_project_fit_only" }],
      qualification: null,
      contact: null,
      response: null,
      meeting: null,
      trial: null,
      payment: null,
      follow_up_at: null,
      disqualification_reason: null,
      do_not_contact_reason: null,
    });
  }

  // Keep the state bounded while never pruning progressed customer records.
  if (next.leads.length > 5000) {
    const protectedStages = new Set(["QUALIFIED", "CONTACTED", "REPLIED", "MEETING", "TRIAL", "VERIFIED_PAID", "DO_NOT_CONTACT"]);
    const protectedLeads = next.leads.filter((lead) => protectedStages.has(lead.stage));
    const discovered = next.leads
      .filter((lead) => !protectedStages.has(lead.stage))
      .sort((a, b) => String(b.last_seen_at).localeCompare(String(a.last_seen_at)));
    next.leads = [...protectedLeads, ...discovered.slice(0, Math.max(0, 5000 - protectedLeads.length))];
  }

  next.updated_at = timestamp;
  assertState(next);
  return next;
}

function applyInboundLead(state, input, timestamp) {
  const leadKey = normalizeLeadKey(input.lead_key);
  if (state.leads.some((lead) => lead.lead_key === leadKey)) throw new Error("lead_key already exists");
  const leadName = cleanText(input.lead_name, "lead_name", 120);
  const signalType = cleanText(input.buyer_signal_type, "buyer_signal_type", 48).toLowerCase();
  if (!BUYER_SIGNAL_TYPES.has(signalType)) throw new Error("buyer_signal_type is not an approved explicit buying signal");
  const evidence = normalizeEvidence(input, "evidence");
  const sourceUrl = normalizeHttpsUrl(input.source_url, "source_url", false);
  state.leads.push({
    lead_key: leadKey,
    lead_name: leadName,
    source_kind: "OWNER_RECORDED_INBOUND",
    source_url: sourceUrl,
    source_reference: evidence.reference,
    source_summary: evidence.summary,
    fit_score: null,
    fit_band: "inbound",
    fit_reasons: [],
    matched_segments: [],
    stage: "QUALIFIED",
    buying_intent_verified: true,
    outreach_draft: null,
    first_discovered_at: timestamp,
    last_seen_at: timestamp,
    updated_at: timestamp,
    stage_history: [{ stage: "QUALIFIED", at: timestamp, reason: "owner_recorded_explicit_inbound_buying_signal", evidence_reference: evidence.reference }],
    qualification: { buyer_signal_type: signalType, evidence_reference: evidence.reference, summary: evidence.summary, recorded_at: timestamp },
    contact: null,
    response: null,
    meeting: null,
    trial: null,
    payment: null,
    follow_up_at: null,
    disqualification_reason: null,
    do_not_contact_reason: null,
  });
}

function applyStageUpdate(lead, input, timestamp) {
  const targetStage = cleanText(input.stage, "stage", 32).toUpperCase().replace(/[ -]+/g, "_");
  if (!TRANSITIONS[targetStage]) throw new Error("unsupported pipeline stage: " + targetStage);
  if (!TRANSITIONS[lead.stage].has(targetStage)) {
    throw new Error("invalid stage transition " + lead.stage + " -> " + targetStage);
  }

  let detail = { stage: targetStage, at: timestamp, reason: "owner_recorded_stage_update" };

  if (targetStage === "QUALIFIED") {
    const signalType = cleanText(input.buyer_signal_type, "buyer_signal_type", 48).toLowerCase();
    if (!BUYER_SIGNAL_TYPES.has(signalType)) throw new Error("buyer_signal_type is not an approved explicit buying signal");
    const evidence = normalizeEvidence(input);
    lead.qualification = {
      buyer_signal_type: signalType,
      evidence_reference: evidence.reference,
      summary: evidence.summary,
      recorded_at: timestamp,
    };
    lead.buying_intent_verified = true;
    detail.evidence_reference = evidence.reference;
  } else if (targetStage === "CONTACTED") {
    if (input.human_contact_confirmed !== true) {
      throw new Error("CONTACTED requires human_contact_confirmed=true; the system never sends prospect messages");
    }
    const basis = cleanText(input.contact_basis, "contact_basis", 64).toLowerCase();
    const channel = cleanText(input.contact_channel, "contact_channel", 32).toLowerCase();
    if (!CONTACT_BASES.has(basis)) throw new Error("contact_basis must represent permission, an existing relationship, or an official inquiry route");
    if (!CONTACT_CHANNELS.has(channel)) throw new Error("unsupported contact_channel");
    lead.contact = {
      channel,
      basis,
      contacted_at: normalizeIso(input.contacted_at, "contacted_at"),
      manual_confirmation: true,
      reference: cleanText(input.contact_ref, "contact_ref", 200, false),
    };
    lead.follow_up_at = input.follow_up_at ? normalizeIso(input.follow_up_at, "follow_up_at") : null;
  } else if (targetStage === "REPLIED") {
    const outcome = cleanText(input.reply_outcome, "reply_outcome", 32).toLowerCase();
    if (!REPLY_OUTCOMES.has(outcome)) throw new Error("unsupported reply_outcome");
    lead.response = {
      outcome,
      summary: cleanText(input.reply_summary, "reply_summary", 360),
      received_at: normalizeIso(input.replied_at, "replied_at"),
    };
    lead.follow_up_at = input.follow_up_at ? normalizeIso(input.follow_up_at, "follow_up_at") : null;
  } else if (targetStage === "MEETING") {
    lead.meeting = {
      meeting_at: normalizeIso(input.meeting_at, "meeting_at"),
      summary: cleanText(input.meeting_summary, "meeting_summary", 360),
    };
  } else if (targetStage === "TRIAL") {
    lead.trial = {
      reference: cleanText(input.trial_reference, "trial_reference", 200),
      summary: cleanText(input.trial_summary, "trial_summary", 360),
      started_at: normalizeIso(input.trial_started_at || timestamp, "trial_started_at"),
    };
  } else if (targetStage === "VERIFIED_PAID") {
    if (input.payment_verified_by_owner !== true) {
      throw new Error("VERIFIED_PAID requires explicit owner payment reconciliation");
    }
    const amount = Number(input.payment_amount_usdc);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      throw new Error("payment_amount_usdc must be a positive finite amount");
    }
    lead.payment = {
      reference: cleanText(input.payment_reference, "payment_reference", 240),
      amount_usdc: amount,
      verified_by_owner: true,
      verified_at: normalizeIso(input.payment_verified_at, "payment_verified_at"),
    };
  } else if (targetStage === "DISQUALIFIED") {
    lead.disqualification_reason = cleanText(input.disqualification_reason, "disqualification_reason", 240);
    lead.follow_up_at = null;
  } else if (targetStage === "DO_NOT_CONTACT") {
    lead.do_not_contact_reason = cleanText(input.do_not_contact_reason, "do_not_contact_reason", 240);
    lead.follow_up_at = null;
  }

  lead.stage = targetStage;
  lead.updated_at = timestamp;
  lead.stage_history = [...(lead.stage_history || []), detail].slice(-50);
}

export function applyRevenuePipelineUpdates(state, updates, now = new Date()) {
  assertState(state);
  if (!Array.isArray(updates)) throw new TypeError("pipeline updates must be an array");
  if (updates.length > 10) throw new RangeError("at most 10 pipeline updates are allowed per run");
  const next = structuredClone(state);
  const timestamp = new Date(now).toISOString();
  const touched = new Set();

  for (const input of updates) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("each pipeline update must be an object");
    const action = cleanText(input.action || "update", "action", 32).toLowerCase();
    const key = normalizeLeadKey(input.lead_key);
    if (touched.has(key)) throw new Error("only one update per lead is allowed in a workflow run");
    touched.add(key);

    if (action === "add_inbound") {
      applyInboundLead(next, input, timestamp);
      continue;
    }
    if (action !== "update") throw new Error("unsupported pipeline action: " + action);
    const lead = next.leads.find((row) => row.lead_key === key);
    if (!lead) throw new Error("unknown lead_key: " + key);
    applyStageUpdate(lead, input, timestamp);
  }

  next.updated_at = timestamp;
  assertState(next);
  return next;
}

function nextActionFor(lead, now) {
  if (lead.stage === "DISCOVERED") return "Check for a real buyer-specific signal; technical fit alone is not buying intent.";
  if (lead.stage === "QUALIFIED") return "Review the one-to-one draft and contact manually only through a permitted business channel.";
  if (lead.stage === "CONTACTED") {
    return lead.follow_up_at && Date.parse(lead.follow_up_at) <= now
      ? "Follow up manually if appropriate; check the last interaction and any opt-out first."
      : "Wait for a reply; no automatic reminders or messages are sent.";
  }
  if (lead.stage === "REPLIED") return lead.response?.outcome === "interested" || lead.response?.outcome === "needs_information"
    ? "Answer the question and ask whether a short discovery meeting would help."
    : "Respect the response; record a later re-engagement date only when appropriate.";
  if (lead.stage === "MEETING") return "Run the discovery meeting and confirm workflow, urgency, owner and buying process.";
  if (lead.stage === "TRIAL") return "Review trial usage and value with the buyer before proposing a paid continuation.";
  if (lead.stage === "VERIFIED_PAID") return "Reconcile the receipt in the commercial ledger and support repeat usage or expansion.";
  if (lead.stage === "DISQUALIFIED") return "No further sales action.";
  return "Suppressed. Do not contact this lead.";
}

export function buildRevenuePipelineReport(state, now = new Date()) {
  assertState(state);
  const nowMs = new Date(now).getTime();
  const counts = Object.fromEntries(Object.keys(TRANSITIONS).map((stage) => [stage, 0]));
  for (const lead of state.leads) counts[lead.stage] = (counts[lead.stage] || 0) + 1;
  const ordered = [...state.leads].sort((a, b) => {
    const priority = Object.keys(TRANSITIONS);
    return priority.indexOf(a.stage) - priority.indexOf(b.stage)
      || (Number(b.fit_score) || 0) - (Number(a.fit_score) || 0)
      || a.lead_key.localeCompare(b.lead_key);
  });
  const dueFollowUps = ordered
    .filter((lead) => ["CONTACTED", "REPLIED"].includes(lead.stage) && lead.follow_up_at && Date.parse(lead.follow_up_at) <= nowMs)
    .map((lead) => ({ lead_key: lead.lead_key, lead_name: lead.lead_name, stage: lead.stage, follow_up_at: lead.follow_up_at, next_action: nextActionFor(lead, nowMs) }));

  const leads = ordered.map((lead) => ({
    lead_key: lead.lead_key,
    lead_name: lead.lead_name,
    source_kind: lead.source_kind,
    source_url: lead.source_url,
    source_reference: lead.source_reference || null,
    fit_score: lead.fit_score,
    fit_band: lead.fit_band,
    stage: lead.stage,
    buying_intent_verified: lead.buying_intent_verified === true,
    buyer_signal_type: lead.qualification?.buyer_signal_type || null,
    contact_channel: lead.contact?.channel || null,
    contact_basis: lead.contact?.basis || null,
    reply_outcome: lead.response?.outcome || null,
    follow_up_at: lead.follow_up_at,
    last_seen_at: lead.last_seen_at,
    updated_at: lead.updated_at,
    next_action: nextActionFor(lead, nowMs),
    outreach_draft: lead.stage === "QUALIFIED" ? lead.outreach_draft : null,
    payment_amount_usdc: lead.payment?.amount_usdc || null,
    payment_reference: lead.payment?.reference || null,
  }));

  const paid = ordered.filter((lead) => lead.payment?.verified_by_owner === true);
  return {
    schema_version: "geomacro.revenue-pipeline-report.v1",
    generated_at: new Date(now).toISOString(),
    state_updated_at: state.updated_at,
    summary: {
      total_leads: ordered.length,
      stage_counts: counts,
      qualified_or_later: ordered.filter((lead) => !["DISCOVERED", "DISQUALIFIED", "DO_NOT_CONTACT"].includes(lead.stage)).length,
      owner_confirmed_contacts: ordered.filter((lead) => lead.contact?.manual_confirmation === true).length,
      replies: ordered.filter((lead) => lead.response).length,
      active_trials: counts.TRIAL,
      owner_verified_paid_customers: paid.length,
      owner_verified_paid_usdc: Number(paid.reduce((sum, lead) => sum + Number(lead.payment.amount_usdc || 0), 0).toFixed(6)),
      due_follow_ups: dueFollowUps.length,
      suppressed_leads: counts.DO_NOT_CONTACT,
      outbound_messages_sent_by_automation: 0,
      payment_verification_mode: "OWNER_ATTESTED_REFERENCE_REQUIRED; WALLET_BALANCE_IS_NOT_REVENUE",
      state_persistence_mode: "GITHUB_ACTIONS_CACHE_BEST_EFFORT_NOT_A_FINANCIAL_SYSTEM_OF_RECORD",
    },
    due_follow_ups: dueFollowUps,
    leads,
    operating_rules: [
      "Public GitHub fit is a discovery signal, never verified buying intent.",
      "Qualification requires a buyer-specific signal and recorded evidence.",
      "A CONTACTED stage is recorded only after the owner confirms a permitted manual contact; this system sends no email or DM.",
      "Replies, meetings and trials are owner-recorded summaries; do not store private message bodies or personal contact details here.",
      "VERIFIED_PAID requires owner reconciliation with a receipt or transaction reference and a positive USDC amount.",
      "DO_NOT_CONTACT is a permanent suppression state in this pipeline.",
    ],
  };
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeJsonAtomic(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporary = filePath + ".tmp";
  await fs.writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  await fs.rename(temporary, filePath);
}

function parseUpdates(raw) {
  if (String(raw || "").length > 20000) throw new RangeError("pipeline updates JSON exceeds 20,000 characters");
  const parsed = JSON.parse(raw || "[]");
  if (!Array.isArray(parsed)) throw new TypeError("REVENUE_PIPELINE_UPDATES_JSON must be a JSON array");
  return parsed;
}

async function run() {
  const args = new Map(process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : true];
  }));
  const root = process.cwd();
  const artifactPath = path.resolve(root, String(args.get("artifact") || "artifacts/gtm/latest-run.json"));
  const statePath = path.resolve(root, String(args.get("state") || "artifacts/gtm/revenue-pipeline-state.json"));
  const reportPath = path.resolve(root, String(args.get("report") || "artifacts/gtm/revenue-pipeline-report.json"));
  const artifact = await readJson(artifactPath, null);
  if (!artifact || typeof artifact !== "object") throw new Error("Auto-GTM artifact is missing or invalid");

  let updatesRaw = process.env.REVENUE_PIPELINE_UPDATES_JSON || "[]";
  if (args.has("updates-file")) updatesRaw = await fs.readFile(path.resolve(root, String(args.get("updates-file"))), "utf8");
  const updates = parseUpdates(updatesRaw);
  const stateKey = process.env.REVENUE_PIPELINE_STATE_KEY;
  if (!stateKey) {
    if (updates.length > 0) {
      throw new Error("CRM updates are disabled until the production Environment secret REVENUE_PIPELINE_STATE_KEY is configured; no private buyer data was written");
    }
    artifact.revenue_pipeline = {
      tracking_enabled: false,
      reason: "REVENUE_PIPELINE_STATE_KEY is not configured; private CRM state is not persisted in a public repository",
      outbound_messages_sent_by_automation: 0,
    };
    delete artifact.revenue_pipeline_report;
    await writeJsonAtomic(artifactPath, artifact);
    process.stdout.write("Revenue conversion tracking is safely disabled until its encryption key is configured.\\n");
    if (process.env.GITHUB_STEP_SUMMARY) {
      await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,
        "\\n### Revenue Conversion Pipeline\\n- Tracking is disabled until the production Environment secret REVENUE_PIPELINE_STATE_KEY is configured.\\n- No private buyer state was written to a public cache or artifact.\\n- Automated outbound messages sent: **0**\\n",
        "utf8");
    }
    return;
  }
  parseRevenuePipelineKey(stateKey);
  const previousState = await readJson(statePath, createRevenuePipelineState());
  const discovered = artifact.prospect_discovery?.prospects || [];
  const mergedState = mergeDiscoveredProspects(previousState, discovered);
  const state = applyRevenuePipelineUpdates(mergedState, updates);
  const report = buildRevenuePipelineReport(state);

  artifact.revenue_pipeline = {
    tracking_enabled: true,
    report_encrypted: true,
    state_encrypted: true,
    outbound_messages_sent_by_automation: 0,
    payment_verification_mode: "OWNER_ATTESTED_REFERENCE_REQUIRED",
  };
  delete artifact.revenue_pipeline_report;
  await writeJsonAtomic(statePath, state);
  await writeJsonAtomic(reportPath, report);
  await writeJsonAtomic(artifactPath, artifact);
  process.stdout.write("Revenue conversion pipeline processed; private state and report will be encrypted before persistence.\\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,
      "\\n### Revenue Conversion Pipeline\\n- Owner-recorded CRM update processed.\\n- Private state and report are encrypted before cache/artifact persistence.\\n- Automated outbound messages sent: **0**\\n",
      "utf8");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  run().catch((error) => {
    process.stderr.write("Revenue pipeline error: " + (error?.message || String(error)) + "\n");
    process.exitCode = 1;
  });
}

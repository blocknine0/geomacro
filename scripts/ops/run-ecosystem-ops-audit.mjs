import fs from "node:fs/promises";
import path from "node:path";

const ORIGIN = String(process.env.GEOMACRO_CANONICAL_ORIGIN || "https://geomacro.live").replace(/\/$/, "");
const OUT_DIR = path.resolve(process.cwd(), "artifacts/ops");
const TIMEOUT_MS = 15_000;
const USER_AGENT = "geomacro-ecosystem-ops-audit/1.0";
const now = new Date().toISOString();

if (!ORIGIN.startsWith("https://")) {
  throw new Error("GEOMACRO_CANONICAL_ORIGIN must use HTTPS");
}

const checks = [];
const warnings = [];
const recommendations = [];

function record(name, status, details = {}) {
  checks.push({ name, status, checked_at: now, ...details });
}

async function fetchText(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: "follow",
      ...options,
      headers: {
        "user-agent": USER_AGENT,
        accept: "application/json, text/event-stream, text/html;q=0.9, */*;q=0.8",
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      url: response.url || url,
      content_type: response.headers.get("content-type") || "",
      session_id: response.headers.get("mcp-session-id") || null,
      text: text.slice(0, 512_000),
    };
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const dataLines = text.split(/\r?\n/).filter(line => line.startsWith("data:"));
    for (const line of dataLines.reverse()) {
      try { return JSON.parse(line.slice(5).trim()); } catch { /* try next event */ }
    }
    return null;
  }
}

async function probeJson(name, route) {
  const url = new URL(route, ORIGIN).toString();
  try {
    const response = await fetchText(url);
    const json = parseJson(response.text);
    record(name, response.ok && json ? "PASS" : "WARN", {
      http_status: response.status,
      content_type: response.content_type,
      final_url: response.url,
      json_received: Boolean(json),
      ...(json && typeof json === "object" ? { top_level_keys: Object.keys(json).slice(0, 30) } : {}),
    });
    if (!response.ok || !json) warnings.push(`${name}: HTTP ${response.status}, JSON=${Boolean(json)}`);
    return { response, json };
  } catch (error) {
    record(name, "WARN", { error: error instanceof Error ? error.message : String(error) });
    warnings.push(`${name}: request failed`);
    return { response: null, json: null };
  }
}

function pricingRows(value) {
  if (!Array.isArray(value)) return null;
  return value.map(row => ({
    capability: row?.capability,
    variants: Array.isArray(row?.variants)
      ? row.variants.map(variant => ({
          variant: variant?.variant,
          price: variant?.price_usdc ?? variant?.amount_usdc ?? variant?.price,
          currency: variant?.currency || "USDC",
        })).sort((a, b) => String(a.variant).localeCompare(String(b.variant)))
      : [],
  })).sort((a, b) => String(a.capability).localeCompare(String(b.capability)));
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function mcpToolsList() {
  const url = new URL("/api/mcp", ORIGIN).toString();
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2026-07-28",
  };
  try {
    const initialize = await fetchText(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2026-07-28",
          capabilities: {},
          clientInfo: { name: "geomacro-ecosystem-ops-audit", version: "1.0.0" },
        },
      }),
    });
    const initialized = parseJson(initialize.text);
    if (!initialize.ok || !initialized?.result?.serverInfo) {
      record("MCP initialize", "WARN", { http_status: initialize.status, json_received: Boolean(initialized) });
      warnings.push("MCP initialize did not return a valid serverInfo object");
      return null;
    }

    const listHeaders = { ...headers };
    if (initialize.session_id) listHeaders["mcp-session-id"] = initialize.session_id;
    const listed = await fetchText(url, {
      method: "POST",
      headers: listHeaders,
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    });
    const payload = parseJson(listed.text);
    const tools = Array.isArray(payload?.result?.tools) ? payload.result.tools : null;
    if (!listed.ok || !tools) {
      record("MCP tools/list", "WARN", { http_status: listed.status, json_received: Boolean(payload) });
      warnings.push("MCP tools/list did not return a tools array");
      return null;
    }
    const names = tools.map(tool => tool?.name).filter(name => typeof name === "string").sort();
    const required = [
      "catalog_discovery",
      "check_query_availability",
      "paid_structured_answer",
      "risk_gate_decision_context",
      "verify_risk_object",
    ];
    const missing = required.filter(name => !names.includes(name));
    const byName = new Map(tools.map(tool => [tool?.name, tool]));
    const catalogTool = byName.get("catalog_discovery");
    const availabilityTool = byName.get("check_query_availability");
    const isFreeReadOnly = tool => Boolean(tool &&
      tool._meta?.["geomacro/paid"] === false &&
      tool._meta?.["geomacro/executionAuthorized"] === false &&
      tool.annotations?.readOnlyHint === true &&
      tool.annotations?.destructiveHint === false);
    const catalogFreeReadOnly = isFreeReadOnly(catalogTool);
    const availabilityFreeReadOnly = isFreeReadOnly(availabilityTool);
    record("MCP tools/list", missing.length ? "WARN" : "PASS", {
      http_status: listed.status,
      tool_count: names.length,
      tool_names: names,
      required_tool_gaps: missing,
      catalog_discovery_free_read_only: catalogFreeReadOnly,
      check_query_availability_free_read_only: availabilityFreeReadOnly,
    });
    if (missing.length) warnings.push(`MCP required tools missing: ${missing.join(", ")}`);
    const buyerSelectionReady = !missing.includes("catalog_discovery") &&
      !missing.includes("check_query_availability") &&
      catalogFreeReadOnly && availabilityFreeReadOnly;
    record("MCP buyer selection safety", buyerSelectionReady ? "PASS" : "WARN", {
      catalog_discovery_free_read_only: catalogFreeReadOnly,
      check_query_availability_free_read_only: availabilityFreeReadOnly,
      rule: "No-charge catalog and exact-query preflight must both be read-only and explicitly unpaid.",
    });
    if (!buyerSelectionReady) {
      warnings.push("MCP buyer selection flow is missing or its no-charge tools are not marked free/read-only.");
      recommendations.push("Expose catalog_discovery and check_query_availability as unpaid, read-only MCP tools before routing agents to paid capabilities.");
    }
    return { count: names.length, names };
  } catch (error) {
    record("MCP initialize/tools/list", "WARN", { error: error instanceof Error ? error.message : String(error) });
    warnings.push("MCP handshake failed");
    return null;
  }
}

async function probeDirectory(name, url) {
  try {
    const response = await fetchText(url);
    const lower = response.text.toLowerCase();
    const providerMentioned = lower.includes("geomacro") || lower.includes("geo macro");
    record(`Directory: ${name}`, response.ok && providerMentioned ? "PASS" : "WARN", {
      http_status: response.status,
      provider_mentioned_in_response: providerMentioned,
      final_url: response.url,
      verification_level: "PUBLIC_HTTP_RESPONSE_ONLY_NOT_A_PARTNERSHIP_OR_CUSTOMER_CLAIM",
    });
    if (!response.ok || !providerMentioned) warnings.push(`${name}: listing visibility not confirmed by public response (HTTP ${response.status})`);
  } catch (error) {
    record(`Directory: ${name}`, "WARN", {
      error: error instanceof Error ? error.message : String(error),
      verification_level: "PUBLIC_HTTP_RESPONSE_ONLY_NOT_A_PARTNERSHIP_OR_CUSTOMER_CLAIM",
    });
    warnings.push(`${name}: public listing probe failed`);
  }
}

const [
  pricing,
  capabilities,
  buyerCatalog,
  domainContract,
  sourceStatus,
  agentCard,
  geomacroAgent,
  x402,
  a2a,
  mcpGet,
] = await Promise.all([
  probeJson("Canonical pricing API", "/api/v1/pricing"),
  probeJson("Intelligence capabilities API", "/api/intelligence/capabilities"),
  probeJson("Keyless buyer catalog", "/api/v1/pricing?view=buyer"),
  probeJson("Three-domain delivery contract", "/api/intelligence/capabilities?view=domains"),
  probeJson("Unified source status", "/api/v1/intelligence/query?view=source-status"),
  probeJson("A2A agent card", "/.well-known/agent-card.json"),
  probeJson("Geomacro agent manifest", "/.well-known/geomacro-agent.json"),
  probeJson("x402 discovery metadata", "/.well-known/x402.json"),
  probeJson("A2A endpoint metadata", "/api/a2a"),
  probeJson("MCP endpoint metadata", "/api/mcp"),
]);

const canonicalVersion = pricing.json?.pricing_version;
const capabilityVersion = capabilities.json?.capability_pricing?.version;
const buyerVersion = buyerCatalog.json?.pricing_version;
const versions = [canonicalVersion, capabilityVersion, buyerVersion].filter(Boolean);
const versionParity = versions.length === 3 && versions.every(value => value === versions[0]);

const canonicalRows = pricingRows(pricing.json?.capabilities);
const capabilityRows = pricingRows(capabilities.json?.capability_pricing?.capabilities);
const buyerRows = pricingRows(buyerCatalog.json?.capabilities);
const priceParity = Boolean(canonicalRows && capabilityRows && buyerRows &&
  sameJson(canonicalRows, capabilityRows) && sameJson(canonicalRows, buyerRows));

record("Pricing contract parity", versionParity && priceParity ? "PASS" : "WARN", {
  canonical_pricing_version: canonicalVersion || null,
  capability_pricing_version: capabilityVersion || null,
  buyer_catalog_pricing_version: buyerVersion || null,
  version_parity: versionParity,
  capability_variant_count: canonicalRows?.reduce((n, row) => n + row.variants.length, 0) ?? null,
  capability_catalog_parity: priceParity,
  note: "Compares machine-readable canonical schedules; monthly packs and Risk Gate tiers are separate billing modes.",
});
if (!versionParity || !priceParity) {
  warnings.push("Canonical pricing, capability discovery and buyer catalog are not fully aligned.");
  recommendations.push("Reconcile all public machine-readable price catalogs against capability-pricing-catalog.ts; do not rewrite historical receipts.");
}

const domainData = domainContract.json;
const categories = domainData?.categories && typeof domainData.categories === "object"
  ? Object.keys(domainData.categories)
  : [];
record("Three-domain scope", categories.length === 3 ? "PASS" : "WARN", {
  categories,
  country_routing_registry_count: domainData?.country_routing_registry_count ?? null,
  corridor_registry_count: domainData?.named_corridor_reference_registry_count ?? null,
  registry_is_data_coverage: domainData?.country_or_corridor_registry_is_data_coverage ?? null,
  note: "Registry size is not proof of country-level live source coverage.",
});
if (categories.length !== 3) warnings.push("Three-domain delivery contract was incomplete.");
if (domainData?.country_or_corridor_registry_is_data_coverage !== false) {
  warnings.push("Coverage contract did not explicitly distinguish registry membership from live data coverage.");
}

const publicLlm = await fetchText(new URL("/llms.txt", ORIGIN).toString());
const commercialAvailabilityPage = await fetchText(
  new URL("/docs/49-commercial-availability", ORIGIN).toString(),
);
const llmsClaimsPaidX402Live =
  /Paid\\s+agent\\s*\\/\\s*x402\\s+access\\s*:\\s*LIVE/i.test(publicLlm.text ?? "");
const docsClaimPaidX402Gated =
  /PRODUCTION\\s+GATED/i.test(commercialAvailabilityPage.text ?? "") &&
  /x402|machine delivery|paid agent/i.test(commercialAvailabilityPage.text ?? "");
const commercialClaimConflict = llmsClaimsPaidX402Live && docsClaimPaidX402Gated;
const commercialClaimStatus = !publicLlm.ok || !commercialAvailabilityPage.ok
  ? "WARN"
  : commercialClaimConflict ? "WARN" : "PASS";
record("Public paid-access claim alignment", commercialClaimStatus, {
  llms_http_status: publicLlm.status,
  commercial_availability_http_status: commercialAvailabilityPage.status,
  llms_claims_paid_x402_live: llmsClaimsPaidX402Live,
  commercial_docs_claim_paid_x402_gated: docsClaimPaidX402Gated,
  conflict_detected: commercialClaimConflict,
  note: "Website Lock protects public/llms.txt; report drift without silently changing the published baseline.",
});
if (commercialClaimConflict) {
  warnings.push("Public llms.txt says paid agent/x402 access is LIVE while Commercial Availability documentation says PRODUCTION GATED.");
  recommendations.push("Review public/llms.txt against the Commercial Availability source of truth after explicit Website Lock approval; do not bypass the published baseline.");
} else if (!publicLlm.ok || !commercialAvailabilityPage.ok) {
  warnings.push("Public paid-access claim alignment could not be fully checked because one website document was unavailable.");
}

const sourceJson = sourceStatus.json;
const sourceSummary = sourceJson && typeof sourceJson === "object"
  ? {
      status: sourceJson.status ?? sourceJson.ok ?? null,
      categories: sourceJson.categories ?? null,
      active_source_count: sourceJson.active_source_count ?? null,
      qualified_observation_count: sourceJson.qualified_observation_count ?? null,
      commercial_eligible_count: sourceJson.commercial_eligible_count ?? null,
      generated_at: sourceJson.generated_at ?? sourceJson.observed_at ?? null,
      top_level_keys: Object.keys(sourceJson).slice(0, 35),
    }
  : null;
record("Source status summary", sourceJson ? "PASS" : "WARN", {
  summary: sourceSummary,
  note: "Only public aggregate fields are retained; this does not claim 2+ commercially usable sources for every country/category.",
});
if (!sourceJson) {
  warnings.push("Public source-status endpoint did not return JSON.");
  recommendations.push("Fix the source-status read path before claiming Hot-100/Next-50 coverage.");
}

const card = agentCard.json;
const cardHasSignature = Boolean(card && (card.signature || card.signatures || card.proof));
record("A2A card signature visibility", cardHasSignature ? "PASS" : "WARN", {
  signature_field_observed: cardHasSignature,
  agent_card_available: Boolean(card),
  a2a_endpoint_protocol: a2a.json?.protocol ?? a2a.json?.protocolVersion ?? null,
});
if (card && !cardHasSignature) {
  warnings.push("Agent Card response did not expose a recognizable signature/proof field.");
  recommendations.push("Review Agent Card signing and publish verifiable key/identity metadata if the A2A directory requires it.");
}

const mcpTools = await mcpToolsList();
if (!mcpGet.json?.ok) warnings.push("MCP GET metadata did not confirm endpoint readiness.");

const x402Data = x402.json;
record("x402 commercial status", x402Data ? "PASS" : "WARN", {
  status: x402Data?.status ?? null,
  production_funds_authorized: x402Data?.productionFundsAuthorized ?? x402Data?.production_funds_authorized ?? null,
  resources_count: Array.isArray(x402Data?.resources) ? x402Data.resources.length : null,
  note: "Discovery metadata is not treated as live payment or settlement proof.",
});
if (!x402Data) warnings.push("x402 discovery metadata was unavailable.");

const directories = [
  ["Circle Agent Marketplace", "https://agents.circle.com/services/geomacro"],
  ["Circle Alliance Directory", "https://partners.circle.com/partner/geomacro"],
  ["Glama MCP Directory", "https://glama.ai/mcp/connectors/io.github.blocknine0/geomacro"],
  ["FastDrop", "https://fastdrop.dev/p/geomacro-global-risk-intelligence"],
  ["MCPServers.org", "https://mcpservers.org/servers/geomacro-live-risk-gate"],
  ["APIs.io", "https://apis.io/providers/geomacro-live/"],
  ["Stork.AI", "https://www.stork.ai/mcp/io-github-blocknine0-geomacro"],
  ["Odel", "https://odel.app/modules/blocknine0/geomacro"],
  ["Serverdex", "https://serverdex.io/server/io-github-blocknine0-geomacro"],
  ["L'Atlas A2A", "https://latlas.dev/en/a2a/geomacro.live"],
];
await Promise.all(directories.map(([name, url]) => probeDirectory(name, url)));

const report = {
  schema: "geomacro.ecosystem-ops-audit.v1",
  generated_at: now,
  canonical_origin: ORIGIN,
  mode: "READ_ONLY_SHADOW",
  side_effects: {
    payment_attempted: false,
    public_post_attempted: false,
    marketplace_submission_attempted: false,
    account_or_profile_mutation_attempted: false,
    external_message_sent: false,
  },
  summary: {
    checks_total: checks.length,
    passed: checks.filter(item => item.status === "PASS").length,
    warnings: checks.filter(item => item.status === "WARN").length,
    pricing_version_parity: versionParity,
    pricing_catalog_parity: priceParity,
    mcp_tool_count: mcpTools?.count ?? null,
    directory_probes: directories.length,
  },
  checks,
  warnings: [...new Set(warnings)],
  recommended_actions: [...new Set(recommendations)],
};

await fs.mkdir(OUT_DIR, { recursive: true });
const jsonPath = path.join(OUT_DIR, "ecosystem-ops-audit.json");
const markdownPath = path.join(OUT_DIR, "ecosystem-ops-audit.md");
await fs.writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

const lines = [
  "# Geomacro Ecosystem Operations Audit",
  "",
  `Generated: ${now}`,
  "",
  "**Mode:** Read-only shadow audit. No payments, posts, submissions, account changes or external messages were attempted.",
  "",
  `- Checks: ${report.summary.checks_total}`,
  `- Passed: ${report.summary.passed}`,
  `- Warnings: ${report.summary.warnings}`,
  `- MCP tools: ${report.summary.mcp_tool_count ?? "not confirmed"}`,
  `- Directory probes: ${report.summary.directory_probes}`,
  "",
  "## Checks",
  "",
  "| Check | Status | Details |",
  "|---|---|---|",
  ...checks.map(item => `| ${item.name.replace(/\|/g, "/")} | ${item.status} | ${String(item.http_status ?? item.note ?? item.error ?? "").replace(/\|/g, "/")} |`),
  "",
  "## Warnings",
  "",
  ...(report.warnings.length ? report.warnings.map(item => `- ${item}`) : ["- None"]),
  "",
  "## Recommended actions",
  "",
  ...(report.recommended_actions.length ? report.recommended_actions.map(item => `- ${item}`) : ["- No additional action inferred from this run."]),
  "",
  "## Interpretation guardrails",
  "",
  "- Directory HTTP reachability does not prove listing acceptance, endorsement, partnership or customer status.",
  "- Country registry membership does not prove live source coverage or commercial eligibility.",
  "- x402 discovery metadata does not prove a payable offer or settlement.",
  "- Public pricing is compared by its machine-readable capability version and variants; old receipts are immutable.",
  "",
];
await fs.writeFile(markdownPath, `${lines.join("\n")}\n`, "utf8");

if (process.env.GITHUB_STEP_SUMMARY) {
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`, "utf8");
}
console.log(JSON.stringify({
  json_artifact: "artifacts/ops/ecosystem-ops-audit.json",
  markdown_artifact: "artifacts/ops/ecosystem-ops-audit.md",
  summary: report.summary,
  warnings: report.warnings,
}, null, 2));

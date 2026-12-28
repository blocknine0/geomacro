const SIGNALS = [
  { pattern: /\bx402\b/i, label: "x402 payment integration", weight: 28 },
  { pattern: /\bmcp\b/i, label: "MCP integration", weight: 17 },
  { pattern: /\b(agent|agents|agentic)\b/i, label: "AI-agent workflow", weight: 9 },
  { pattern: /\b(treasury|cross[- ]border|payments?)\b/i, label: "treasury or payment workflow", weight: 12 },
  { pattern: /\b(fx|foreign exchange|currency)\b/i, label: "FX or currency workflow", weight: 8 },
  { pattern: /\b(supply[- ]chain|procurement|vendor)\b/i, label: "supply-chain or procurement workflow", weight: 10 },
  { pattern: /\b(critical minerals?|rare earths?|lithium|cobalt|copper|nickel)\b/i, label: "critical-minerals exposure", weight: 14 },
  { pattern: /\b(geopolitics|geopolitical|country risk|sovereign risk|sanctions)\b/i, label: "geopolitical or country-risk workflow", weight: 13 },
  { pattern: /\b(macro|macroeconomic|market risk|risk analytics)\b/i, label: "macro or risk analytics", weight: 8 },
  { pattern: /\b(crypto|defi|trading|algo|stablecoin)\b/i, label: "financial automation", weight: 5 },
];

const SEARCH_SEGMENTS = [
  { id: "x402-agent-builders", label: "AI agents and x402", query: "x402 fork:false" },
  { id: "mcp-finance", label: "MCP finance and risk", query: "mcp finance fork:false" },
  { id: "treasury-payments", label: "Treasury and cross-border payments", query: "treasury risk fork:false" },
  { id: "supply-chain-minerals", label: "Supply-chain and critical minerals", query: "supply chain minerals fork:false" },
];

export function buildProspectSearches(sinceDate) {
  const parsed = new Date(sinceDate);
  if (!Number.isFinite(parsed.getTime())) throw new TypeError("sinceDate must be a valid date");
  const since = parsed.toISOString().slice(0, 10);
  return SEARCH_SEGMENTS.map((segment) => ({
    ...segment,
    query: `${segment.query} pushed:>${since}`,
  }));
}

function repositoryText(repository) {
  return [
    repository?.name,
    repository?.full_name,
    repository?.description,
    ...(Array.isArray(repository?.topics) ? repository.topics : []),
  ].filter((value) => typeof value === "string").join(" ").toLowerCase();
}

export function scoreRepositoryProspect(repository) {
  if (!repository || typeof repository.full_name !== "string" || !repository.full_name.includes("/")) return null;
  const searchable = repositoryText(repository);
  const matches = SIGNALS.filter((signal) => signal.pattern.test(searchable));
  const score = Math.min(100, matches.reduce((total, signal) => total + signal.weight, 0));
  if (score < 12) return null;

  return {
    repo_name: String(repository.name || repository.full_name.split("/")[1]),
    full_name: repository.full_name,
    html_url: typeof repository.html_url === "string" ? repository.html_url : null,
    description: typeof repository.description === "string" ? repository.description.replace(/\s+/g, " ").trim().slice(0, 240) : "",
    stars: Number.isFinite(Number(repository.stargazers_count)) ? Number(repository.stargazers_count) : 0,
    owner_login: typeof repository.owner?.login === "string" ? repository.owner.login : repository.full_name.split("/")[0],
    updated_at: typeof repository.updated_at === "string" ? repository.updated_at : null,
    fit_score: score,
    fit_band: score >= 50 ? "strong" : score >= 30 ? "moderate" : "exploratory",
    fit_reasons: matches.map((signal) => signal.label),
    matched_segments: [],
    buying_intent_verified: false,
    outreach_status: "DRAFT_ONLY",
  };
}

export function rankProspectCandidates(candidates, limit = 10) {
  if (!Array.isArray(candidates)) throw new TypeError("candidates must be an array");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new RangeError("limit must be an integer from 1 to 50");

  const byRepository = new Map();
  for (const candidate of candidates) {
    const scored = scoreRepositoryProspect(candidate?.repository);
    if (!scored) continue;
    const segment = typeof candidate?.segment_label === "string" ? candidate.segment_label : null;
    const previous = byRepository.get(scored.full_name);

    if (!previous) {
      scored.matched_segments = segment ? [segment] : [];
      byRepository.set(scored.full_name, scored);
      continue;
    }

    if (segment && !previous.matched_segments.includes(segment)) previous.matched_segments.push(segment);
    if (scored.fit_score > previous.fit_score) {
      const mergedSegments = previous.matched_segments;
      Object.assign(previous, scored, { matched_segments: mergedSegments });
    }
  }

  return [...byRepository.values()]
    .sort((a, b) => b.fit_score - a.fit_score || b.stars - a.stars || a.full_name.localeCompare(b.full_name))
    .slice(0, limit);
}

export function buildProspectOutreachDraft(prospect, origin = "https://geomacro.live") {
  if (!prospect || typeof prospect.full_name !== "string") throw new TypeError("prospect.full_name is required");
  const base = new URL(origin);
  if (base.protocol !== "https:") throw new TypeError("origin must use HTTPS");
  const docsUrl = new URL("/llms.txt", base).toString();
  const explorerUrl = new URL("/risk-gate", base).toString();

  const focus = prospect.matched_segments?.[0] || "AI-enabled decision workflows";
  const description = String(prospect.description || "").trim();
  const context = description
    ? `I found your public project ${prospect.full_name} while researching ${focus.toLowerCase()}. Its public description mentions: "${description.slice(0, 180)}".`
    : `I found your public project ${prospect.full_name} while researching ${focus.toLowerCase()}.`;

  return [
    `Subject: Possible Geomacro integration for ${prospect.repo_name || prospect.full_name}`,
    "",
    `Hello ${prospect.owner_login || "team"},`,
    "",
    context,
    "",
    "Geomacro provides structured geopolitical, macro/FX and critical-minerals risk context for human and machine workflows. It may be useful as an optional pre-execution context check where country, corridor or supply-chain exposure matters. Geomacro returns advisory intelligence; it does not execute transactions or replace your own policy controls.",
    "",
    `You can review the integration overview at ${docsUrl} and try the public Risk Gate Explorer at ${explorerUrl}.`,
    "",
    "Would a short, project-specific integration example be useful?",
    "",
    "Regards,",
    "Geomacro",
  ].join("\n");
}

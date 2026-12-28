import fs from "node:fs";
import {
  buildProspectSearches,
  rankProspectCandidates,
  buildProspectOutreachDraft,
} from "../marketing/revenue-prospect-engine.mjs";

const DRY_RUN = process.argv.includes("--dry-run") || process.env.AUTO_GTM_DRY_RUN === "true";
const BASE_URL = "https://geomacro.live";
const INDEXNOW_KEY = "e8a4f2c9b1d7403e8f6a5c2d9b4e1a70";
const TODAY = new Date().toISOString().slice(0, 10);
const MERCHANT_WALLET = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5";

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "user-agent": "GeoMacro-AutoGTM/2.0 (+https://geomacro.live)",
      accept: "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function fetchUsdcBalance(rpcUrl, tokenAddress, wallet) {
  try {
    const padded = wallet.toLowerCase().replace(/^0x/, "").padStart(64, "0");
    const callData = `0x70a08231${padded}`;
    const res = await fetchJson(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to: tokenAddress, data: callData }, "latest"],
      }),
    });
    const hex = res.data?.result;
    if (!hex || typeof hex !== "string" || !hex.startsWith("0x")) return null;
    const atomic = BigInt(hex);
    return (Number(atomic) / 1e6).toFixed(2);
  } catch {
    return null;
  }
}

async function fetchCloudflareTraffic() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  let zoneId = process.env.CLOUDFLARE_ZONE_ID;
  if (!token) return null;
  if (!zoneId) {
    const z = await fetchJson("https://api.cloudflare.com/client/v4/zones?name=geomacro.live", {
      headers: { authorization: `Bearer ${token}` },
    });
    zoneId = z.data?.result?.[0]?.id;
  }
  if (!zoneId) return null;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const query = `query($zoneTag: String!, $since: Date!, $until: Date!) {
    viewer {
      zones(filter: { zoneTag: $zoneTag }) {
        httpRequests1dGroups(limit: 2, filter: { date_geq: $since, date_leq: $until }, orderBy: [date_DESC]) {
          dimensions { date }
          sum { requests pageViews }
          uniq { uniques }
        }
      }
    }
  }`;
  const res = await fetchJson("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query, variables: { zoneTag: zoneId, since, until: TODAY } }),
  });
  const groups = res.data?.data?.viewer?.zones?.[0]?.httpRequests1dGroups;
  return Array.isArray(groups) ? groups : null;
}

async function queryD1(sql) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const dbId = process.env.D1_DATABASE_ID;
  if (!token || !accountId || !dbId) return null;
  const res = await fetchJson(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${dbId}/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ sql }),
    },
  );
  if (!res.ok || !res.data?.success) return null;
  return res.data?.result?.[0]?.results || [];
}

async function collectRevenueAndTraffic() {
  const [baseBal, polyBal, cfTraffic, payPerCallRows] = await Promise.all([
    fetchUsdcBalance("https://mainnet.base.org", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", MERCHANT_WALLET),
    fetchUsdcBalance("https://polygon-bor-rpc.publicnode.com", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", MERCHANT_WALLET),
    fetchCloudflareTraffic(),
    queryD1(`SELECT
      COUNT(*) AS total_calls,
      COALESCE(SUM(CAST(amount_atomic AS REAL)), 0) / 1000000.0 AS total_usdc,
      SUM(CASE WHEN occurred_at >= datetime('now', '-1 day') THEN 1 ELSE 0 END) AS calls_24h,
      COALESCE(SUM(CASE WHEN occurred_at >= datetime('now', '-1 day') THEN CAST(amount_atomic AS REAL) ELSE 0 END), 0) / 1000000.0 AS usdc_24h
      FROM usdc_pay_per_call_receipts`),
  ]);

  const lines = ["### Traffic & Revenue Telemetry"];
  if (cfTraffic && cfTraffic.length > 0) {
    for (const group of cfTraffic) {
      lines.push(`- Cloudflare (${group.dimensions?.date}): **${group.uniq?.uniques ?? 0}** unique visitors, **${group.sum?.pageViews ?? 0}** pageviews, **${group.sum?.requests ?? 0}** total requests`);
    }
  } else {
    lines.push("- Cloudflare traffic: unavailable (missing read-only credentials or no data)");
  }

  if (payPerCallRows && payPerCallRows[0]) {
    const row = payPerCallRows[0];
    lines.push(`- x402 Pay-Per-Call ledger (24h): **${row.calls_24h ?? 0}** recorded calls (**$${Number(row.usdc_24h ?? 0).toFixed(2)} USDC**) | All-time: **${row.total_calls ?? 0}** calls (**$${Number(row.total_usdc ?? 0).toFixed(2)} USDC**)`);
    lines.push("- Ledger totals are operational telemetry, not independently reconciled external-customer revenue.");
  } else {
    lines.push("- D1 x402 revenue: unavailable or no matching receipt rows");
  }

  lines.push(`- Merchant wallet balance observation: Base **$${baseBal ?? "n/a"}** | Polygon **$${polyBal ?? "n/a"}** USDC`);
  lines.push("- Wallet balance is not a revenue measure; transfers, treasury movements and other receipts may affect it.");
  return lines;
}

async function collectDailyLeads() {
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const segments = buildProspectSearches(since);
  const headers = {
    accept: "application/vnd.github+json",
    ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
  };

  const searched = await Promise.all(segments.map(async (segment) => {
    try {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(segment.query)}&sort=updated&order=desc&per_page=10`;
      const response = await fetchJson(url, { headers });
      if (!response.ok) {
        return { segment, items: [], error: `HTTP ${response.status}` };
      }
      return { segment, items: Array.isArray(response.data?.items) ? response.data.items : [], error: null };
    } catch (error) {
      return { segment, items: [], error: error instanceof Error ? error.message : String(error) };
    }
  }));

  const candidates = searched.flatMap(({ segment, items }) =>
    items.map((repository) => ({ repository, segment_label: segment.label })),
  );
  const prospects = rankProspectCandidates(candidates, 8).map((prospect) => ({
    ...prospect,
    outreach_draft: buildProspectOutreachDraft(prospect, BASE_URL),
    source_type: "PUBLIC_GITHUB_REPOSITORY_METADATA",
    buying_intent_verified: false,
    contact_attempted: false,
  }));

  const lines = [
    "### Daily Prospect Candidates",
    `- Discovery window: projects pushed in the previous 14 days (since ${since.slice(0, 10)})`,
    "- Fit scores measure public technical relevance only; they do not prove buying intent, budget, consent or a customer relationship.",
    "- No messages, DMs or emails are sent by this lead-discovery stage.",
  ];

  for (const result of searched) {
    if (result.error) lines.push(`- ${result.segment.label}: lookup unavailable (${result.error})`);
  }

  if (prospects.length === 0) {
    lines.push("- No recent public repositories met the current minimum fit threshold.");
  }

  for (const prospect of prospects) {
    lines.push(
      `- **${prospect.full_name}** — ${prospect.fit_band} fit (${prospect.fit_score}/100), ${prospect.stars} stars`,
      `  - Project: ${prospect.html_url || "URL unavailable"}`,
      `  - Segments: ${prospect.matched_segments.join("; ") || "general technical fit"}`,
      `  - Signals: ${prospect.fit_reasons.join("; ")}`,
      "  - Contact stage: DRAFT ONLY; no contact attempted.",
      "  - Suggested one-to-one note:",
      "    ```text",
      ...prospect.outreach_draft.split("\n").map((line) => `    ${line}`),
      "    ```",
    );
  }

  return {
    lines,
    prospects,
    search_errors: searched.filter((result) => result.error).map((result) => ({
      segment: result.segment.id,
      error: result.error,
    })),
    searched_since: since,
  };
}

function selectQualityFinds(payload) {
  const cards = Array.isArray(payload?.cards) ? payload.cards : [];
  const seen = new Set();
  const deduped = [];
  for (const card of cards) {
    const domain = String(card?.domain || "global").toUpperCase();
    const rawHeadline = String(card?.headline || "").trim();
    const key = domain + ":" + rawHeadline.toLowerCase();
    if (!rawHeadline || seen.has(key)) continue;
    seen.add(key);
    deduped.push(card);
  }
  const byDomain = [];
  for (const domain of ["macro", "geopolitics", "rare_earth"]) {
    const match = deduped.find((card) => String(card?.domain || "").toLowerCase() === domain);
    if (match) byDomain.push(match);
  }
  for (const card of deduped) {
    if (byDomain.length >= 5) break;
    if (!byDomain.includes(card)) byDomain.push(card);
  }
  return byDomain;
}

function formatFindBullet(item) {
  const rawDomain = String(item.domain || "GLOBAL").toLowerCase();
  const domain = rawDomain === "rare_earth" ? "CRITICAL_MINERALS" : rawDomain.toUpperCase();
  const countries = Array.isArray(item.subjects?.countries) ? item.subjects.countries.join(", ") : "";
  let headline = String(item.headline || "Verified risk observation").replace(/\s+/g, " ").trim();
  if (/^actor not verified:/i.test(headline)) {
    headline = headline.replace(/^actor not verified:\s*/i, rawDomain === "rare_earth" ? "Supply-Chain Signal: " : "Policy & Security Signal: ");
  }
  let why = String(item.why_it_matters || "").replace(/^WHY IT MATTERS\s*[—-]\s*/i, "").replace(/\s+/g, " ").trim();
  if (why.length > 220) why = why.slice(0, 220).replace(/\s+\S*$/, "") + "...";
  const tag = countries ? `[${domain} | ${countries}]` : `[${domain}]`;
  return why ? `- **${tag}** ${headline} - ${why}` : `- **${tag}** ${headline}`;
}

const BUYER_ANGLES = [
  {
    tag: "fintech",
    titlePrefix: "Cross-Border Treasury & FX Risk Gate Brief",
    hook: "Cross-border payment and treasury workflows can be exposed to sudden sanctions, central-bank and corridor shocks. Geomacro provides structured risk context for human and machine decisions.",
  },
  {
    tag: "supplychain",
    titlePrefix: "Critical Minerals & Supply-Chain Risk Brief",
    hook: "Export controls and corridor disruptions can affect procurement and supplier-country exposure. Geomacro provides structured country and corridor context for supply-chain workflows.",
  },
  {
    tag: "agents",
    titlePrefix: "AI Agent & Quant Risk Gate Brief",
    hook: "AI agents and automated workflows can benefit from a separate geopolitical, macro and critical-minerals context check before an action is considered.",
  },
];

function buildDevtoArticle(finds) {
  const bullets = finds.slice(0, 5).map(formatFindBullet).join("\n");
  const dayIndex = Math.floor(Date.now() / 86400000) % BUYER_ANGLES.length;
  const angle = BUYER_ANGLES[dayIndex];
  const title = `${angle.titlePrefix} (${TODAY})`;
  const body = `${angle.hook}

## Today's Public Risk Signals
${bullets || "- No qualifying public risk signals were available for this brief."}

## Explore Geomacro
Geomacro provides structured geopolitical, macro/FX and critical-minerals risk context. It is an advisory intelligence layer, not an execution system.

- **Public Risk Gate Explorer**: https://geomacro.live/risk-gate
- **Check current availability before any paid request**: https://geomacro.live/api/x402/risk/availability
- **Machine integration overview**: https://geomacro.live/llms.txt
- **MCP endpoint and API documentation**: https://geomacro.live/openapi.json

A listed price or marketplace entry alone does not mean a capability is available for sale. Check current availability and commercial eligibility before use.
`;
  return { title, body, extraTag: angle.tag };
}

function buildTweetText(finds) {
  const first = finds[0];
  const rawDomain = String(first?.domain || "GLOBAL").toLowerCase();
  const domain = rawDomain === "rare_earth" ? "CRITICAL_MINERALS" : rawDomain.toUpperCase();
  let headline = String(first?.headline || "Live global risk signals updated").replace(/\s+/g, " ").trim();
  headline = headline.replace(/^actor not verified:\s*/i, "").slice(0, 125);
  return `Geomacro Risk Brief (${TODAY}) [${domain}]: ${headline}\n\nExplore the public Risk Gate and check current availability: https://geomacro.live/risk-gate`;
}

function buildSecondTweetText() {
  const dayIndex = Math.floor(Date.now() / 86400000) % BUYER_ANGLES.length;
  const variants = [
    "Cross-border treasury and FX teams: add structured country and corridor risk context before payout workflows proceed. Explore: https://geomacro.live/risk-gate",
    "Supply-chain teams: monitor geopolitical and critical-minerals exposure with structured country and corridor intelligence. Explore: https://geomacro.live/llms.txt",
    "AI-agent and MCP developers: inspect Geomacro's advisory Risk Gate and machine integration documentation. Check current availability before use: https://geomacro.live/openapi.json",
  ];
  return variants[dayIndex] || variants[0];
}

async function run() {
  const summaryLines = [`## GeoMacro Auto-GTM Run (${TODAY})`, `Dry run: \`${DRY_RUN}\``];

  const [findsRes, keyRes, telemetryLines, leadReport] = await Promise.all([
    fetchJson(`${BASE_URL}/api/v1/finds`),
    fetchJson(`${BASE_URL}/v1/risk-stream/commercial-public-key`),
    collectRevenueAndTraffic(),
    collectDailyLeads(),
  ]);

  if (!findsRes.ok) throw new Error(`Failed to fetch /api/v1/finds: HTTP ${findsRes.status}`);
  const finds = selectQualityFinds(findsRes.data);
  summaryLines.push(`- High-signal finds selected: **${finds.length}**`);
  summaryLines.push(`- Commercial public-key endpoint HTTP status: **${keyRes.status}** (availability is not inferred from this status)`);

  if (finds.length === 0) {
    summaryLines.push("- No qualifying public signals; external content publishing skipped.");
  } else {
    const article = buildDevtoArticle(finds);
    const tweetText = buildTweetText(finds);
    const secondTweet = buildSecondTweetText();

    if (DRY_RUN) {
      summaryLines.push(`- [DRY RUN] Dev.to title: \`${article.title}\``);
    } else {
      const indexRes = await fetchJson("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: "geomacro.live",
          key: INDEXNOW_KEY,
          keyLocation: `${BASE_URL}/${INDEXNOW_KEY}.txt`,
          urlList: [
            `${BASE_URL}/`,
            `${BASE_URL}/risk-gate`,
            `${BASE_URL}/intelligence`,
            `${BASE_URL}/pricing`,
            `${BASE_URL}/llms.txt`,
            `${BASE_URL}/openapi.json`,
            `${BASE_URL}/.well-known/mcp/server-card.json`,
          ],
        }),
      });
      summaryLines.push(`- IndexNow ping: **HTTP ${indexRes.status}**`);

      if (process.env.DEVTO_API_KEY) {
        const devtoRes = await fetchJson("https://dev.to/api/articles", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "api-key": process.env.DEVTO_API_KEY,
          },
          body: JSON.stringify({
            article: {
              title: article.title,
              published: true,
              body_markdown: article.body,
              tags: ["ai", "fintech", "mcp", article.extraTag || "geopolitics"],
              canonical_url: `${BASE_URL}/intelligence?brief=${TODAY}`,
            },
          }),
        });
        summaryLines.push(`- Dev.to publish: **HTTP ${devtoRes.status}** ${devtoRes.data?.url || ""}`);
      } else {
        summaryLines.push("- Dev.to publish: skipped (DEVTO_API_KEY not configured)");
      }
    }

    summaryLines.push(
      "",
      "### Ready-to-Copy X Posts (@GeomacroLive) — manual publishing only; no X API call is made",
      "**Post 1 (Daily Signal):**",
      "```text",
      tweetText,
      "```",
      "**Post 2 (Target Buyer Angle):**",
      "```text",
      secondTweet,
      "```",
    );
  }

  summaryLines.push("", ...leadReport.lines, "", ...telemetryLines);
  const output = summaryLines.join("\n");
  console.log(output);

  const artifact = {
    schema_version: "geomacro.autonomous-revenue-operator-run.v1",
    generated_at_utc: new Date().toISOString(),
    mode: DRY_RUN ? "dry_run" : "daily_gtm",
    prospect_discovery: {
      searched_since: leadReport.searched_since,
      source: "PUBLIC_GITHUB_REPOSITORY_METADATA",
      buying_intent_verified: false,
      contact_attempted: false,
      search_errors: leadReport.search_errors,
      prospects: leadReport.prospects,
    },
    high_signal_find_count: finds.length,
    public_key_endpoint_http_status: keyRes.status,
    telemetry_summary: telemetryLines,
    external_sales_messages_sent: 0,
    x_api_used: false,
  };
  fs.mkdirSync("artifacts/gtm", { recursive: true });
  fs.writeFileSync("artifacts/gtm/latest-run.json", JSON.stringify(artifact, null, 2) + "\n", { mode: 0o600 });

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, output + "\n");
  }
}

run().catch((error) => {
  console.error("Auto-GTM error:", error);
  process.exitCode = 1;
});

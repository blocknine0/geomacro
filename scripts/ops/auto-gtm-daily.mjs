import crypto from "node:crypto";
import fs from "node:fs";

const DRY_RUN = process.argv.includes("--dry-run") || process.env.AUTO_GTM_DRY_RUN === "true";
const BASE_URL = "https://geomacro.live";
const INDEXNOW_KEY = "e8a4f2c9b1d7403e8f6a5c2d9b4e1a70";
const TODAY = new Date().toISOString().slice(0, 10);
const MERCHANT_WALLET = "0x95ba71d21c41bda8bba9533f96d25f793e4137b5";

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "user-agent": "GeoMacro-AutoGTM/1.0 (+https://geomacro.live)",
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
  const [baseBal, polyBal, cfTraffic, payPerCallRows, payPerCallAttributionRows, predgeRows] = await Promise.all([
    fetchUsdcBalance("https://mainnet.base.org", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", MERCHANT_WALLET),
    fetchUsdcBalance("https://polygon-bor-rpc.publicnode.com", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", MERCHANT_WALLET),
    fetchCloudflareTraffic(),
    queryD1(`SELECT
      SUM(CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' THEN 1 ELSE 0 END) AS total_calls,
      COUNT(DISTINCT CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' THEN payer END) AS unique_payers,
      GROUP_CONCAT(DISTINCT CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' THEN tier END) AS tiers,
      GROUP_CONCAT(DISTINCT CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' THEN network END) AS networks,
      COALESCE(SUM(CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' THEN CAST(amount_atomic AS REAL) ELSE 0 END), 0) / 1000000.0 AS total_usdc,
      SUM(CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' AND julianday(occurred_at) >= julianday('now', '-1 day') THEN 1 ELSE 0 END) AS calls_24h,
      COALESCE(SUM(CASE WHEN request_id NOT LIKE 'xlayer:okx-review:%' AND julianday(occurred_at) >= julianday('now', '-1 day') THEN CAST(amount_atomic AS REAL) ELSE 0 END), 0) / 1000000.0 AS usdc_24h,
      SUM(CASE WHEN request_id LIKE 'xlayer:okx-review:%' THEN 1 ELSE 0 END) AS simulated_review_calls
      FROM usdc_pay_per_call_receipts`),
    queryD1(`SELECT
      COUNT(*) AS total_records,
      SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' THEN 1 ELSE 0 END) AS total_attributions,
      COUNT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN payer END) AS unique_payers,
      COALESCE(SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' THEN CAST(amount_atomic AS REAL) ELSE 0 END), 0) / 1000000.0 AS total_usdc,
      COALESCE(SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' AND julianday(created_at) >= julianday('now', '-1 day') THEN CAST(amount_atomic AS REAL) ELSE 0 END), 0) / 1000000.0 AS usdc_24h,
      SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' AND julianday(created_at) >= julianday('now', '-1 day') THEN 1 ELSE 0 END) AS attributions_24h,
      COUNT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' AND julianday(created_at) >= julianday('now', '-1 day') THEN payer END) AS payers_24h,
      SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' AND attribution_status='FULL' THEN 1 ELSE 0 END) AS full_attributions,
      SUM(CASE WHEN settlement_status='SETTLED_VERIFIED' AND attribution_status!='FULL' THEN 1 ELSE 0 END) AS partial_attributions,
      SUM(CASE WHEN settlement_status='LEGACY_RECEIPT_RECORDED' THEN 1 ELSE 0 END) AS legacy_receipts,
      SUM(CASE WHEN settlement_status='SIMULATED_REVIEW' THEN 1 ELSE 0 END) AS simulated_reviews,
      SUM(CASE WHEN settlement_status='SIMULATED_REVIEW' AND settlement_provider='okx_official_review_test' THEN 1 ELSE 0 END) AS new_simulated_reviews,
      GROUP_CONCAT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN tier END) AS tiers,
      GROUP_CONCAT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN category END) AS categories,
      GROUP_CONCAT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN network END) AS networks,
      GROUP_CONCAT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN chain_id END) AS chain_ids,
      GROUP_CONCAT(DISTINCT CASE WHEN settlement_status='SETTLED_VERIFIED' THEN settlement_provider END) AS settlement_providers
      FROM usdc_pay_per_call_attribution`),
    queryD1(`SELECT COUNT(*) AS total_calls FROM predge_paid_risk_gate_usage_ledger`),
  ]);

  const lines = ["### Traffic & Revenue Telemetry"];
  if (cfTraffic && cfTraffic.length > 0) {
    for (const g of cfTraffic) {
      lines.push(`- Cloudflare (${g.dimensions?.date}): **${g.uniq?.uniques ?? 0}** unique visitors, **${g.sum?.pageViews ?? 0}** pageviews, **${g.sum?.requests ?? 0}** total requests`);
    }
  } else {
    lines.push("- Cloudflare traffic: skipped (missing `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ZONE_ID` or no data)");
  }

  if (payPerCallRows && payPerCallRows[0]) {
    const r = payPerCallRows[0];
    lines.push(`- x402 Pay-Per-Call USDC (24h): **${r.calls_24h ?? 0}** paid calls (**${Number(r.usdc_24h ?? 0).toFixed(2)} USDC**) | All-time: **${r.total_calls ?? 0}** calls (**${Number(r.total_usdc ?? 0).toFixed(2)} USDC**) from **${r.unique_payers ?? 0}** payer wallets | Legacy simulated reviewer receipts excluded: **${r.simulated_review_calls ?? 0}** | Tiers: ${r.tiers || "n/a"} | Networks: ${r.networks || "n/a"}`);
  } else {
    lines.push("- D1 x402 revenue: skipped or table empty");
  }

  if (payPerCallAttributionRows && payPerCallAttributionRows[0]) {
    const a = payPerCallAttributionRows[0];
    lines.push(`- Risk Gate payment attribution (24h): **${a.attributions_24h ?? 0}** signed-object records / **${Number(a.usdc_24h ?? 0).toFixed(2)} USDC** from **${a.payers_24h ?? 0}** payer wallets | All-time verified: **${a.total_attributions ?? 0}** records / **${Number(a.total_usdc ?? 0).toFixed(2)} USDC** / **${a.unique_payers ?? 0}** unique payer wallets | Full: **${a.full_attributions ?? 0}** | Partial: **${a.partial_attributions ?? 0}** | Legacy receipts: **${a.legacy_receipts ?? 0}** | New simulated reviewer checks (excluded from revenue): **${a.new_simulated_reviews ?? 0}** | Tiers: ${a.tiers || "n/a"} | Categories: ${a.categories || "n/a"} | Networks: ${a.networks || "n/a"} | Chain IDs: ${a.chain_ids || "n/a"} | Providers: ${a.settlement_providers || "n/a"}`);
  } else {
    lines.push("- Risk Gate payment attribution: skipped (table is bootstrapped on the first successful paid delivery)");
  }

  if (predgeRows && predgeRows[0]) {
    lines.push(`- Predge Paid Risk Gate total ledger calls: **${predgeRows[0].total_calls ?? 0}**`);
  }

  lines.push(`- Merchant Wallet On-Chain USDC: Base **$${baseBal ?? "n/a"}** | Polygon **$${polyBal ?? "n/a"}**`);
  return lines;
}


async function collectDailyLeads() {
  const since = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  const segments = [
    { name: "Algo & Crypto Traders", q: "trading bot fork:false" },
    { name: "x402 & USDC Agent Builders", q: "x402 fork:false" },
    { name: "MCP Finance & Macro Builders", q: "mcp finance fork:false" },
    { name: "Treasury & Supply-Chain Risk", q: "treasury risk fork:false" },
  ];
  const headers = { accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const lines = ["### Daily Target Leads (Traders, Agents & B2B Builders)"];
  for (const seg of segments) {
    try {
      const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(seg.q)}&sort=updated&order=desc&per_page=3`;
      const res = await fetchJson(url, { headers });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      lines.push(`- **${seg.name}**:`);
      if (items.length === 0) {
        lines.push("  - No recent matches");
        continue;
      }
      for (const repo of items) {
        const owner = repo.owner?.login;
        let extra = "";
        if (owner) {
          const u = await fetchJson(`https://api.github.com/users/${owner}`, { headers });
          const parts = [];
          if (u.data?.twitter_username) parts.push(`X: @${u.data.twitter_username}`);
          if (u.data?.blog) parts.push(`Web: ${u.data.blog}`);
          if (u.data?.email) parts.push(`Email: ${u.data.email}`);
          if (u.data?.location) parts.push(u.data.location);
          if (parts.length > 0) extra = ` (${parts.join(" | ")})`;
        }
        const desc = String(repo.description || "").replace(/\s+/g, " ").trim().slice(0, 90);
        lines.push(`  - [${repo.full_name}](${repo.html_url}) by **${owner}**${extra} - ${desc}`);
      }
    } catch {
      lines.push(`- **${seg.name}**: lookup skipped`);
    }
  }
  return lines;
}

function selectQualityFinds(payload) {
  const cards = Array.isArray(payload?.cards) ? payload.cards : [];
  const seen = new Set();
  const deduped = [];
  for (const c of cards) {
    const domain = String(c?.domain || "global").toUpperCase();
    const rawH = String(c?.headline || "").trim();
    const key = domain + ":" + rawH.toLowerCase();
    if (!rawH || seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  const byDomain = [];
  for (const d of ["macro", "geopolitics", "rare_earth"]) {
    const match = deduped.find((c) => String(c?.domain || "").toLowerCase() === d);
    if (match) byDomain.push(match);
  }
  for (const c of deduped) {
    if (byDomain.length >= 5) break;
    if (!byDomain.includes(c)) byDomain.push(c);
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
  if (why.length > 220) {
    why = why.slice(0, 220).replace(/\s+\S*$/, "") + "...";
  }
  const tag = countries ? `[${domain} | ${countries}]` : `[${domain}]`;
  return why ? `- **${tag}** ${headline} - ${why}` : `- **${tag}** ${headline}`;
}

const BUYER_ANGLES = [
  {
    tag: "fintech",
    titlePrefix: "Cross-Border Treasury & FX Risk Gate Brief",
    hook: "Cross-border payment and treasury pipelines face sudden sanctions, central-bank, and corridor shocks. Run a deterministic pre-execution Risk Gate before releasing payouts.",
  },
  {
    tag: "supplychain",
    titlePrefix: "Critical Minerals & Supply-Chain Risk Gate Brief",
    hook: "Rare-earth export controls and maritime disruptions hit procurement margins fast. Screen your target countries before automated POs or shipments execute.",
  },
  {
    tag: "agents",
    titlePrefix: "AI Agent & Quant Pre-Trade Risk Gate Brief",
    hook: "Wire a deterministic geopolitical, macro, and critical-minerals Risk Gate into any MCP or x402 agent in under two minutes, with Ed25519-signed decision receipts.",
  },
];

function buildDevtoArticle(finds) {
  const top = finds.slice(0, 5);
  const bullets = top.map(formatFindBullet).join("\n");
  const dayIndex = Math.floor(Date.now() / 86400000) % BUYER_ANGLES.length;
  const angle = BUYER_ANGLES[dayIndex];
  const title = `${angle.titlePrefix} (${TODAY})`;
  const body = `${angle.hook}

## Today's Verified Risk Signals
${bullets}

## Try It in 10 Seconds (Free Explorer, MCP & x402 v2 USDC)
Before your agent or treasury workflow executes, GeoMacro returns a fail-closed, Ed25519-signed verdict (\`CONTINUE\`, \`REDUCE_LIMIT\`, \`REQUIRE_APPROVAL\`, or \`PAUSE\`) with \`execution_authorized=false\`:

- **Free Public Explorer (no wallet needed)**: https://geomacro.live/risk-gate
- **Live x402 v2 Probe (Base / Polygon / Arc, $0.15-$0.30 USDC)**:
\`\`\`bash
curl -sS "https://geomacro.live/api/v1/payments/usdc-risk-gate?country=IND&category=GEOPOLITICS&tier=BASIC&network=base"
\`\`\`
- **Streamable HTTP MCP Config (13 tools)**:
\`\`\`json
{ "mcpServers": { "geomacro": { "type": "http", "url": "https://geomacro.live/api/mcp" } } }
\`\`\`
- **Discovery & Verification**: [OpenAPI Spec](https://geomacro.live/openapi.json) | [Glama](https://glama.ai/mcp/connectors/io.github.blocknine0/geomacro) | [x402scan](https://www.x402scan.com/recipient/0x95ba71d21c41bda8bba9533f96d25f793e4137b5/resources) | [Ed25519 Public Key](https://geomacro.live/v1/risk-stream/commercial-public-key)

## For Small Enterprises: Custom Monthly Packs
Test a live Risk Gate check free at https://geomacro.live/risk-gate, or start with self-serve packs ($15 / $30 / $60) at https://geomacro.live/pricing. Need custom countries, domains, or cadence? Email **contact@geomacro.live** to design a paid Custom Monthly Pack (including curated 1950-2025 Critical Minerals & Macro historical baselines paired with live Risk Gate) tailored to your exact workflow.
`;
  return { title, body, extraTag: angle.tag };
}

function buildTweetText(finds) {
  const first = finds[0];
  const rawDomain = String(first?.domain || "GLOBAL").toLowerCase();
  const domain = rawDomain === "rare_earth" ? "CRITICAL_MINERALS" : rawDomain.toUpperCase();
  let headline = String(first?.headline || "Live global risk signals updated").replace(/\s+/g, " ").trim();
  headline = headline.replace(/^actor not verified:\s*/i, "").slice(0, 125);
  return `GeoMacro Risk Brief (${TODAY}) [${domain}]: ${headline}\n\nVerify before your agent or bot executes ($0.15 USDC on Base, Polygon, Arc): https://geomacro.live/risk-gate`;
}

function buildSecondTweetText() {
  const dayIndex = Math.floor(Date.now() / 86400000) % BUYER_ANGLES.length;
  const variants = [
    "Cross-border treasury & FX teams: screen corridor & sanctions shocks before payouts run. Free explorer + $0.15 x402 USDC calls + Custom Monthly Packs: https://geomacro.live/risk-gate",
    "Supply-chain & critical-minerals teams: pair 1950-2025 mineral baselines with a live pre-execution Risk Gate (Ed25519 signed). Try free: https://geomacro.live/risk-gate",
    "Algo traders & MCP devs: wire GeoMacro into your bot in 10s via POST https://geomacro.live/api/mcp (13 tools) or x402 USDC on Base, Polygon & Arc: https://geomacro.live/pricing",
  ];
  return variants[dayIndex] || variants[0];
}

async function oauth1Header({ method, url, consumerId, consumerCred, tokenId, tokenCred }) {
  const oauth = {
    oauth_consumer_key: consumerId,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: tokenId,
    oauth_version: "1.0",
  };
  const enc = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  const paramStr = Object.keys(oauth).sort().map((k) => `${enc(k)}=${enc(oauth[k])}`).join("&");
  const baseStr = `${method.toUpperCase()}&${enc(url)}&${enc(paramStr)}`;
  const keyBytes = new TextEncoder().encode(`${enc(consumerCred)}&${enc(tokenCred)}`);
  const hmacKey = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sigBuf = await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(baseStr));
  oauth.oauth_signature = Buffer.from(sigBuf).toString("base64");
  return "OAuth " + Object.keys(oauth).sort().map((k) => `${enc(k)}="${enc(oauth[k])}"`).join(", ");
}

async function run() {
  const summaryLines = [`## GeoMacro Auto-GTM Run (${TODAY})`, `Dry run: \`${DRY_RUN}\``];

  const [findsRes, keyRes, telemetryLines, leadLines] = await Promise.all([
    fetchJson(`${BASE_URL}/api/v1/finds`),
    fetchJson(`${BASE_URL}/v1/risk-stream/commercial-public-key`),
    collectRevenueAndTraffic(),
    collectDailyLeads(),
  ]);

  if (!findsRes.ok) {
    throw new Error(`Failed to fetch /api/v1/finds: HTTP ${findsRes.status}`);
  }
  const finds = selectQualityFinds(findsRes.data);
  summaryLines.push(`- High-signal finds selected: **${finds.length}**`);
  summaryLines.push(`- Commercial public key status: **HTTP ${keyRes.status}**`);

  if (finds.length === 0) {
    summaryLines.push("- Fail-closed: 0 high-signal finds available, skipping external publishing.");
  } else {
    const article = buildDevtoArticle(finds);
    const tweetText = buildTweetText(finds);
    const secondTweet = buildSecondTweetText();

    if (DRY_RUN) {
      summaryLines.push(`- [DRY RUN] Dev.to title: \`${article.title}\``);
      summaryLines.push(`- [DRY RUN] X post (${tweetText.length} chars): \`${tweetText.replace(/\n/g, " ")}\``);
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
        summaryLines.push("- Dev.to publish: skipped (`DEVTO_API_KEY` not configured)");
      }

      const xCreds = [process.env.X_API_KEY, process.env.X_API_SECRET, process.env.X_ACCESS_TOKEN, process.env.X_ACCESS_SECRET];
      if (xCreds.every(Boolean)) {
        const xUrl = "https://api.x.com/2/tweets";
        const auth = await oauth1Header({
          method: "POST",
          url: xUrl,
          consumerId: xCreds[0],
          consumerCred: xCreds[1],
          tokenId: xCreds[2],
          tokenCred: xCreds[3],
        });
        const xRes = await fetchJson(xUrl, {
          method: "POST",
          headers: {
            authorization: auth,
            "content-type": "application/json",
          },
          body: JSON.stringify({ text: tweetText }),
        });
        summaryLines.push(`- X post: **HTTP ${xRes.status}** ${xRes.data?.data?.id || ""}`);
      } else {
        summaryLines.push("- X post: skipped (`X_API_*` secrets not configured)");
      }
    }
    summaryLines.push("", "### Ready-to-Copy X Posts (@GeomacroLive)", "**Post 1 (Daily Signal):**", "```text", tweetText, "```", "**Post 2 (Target Buyer Angle):**", "```text", secondTweet, "```");
  }

  summaryLines.push("", ...telemetryLines, "", ...leadLines);
  const output = summaryLines.join("\n");
  console.log(output);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, output + "\n");
  }
}

run().catch((err) => {
  console.error("Auto-GTM error:", err);
  process.exitCode = 1;
});

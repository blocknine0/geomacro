import crypto from "node:crypto";
import fs from "node:fs";

const DRY_RUN = process.argv.includes("--dry-run") || process.env.AUTO_GTM_DRY_RUN === "true";
const BASE_URL = "https://geomacro.live";
const INDEXNOW_KEY = "e8a4f2c9b1d7403e8f6a5c2d9b4e1a70";
const TODAY = new Date().toISOString().slice(0, 10);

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

function selectQualityFinds(payload) {
  const cards = Array.isArray(payload?.cards) ? payload.cards : [];
  const clean = cards.filter((c) => {
    const h = String(c?.headline || "").toLowerCase();
    return h && !h.startsWith("actor not verified") && c?.detail_state !== "LIMITED";
  });
  return clean.length > 0 ? clean : cards.filter((c) => !String(c?.headline || "").toLowerCase().startsWith("actor not verified"));
}

function formatFindBullet(item) {
  const domain = String(item.domain || "GLOBAL").toUpperCase();
  const countries = Array.isArray(item.subjects?.countries) ? item.subjects.countries.join(", ") : "";
  const headline = String(item.headline || "Verified risk observation").replace(/\s+/g, " ").trim();
  const why = String(item.why_it_matters || "").replace(/^WHY IT MATTERS\s*[—-]\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 180);
  const tag = countries ? `[${domain} | ${countries}]` : `[${domain}]`;
  return why ? `- **${tag}** ${headline} — ${why}` : `- **${tag}** ${headline}`;
}

function buildDevtoArticle(finds) {
  const top = finds.slice(0, 5);
  const bullets = top.map(formatFindBullet).join("\n");
  const title = `Global Risk & AI Agent Risk Gate Brief (${TODAY})`;
  const body = `Daily verified geopolitical, macro/FX, and critical-minerals intelligence from [GeoMacro](https://geomacro.live/risk-gate).

## Today's Verified Risk Signals
${bullets}

## Pre-Execution Risk Gate for AI Agents & USDC Workflows
Before an AI agent or automated treasury workflow moves funds, GeoMacro provides a fail-closed, Ed25519-signed advisory verdict (\`CONTINUE\`, \`REDUCE_LIMIT\`, \`REQUIRE_APPROVAL\`, or \`PAUSE\`) with \`execution_authorized=false\`:

- **Free Public Explorer (no wallet required)**: https://geomacro.live/risk-gate
- **Live Intelligence Feed**: https://geomacro.live/intelligence
- **Streamable HTTP MCP Server (13 tools)**: \`POST https://geomacro.live/api/mcp\` (Official MCP Registry: \`io.github.blocknine0/geomacro\`, [Glama](https://glama.ai/mcp/connectors/io.github.blocknine0/geomacro))
- **Pay-Per-Call x402 USDC Risk Gate**: \`POST https://geomacro.live/api/v1/payments/usdc-risk-gate\` ($0.15 BASIC / $0.20 STANDARD / $0.30 COMPLEX on Base, Polygon, and Arc; $0 on insufficient evidence)
- **Ed25519 Public Key**: \`GET https://geomacro.live/v1/risk-stream/commercial-public-key\`
- **Prepaid Team Packs ($15 / $30 / $60)**: https://geomacro.live/pricing
`;
  return { title, body };
}

function buildTweetText(finds) {
  const first = finds[0];
  const domain = String(first?.domain || "GLOBAL").toUpperCase();
  const headline = String(first?.headline || "Live global risk signals updated").replace(/\s+/g, " ").trim().slice(0, 130);
  return `GeoMacro Risk Brief (${TODAY}) [${domain}]: ${headline}\n\nVerify before your agent executes ($0.15 USDC on Base, Polygon, Arc): https://geomacro.live/risk-gate`;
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

  const [findsRes, keyRes] = await Promise.all([
    fetchJson(`${BASE_URL}/api/v1/finds`),
    fetchJson(`${BASE_URL}/v1/risk-stream/commercial-public-key`),
  ]);

  if (!findsRes.ok) {
    throw new Error(`Failed to fetch /api/v1/finds: HTTP ${findsRes.status}`);
  }
  const finds = selectQualityFinds(findsRes.data);
  summaryLines.push(`- High-signal finds selected: **${finds.length}**`);
  summaryLines.push(`- Commercial public key status: **HTTP ${keyRes.status}**`);

  if (finds.length === 0) {
    summaryLines.push("- Fail-closed: 0 high-signal finds available, skipping external publishing.");
    console.log(summaryLines.join("\n"));
    return;
  }

  const article = buildDevtoArticle(finds);
  const tweetText = buildTweetText(finds);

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
            tags: ["ai", "fintech", "mcp", "geopolitics"],
            canonical_url: `${BASE_URL}/intelligence`,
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

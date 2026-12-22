import {createHash} from "node:crypto";
import {appendFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";

const CONFIG_PATH = "config/africa-realtime-rss-sources.v1.json";
const OUTPUT_PATH = "artifacts/africa-realtime-rss/latest.json";
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const ALLOWED_CATEGORIES = new Set(["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"]);

export function decodeXmlEntities(value) {
  return String(value ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, "$1")
    .replace(/&amp;/gu, "&")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&#39;|&apos;/gu, "'")
    .replace(/&#(\d+);/gu, (_, n) => {
      const code = Number(n);
      return Number.isInteger(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/gu, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isInteger(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : "";
    });
}

export function stripHtml(value) {
  return decodeXmlEntities(value)
    .replace(/<[^>]*>/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function isXmlFeedBody(body, contentType = "") {
  const text = String(body ?? "").trimStart().slice(0, 2048).toLowerCase();
  const mime = String(contentType ?? "").toLowerCase();
  const hasFeedRoot = text.includes("<rss") || text.includes("<rdf:rdf") || text.includes("<feed");
  if (!hasFeedRoot) return false;
  if (!mime) return true;
  return mime.includes("xml") || mime.includes("rss") || mime.includes("rdf") || mime.includes("text/plain");
}

function extractTag(block, names) {
  for (const name of names) {
    const escaped = name.replace(":", "\\:");
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "iu");
    const m = block.match(re);
    if (m && m[1]) return m[1];
  }
  return "";
}

function toIsoDate(raw) {
  const cleaned = stripHtml(raw);
  if (!cleaned) return null;
  const ms = Date.parse(cleaned);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function parseFeedItems(xmlBody, source, {maxItems = 25} = {}) {
  const items = [];
  const itemMatches = String(xmlBody ?? "").match(/<item\b[^>]*>[\s\S]*?<\/item>/giu) ?? [];
  for (const block of itemMatches.slice(0, maxItems)) {
    const title = stripHtml(extractTag(block, ["title"]));
    const link = stripHtml(extractTag(block, ["link", "guid"]));
    if (!title || !/^https?:\/\//iu.test(link)) continue;
    const summary = stripHtml(extractTag(block, ["description", "content:encoded"])).slice(0, 280);
    const publishedAt = toIsoDate(extractTag(block, ["pubDate", "dc:date", "updated", "published"]));
    const dedupeKey = createHash("sha256")
      .update(`${source.category}|${link.toLowerCase()}|${title.toLowerCase()}`)
      .digest("hex")
      .slice(0, 16);
    items.push({
      id: dedupeKey,
      category: source.category,
      scope: source.scope,
      source_id: source.id,
      source_label: source.label,
      attribution_url: source.attribution_url,
      title,
      link,
      published_at: publishedAt,
      summary
    });
  }
  return items;
}

async function fetchOneSource(source, fetchImpl = fetch) {
  const started = Date.now();
  try {
    const res = await fetchImpl(source.url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "GeoMacro-Live-Africa-RSS/1.0 (+https://geomacro.live)",
        "Accept": "application/rss+xml, application/xml, application/rdf+xml, text/xml;q=0.9, application/xhtml+xml;q=0.5"
      }
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      return {source_id: source.id, category: source.category, ok: false, status: res.status, error: `HTTP_${res.status}`, ms: Date.now() - started, items: []};
    }
    const body = await res.text();
    if (Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) {
      return {source_id: source.id, category: source.category, ok: false, status: res.status, error: "BODY_TOO_LARGE", ms: Date.now() - started, items: []};
    }
    if (!isXmlFeedBody(body, contentType)) {
      return {source_id: source.id, category: source.category, ok: false, status: res.status, error: "NOT_XML_FEED_BODY", content_type: contentType, ms: Date.now() - started, items: []};
    }
    const items = parseFeedItems(body, source);
    return {source_id: source.id, category: source.category, ok: true, status: res.status, content_type: contentType, count: items.length, ms: Date.now() - started, items};
  } catch (err) {
    return {source_id: source.id, category: source.category, ok: false, status: 0, error: String(err?.name || "FETCH_ERROR"), ms: Date.now() - started, items: []};
  }
}

export async function runAfricaRealtimeRss({
  configPath = CONFIG_PATH,
  outputPath = OUTPUT_PATH,
  fetchImpl = fetch,
  now = new Date()
} = {}) {
  const cfg = JSON.parse(readFileSync(configPath, "utf8"));
  if (cfg?.schema !== "geomacro.africa-realtime-rss-sources.v1" || !Array.isArray(cfg.sources)) {
    throw new Error("INVALID_AFRICA_RSS_CONFIG");
  }
  const seen = new Set();
  const byCategory = {GEOPOLITICS: [], MACRO_FX: [], CRITICAL_MINERALS: []};
  const statuses = [];

  for (const source of cfg.sources) {
    if (!ALLOWED_CATEGORIES.has(source.category)) throw new Error(`INVALID_CATEGORY_${source.id}`);
    const result = await fetchOneSource(source, fetchImpl);
    statuses.push({
      source_id: result.source_id,
      category: result.category,
      ok: result.ok,
      status: result.status,
      count: result.count ?? 0,
      content_type: result.content_type ?? null,
      error: result.error ?? null,
      ms: result.ms
    });
    for (const item of result.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      byCategory[item.category].push(item);
    }
  }

  for (const cat of Object.keys(byCategory)) {
    byCategory[cat].sort((a, b) => String(b.published_at ?? "").localeCompare(String(a.published_at ?? "")));
  }

  const report = {
    schema: "geomacro.africa-realtime-rss-snapshot.v1",
    generated_at: now.toISOString(),
    sources_total: cfg.sources.length,
    sources_ok: statuses.filter(s => s.ok).length,
    sources_failed: statuses.filter(s => !s.ok).length,
    counts: {
      GEOPOLITICS: byCategory.GEOPOLITICS.length,
      MACRO_FX: byCategory.MACRO_FX.length,
      CRITICAL_MINERALS: byCategory.CRITICAL_MINERALS.length
    },
    source_status: statuses,
    items: byCategory
  };

  mkdirSync(dirname(outputPath), {recursive: true});
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await runAfricaRealtimeRss();
  console.log(JSON.stringify({
    ok: report.sources_ok > 0,
    sources_ok: report.sources_ok,
    sources_failed: report.sources_failed,
    counts: report.counts
  }));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "### Africa Realtime RSS Snapshot",
      `- Sources OK: **${report.sources_ok}/${report.sources_total}**`,
      `- GEOPOLITICS: **${report.counts.GEOPOLITICS}** | MACRO_FX: **${report.counts.MACRO_FX}** | CRITICAL_MINERALS: **${report.counts.CRITICAL_MINERALS}**`,
      "",
      "| Source | Category | Status | Items |",
      "| --- | --- | --- | --- |",
      ...report.source_status.map(s => `| ${s.source_id} | ${s.category} | ${s.ok ? "OK" : s.error} | ${s.count} |`)
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", "utf8");
  }
  if (report.sources_ok === 0) process.exitCode = 1;
}

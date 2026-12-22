import {appendFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";
import {isXmlFeedBody, parseFeedItems} from "./ingest-africa-realtime-rss.mjs";

const CONFIG_PATH = "config/global-realtime-feeds-sources.v1.json";
const OUTPUT_PATH = "artifacts/global-realtime-feeds/latest.json";
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

export function parseJsonSnapshot(jsonBody, source) {
  const data = typeof jsonBody === "string" ? JSON.parse(jsonBody) : jsonBody;
  if (source.id === "frankfurter_v2_fx_rates") {
    const rates = data?.rates ?? (Array.isArray(data) ? data : []);
    const count = Array.isArray(rates) ? rates.length : Object.keys(rates).length;
    return {
      count,
      sample: Array.isArray(rates) ? rates.slice(0, 6) : rates,
      as_of: data?.date ?? data?.rates?.[0]?.date ?? null
    };
  }
  const rows = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  return {
    count: rows.length,
    sample: rows.slice(0, 5),
    as_of: rows[0]?.refYear ?? rows[0]?.period ?? null
  };
}

async function fetchOne(source, fetchImpl = fetch) {
  const started = Date.now();
  try {
    const res = await fetchImpl(source.url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "GeoMacro-Live-Global-Feeds/1.0 (+https://geomacro.live)",
        "Accept": source.format === "json"
          ? "application/json"
          : "application/rss+xml, application/xml, application/rdf+xml, text/xml;q=0.9"
      }
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      return {source_id: source.id, format: source.format, category: source.category, ok: false, status: res.status, count: 0, error: `HTTP_${res.status}`, ms: Date.now() - started, items: [], json: null};
    }
    const body = await res.text();
    if (Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) {
      return {source_id: source.id, format: source.format, category: source.category, ok: false, status: res.status, count: 0, error: "BODY_TOO_LARGE", ms: Date.now() - started, items: [], json: null};
    }
    if (source.format === "json") {
      const parsed = parseJsonSnapshot(body, source);
      return {source_id: source.id, format: "json", category: source.category, ok: true, status: res.status, content_type: contentType, count: parsed.count, error: null, ms: Date.now() - started, items: [], json: parsed};
    }
    if (!isXmlFeedBody(body, contentType)) {
      return {source_id: source.id, format: "rss", category: source.category, ok: false, status: res.status, content_type: contentType, count: 0, error: "NOT_XML_FEED_BODY", ms: Date.now() - started, items: [], json: null};
    }
    const items = parseFeedItems(body, source, {maxItems: 20});
    return {source_id: source.id, format: "rss", category: source.category, ok: true, status: res.status, content_type: contentType, count: items.length, error: null, ms: Date.now() - started, items, json: null};
  } catch (err) {
    return {source_id: source.id, format: source.format, category: source.category, ok: false, status: 0, count: 0, error: String(err?.name || "FETCH_ERROR"), ms: Date.now() - started, items: [], json: null};
  }
}

export async function runGlobalRealtimeFeeds({
  configPath = CONFIG_PATH,
  outputPath = OUTPUT_PATH,
  fetchImpl = fetch,
  now = new Date()
} = {}) {
  const cfg = JSON.parse(readFileSync(configPath, "utf8"));
  if (cfg?.schema !== "geomacro.global-realtime-feeds-sources.v1" || !Array.isArray(cfg.sources)) {
    throw new Error("INVALID_GLOBAL_FEEDS_CONFIG");
  }
  const statuses = [];
  const items = {MACRO_FX: [], CRITICAL_MINERALS: []};
  const jsonSnapshots = {};

  for (const source of cfg.sources) {
    const res = await fetchOne(source, fetchImpl);
    statuses.push({
      source_id: res.source_id,
      format: res.format,
      category: res.category,
      ok: res.ok,
      status: res.status,
      count: res.count,
      error: res.error,
      ms: res.ms
    });
    if (res.ok && res.format === "rss") {
      items[res.category].push(...res.items);
    }
    if (res.ok && res.format === "json") {
      jsonSnapshots[res.source_id] = res.json;
    }
  }

  for (const cat of Object.keys(items)) {
    items[cat].sort((a, b) => String(b.published_at ?? "").localeCompare(String(a.published_at ?? "")));
  }

  const report = {
    schema: "geomacro.global-realtime-feeds-snapshot.v1",
    generated_at: now.toISOString(),
    sources_total: cfg.sources.length,
    sources_ok: statuses.filter(s => s.ok).length,
    sources_failed: statuses.filter(s => !s.ok).length,
    counts: {
      MACRO_FX: items.MACRO_FX.length,
      CRITICAL_MINERALS: items.CRITICAL_MINERALS.length,
      json_sources_ok: Object.keys(jsonSnapshots).length
    },
    source_status: statuses,
    json_snapshots: jsonSnapshots,
    items
  };

  mkdirSync(dirname(outputPath), {recursive: true});
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await runGlobalRealtimeFeeds();
  console.log(JSON.stringify({
    ok: report.sources_ok > 0,
    sources_ok: report.sources_ok,
    sources_failed: report.sources_failed,
    counts: report.counts
  }));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "### Global Realtime Feeds Snapshot",
      `- Sources OK: **${report.sources_ok}/${report.sources_total}**`,
      `- MACRO_FX RSS items: **${report.counts.MACRO_FX}** | CRITICAL_MINERALS RSS items: **${report.counts.CRITICAL_MINERALS}** | JSON OK: **${report.counts.json_sources_ok}**`,
      "",
      "| Source | Format | Category | Status | Count |",
      "| --- | --- | --- | --- | --- |",
      ...report.source_status.map(s => `| ${s.source_id} | ${s.format} | ${s.category} | ${s.ok ? "OK" : s.error} | ${s.count} |`)
    ];
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n", "utf8");
  }
  if (report.sources_ok === 0) process.exitCode = 1;
}

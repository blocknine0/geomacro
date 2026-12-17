#!/usr/bin/env node
/**
 * Self-healing RSS/Atom/data endpoint watchdog for config/unified-rss-feed-registry.v1.json.
 * - Zero D1/B2 writes, zero external paid APIs.
 * - Recognizes RSS/Atom, JSON APIs, custom XML (e.g. ECB gesmes), TXT/CSV/XLSX/GeoJSON.
 * - Only runs HTML RSS autodiscovery on actual RSS/Atom feed endpoints.
 * - Updates URLs only when the replacement returns HTTP 200 with valid feed XML.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const REGISTRY_PATH = "config/unified-rss-feed-registry.v1.json";
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const outIdx = args.indexOf("--out");
const OUT_PATH = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : "artifacts/source-self-healer/report.json";
const CONCURRENCY = 12;
const TIMEOUT_MS = 10000;
const UA = "GeoMacro-SourceWatchdog/1.0 (+https://geomacro.live)";

function isNonRssDataEndpoint(url, contentType = "") {
  const u = url.toLowerCase();
  const ct = contentType.toLowerCase();
  if (
    u.includes("format=json") ||
    u.includes("/json") ||
    u.includes("f=geojson") ||
    u.endsWith(".json") ||
    u.endsWith(".geojson") ||
    u.endsWith(".csv") ||
    u.endsWith(".txt") ||
    u.endsWith(".xlsx") ||
    u.endsWith(".xls") ||
    u.endsWith(".zip") ||
    u.includes("eurofxref-daily.xml") ||
    u.includes("/valet/") ||
    u.includes("/api/")
  ) {
    return true;
  }
  return (
    ct.includes("application/json") ||
    ct.includes("application/geo+json") ||
    ct.includes("text/csv") ||
    ct.includes("spreadsheetml")
  );
}

function isValidFeedXml(text) {
  if (!text || text.length < 40) return false;
  const head = text.slice(0, 6000).toLowerCase();
  if (head.includes("<!doctype html") || (head.includes("<html") && !head.includes("<rss") && !head.includes("<feed"))) {
    return false;
  }
  return (
    head.includes("<rss") ||
    head.includes("<feed") ||
    head.includes("<rdf:rdf") ||
    head.includes("<gesmes:") ||
    (head.includes("<channel") && head.includes("<item")) ||
    head.includes("<entry")
  );
}

function isValidResponse(url, contentType, text) {
  if (!text || text.length < 4) return false;
  if (isValidFeedXml(text)) return true;
  if (isNonRssDataEndpoint(url, contentType)) {
    const trimmed = text.trim();
    if (contentType.toLowerCase().includes("json") || url.toLowerCase().includes("json")) {
      try {
        JSON.parse(trimmed);
        return true;
      } catch {
        return false;
      }
    }
    return trimmed.length >= 16;
  }
  return false;
}

async function fetchText(url, maxRedirects = 4) {
  let current = url;
  for (let i = 0; i <= maxRedirects; i++) {
    let parsed;
    try {
      parsed = new URL(current);
    } catch {
      return { ok: false, status: 0, finalUrl: current, contentType: "", error: "INVALID_URL", text: "" };
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, status: 0, finalUrl: current, contentType: "", error: "UNSUPPORTED_PROTOCOL", text: "" };
    }
    let res;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": UA,
          Accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, text/plain;q=0.5, */*;q=0.1",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      return { ok: false, status: 0, finalUrl: current, contentType: "", error: err?.name === "TimeoutError" ? "TIMEOUT" : "FETCH_ERROR", text: "" };
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, status: res.status, finalUrl: current, contentType: "", error: "REDIRECT_NO_LOCATION", text: "" };
      try {
        current = new URL(loc, current).toString();
      } catch {
        return { ok: false, status: res.status, finalUrl: current, contentType: "", error: "REDIRECT_BAD_URL", text: "" };
      }
      continue;
    }
    const contentType = res.headers.get("content-type") || "";
    let text = "";
    try {
      text = await res.text();
    } catch {
      return { ok: false, status: res.status, finalUrl: current, contentType, error: "BODY_READ_ERROR", text: "" };
    }
    return { ok: res.ok, status: res.status, finalUrl: current, contentType, error: res.ok ? null : "HTTP_" + res.status, text };
  }
  return { ok: false, status: 0, finalUrl: current, contentType: "", error: "TOO_MANY_REDIRECTS", text: "" };
}

function extractFeedLinks(html, baseUrl) {
  const candidates = [];
  const re = /<link\b[^>]*>/gi;
  let match;
  while ((match = re.exec(html.slice(0, 120000))) !== null) {
    const tag = match[0];
    if (!/rel\s*=\s*["']?[^"'>]*alternate/i.test(tag)) continue;
    if (!/type\s*=\s*["']?(?:application\/(?:rss|atom)\+xml|text\/xml)/i.test(tag)) continue;
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    try {
      const resolved = new URL(hrefMatch[1].replace(/&amp;/g, "&"), baseUrl).toString();
      if (resolved.startsWith("https://") && !candidates.includes(resolved)) candidates.push(resolved);
    } catch {}
  }
  return candidates.slice(0, 5);
}

async function discoverReplacementFromOrigin(deadUrl) {
  let origin;
  try {
    origin = new URL(deadUrl).origin + "/";
  } catch {
    return null;
  }
  const home = await fetchText(origin, 3);
  if (!home.ok || !home.text) return null;
  const links = extractFeedLinks(home.text, home.finalUrl);
  for (const candidate of links) {
    const probe = await fetchText(candidate, 3);
    if (probe.ok && isValidFeedXml(probe.text) && probe.finalUrl.startsWith("https://")) {
      return probe.finalUrl;
    }
  }
  return null;
}

async function checkSource(source) {
  const probe = await fetchText(source.url, 4);
  const valid = probe.ok && isValidResponse(probe.finalUrl, probe.contentType, probe.text);

  if (valid && probe.finalUrl === source.url) {
    return { name: source.name, status: "OK", url: source.url, httpStatus: probe.status };
  }

  if (valid && probe.finalUrl !== source.url && probe.finalUrl.startsWith("https://")) {
    return {
      name: source.name,
      status: "AUTO_HEALED_REDIRECT",
      url: source.url,
      replacementUrl: probe.finalUrl,
      httpStatus: probe.status,
      reason: "PERMANENT_OR_CHAIN_REDIRECT",
    };
  }

  if (!isNonRssDataEndpoint(source.url, probe.contentType)) {
    const discovered = await discoverReplacementFromOrigin(source.url);
    if (discovered && discovered !== source.url) {
      return {
        name: source.name,
        status: "AUTO_HEALED_DISCOVERY",
        url: source.url,
        replacementUrl: discovered,
        httpStatus: probe.status,
        reason: probe.error || "INVALID_FEED_XML",
      };
    }
  }

  return {
    name: source.name,
    status: "DEAD_UNRESOLVED",
    url: source.url,
    httpStatus: probe.status,
    reason: probe.error || "INVALID_RESPONSE",
  };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
  return results;
}

const registry = JSON.parse(readFileSync(REGISTRY_PATH, "utf8"));
const results = await runPool(registry.sources, CONCURRENCY, checkSource);

const ok = results.filter((r) => r.status === "OK");
const healed = results.filter((r) => r.status === "AUTO_HEALED_REDIRECT" || r.status === "AUTO_HEALED_DISCOVERY");
const dead = results.filter((r) => r.status === "DEAD_UNRESOLVED");

let appliedCount = 0;
if (APPLY && healed.length > 0) {
  const map = new Map(healed.map((h) => [h.name, h.replacementUrl]));
  for (const src of registry.sources) {
    if (map.has(src.name)) {
      src.url = map.get(src.name);
      appliedCount++;
    }
  }
  writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2) + "\n");
}

const report = {
  schema: "geomacro.source-endpoint-self-healer.v1",
  checked_at: new Date().toISOString(),
  registry_path: REGISTRY_PATH,
  applied: APPLY,
  applied_count: appliedCount,
  summary: {
    total_checked: results.length,
    ok: ok.length,
    auto_healed: healed.length,
    dead_unresolved: dead.length,
  },
  healed,
  dead,
};

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary));
console.log("HEALED_COUNT:", healed.length);
console.log("DEAD_COUNT:", dead.length);

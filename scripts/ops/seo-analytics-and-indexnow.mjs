import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SITE_URL = "https://geomacro.live/";
const HOST = "geomacro.live";
const INDEXNOW_KEY = "c8f4a2e91b7d403685e2a19c7d3b4e0f";
const REQUEST_TIMEOUT_MS = 15000;
const GSC_ROW_LIMIT = 1000;
const BING_ROW_LIMIT = 250;
const GSC_WINDOW_DAYS = 28;
const GSC_DATA_DELAY_DAYS = 3;

function safeSiteUrl(value, fallback = SITE_URL) {
  const candidate = String(value || fallback).trim();
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("SEO_SITE_URL_INVALID");
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== HOST || parsed.username || parsed.password) {
    throw new Error("SEO_SITE_URL_NOT_CANONICAL_HTTPS");
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("SEO_SITE_URL_MUST_BE_ORIGIN_ROOT");
  }
  return parsed.toString();
}

export function buildGscDateRange(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - GSC_DATA_DELAY_DAYS));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (GSC_WINDOW_DAYS - 1));
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export function extractSitemapUrls(xml, canonicalHost = HOST) {
  const urls = [];
  for (const match of String(xml || "").matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    let parsed;
    try {
      parsed = new URL(match[1].trim());
    } catch {
      throw new Error("SEO_SITEMAP_URL_INVALID");
    }
    if (parsed.protocol !== "https:" || parsed.hostname !== canonicalHost ||
        parsed.username || parsed.password || parsed.port) {
      throw new Error("SEO_SITEMAP_CONTAINS_NON_CANONICAL_URL");
    }
    parsed.hash = "";
    const normalized = parsed.toString();
    if (!urls.includes(normalized)) urls.push(normalized);
  }
  return urls;
}

async function fetchJson(fetchImpl, url, options = {}) {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Provider errors can be non-JSON. Never copy raw bodies into the report.
  }
  return { ok: response.ok, status: response.status, payload };
}

function errorKind(error) {
  return error?.name === "TimeoutError" || error?.name === "AbortError"
    ? "REQUEST_TIMEOUT"
    : "REQUEST_FAILED";
}

function selectGscProperty(entries, requestedProperty) {
  const available = Array.isArray(entries) ? entries : [];
  if (requestedProperty) {
    const match = available.find(entry => entry?.siteUrl === requestedProperty);
    return match || null;
  }
  return available.find(entry => entry?.siteUrl === "sc-domain:geomacro.live") ||
    available.find(entry => entry?.siteUrl === SITE_URL) ||
    null;
}

async function queryGscDimension({ fetchImpl, endpoint, accessToken, range, dimension }) {
  try {
    const response = await fetchJson(fetchImpl, endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: range.startDate,
        endDate: range.endDate,
        dimensions: [dimension],
        rowLimit: GSC_ROW_LIMIT,
      }),
    });
    const rows = response.ok && Array.isArray(response.payload?.rows)
      ? response.payload.rows
      : [];
    return { ok: response.ok, status: response.status, rows };
  } catch (error) {
    return { ok: false, status: null, error: errorKind(error), rows: [] };
  }
}

export async function fetchGscAnalytics({
  env = process.env,
  fetchImpl = fetch,
  now = new Date(),
} = {}) {
  const clientId = env.GSC_CLIENT_ID;
  const clientSecret = env.GSC_CLIENT_SECRET;
  const refreshToken = env.GSC_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    return { skipped: true, reason: "GSC_CREDENTIALS_NOT_SET" };
  }

  let tokenResponse;
  try {
    tokenResponse = await fetchJson(fetchImpl, "https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
  } catch (error) {
    return { ok: false, error: "GSC_TOKEN_REQUEST_" + errorKind(error) };
  }
  if (!tokenResponse.ok || !tokenResponse.payload?.access_token) {
    return { ok: false, error: "GSC_TOKEN_REFRESH_FAILED", http_status: tokenResponse.status };
  }

  let sitesResponse;
  try {
    sitesResponse = await fetchJson(fetchImpl, "https://www.googleapis.com/webmasters/v3/sites", {
      headers: { Authorization: "Bearer " + tokenResponse.payload.access_token, Accept: "application/json" },
    });
  } catch (error) {
    return { ok: false, error: "GSC_SITES_REQUEST_" + errorKind(error) };
  }
  if (!sitesResponse.ok) {
    return { ok: false, error: "GSC_SITES_LIST_FAILED", http_status: sitesResponse.status };
  }

  const siteEntries = sitesResponse.payload?.siteEntry || [];
  let property;
  try {
    property = selectGscProperty(siteEntries, env.GSC_SITE_URL?.trim());
  } catch {
    return { ok: false, error: "GSC_SITE_PROPERTY_INVALID" };
  }
  if (!property) {
    return {
      ok: false,
      error: env.GSC_SITE_URL ? "GSC_CONFIGURED_PROPERTY_NOT_ACCESSIBLE" : "GSC_CANONICAL_PROPERTY_NOT_FOUND",
      available_property_count: Array.isArray(siteEntries) ? siteEntries.length : 0,
    };
  }

  const range = buildGscDateRange(now);
  const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(property.siteUrl) + "/searchAnalytics/query";
  const [queryResult, pageResult] = await Promise.all([
    queryGscDimension({ fetchImpl, endpoint, accessToken: tokenResponse.payload.access_token, range, dimension: "query" }),
    queryGscDimension({ fetchImpl, endpoint, accessToken: tokenResponse.payload.access_token, range, dimension: "page" }),
  ]);
  const strikingDistance = queryResult.rows.filter(row =>
    Number.isFinite(row.position) && row.position >= 4 && row.position <= 25
  );

  return {
    ok: queryResult.ok && pageResult.ok,
    property: property.siteUrl,
    permission_level: property.permissionLevel || null,
    ...range,
    data_delay_days: GSC_DATA_DELAY_DAYS,
    row_limit_per_dimension: GSC_ROW_LIMIT,
    query_status: queryResult.status,
    page_status: pageResult.status,
    top_queries: queryResult.rows,
    top_pages: pageResult.rows,
    striking_distance: strikingDistance,
    limitations: [
      "Search Analytics returns top rows subject to Google's internal data limits; it is not a complete query export.",
      "The latest three UTC dates are excluded to reduce incomplete-data volatility.",
    ],
  };
}

function bingRows(payload) {
  if (Array.isArray(payload?.d)) return payload.d;
  if (Array.isArray(payload)) return payload;
  return [];
}

async function fetchBingMethod({ fetchImpl, method, siteUrl, apiKey }) {
  const url = new URL("https://ssl.bing.com/webmaster/api.svc/json/" + method);
  url.searchParams.set("siteUrl", siteUrl);
  url.searchParams.set("apikey", apiKey);
  try {
    const response = await fetchJson(fetchImpl, url.toString(), {
      headers: { Accept: "application/json" },
    });
    return {
      ok: response.ok,
      status: response.status,
      rows: response.ok ? bingRows(response.payload).slice(0, BING_ROW_LIMIT) : [],
    };
  } catch (error) {
    return { ok: false, status: null, error: errorKind(error), rows: [] };
  }
}

export async function fetchBingAnalytics({
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const apiKey = env.BING_WEBMASTER_API_KEY;
  if (!apiKey) return { skipped: true, reason: "BING_API_KEY_NOT_SET" };

  let siteUrl;
  try {
    siteUrl = safeSiteUrl(env.BING_SITE_URL);
  } catch {
    return { ok: false, error: "BING_SITE_URL_INVALID" };
  }

  // Use Microsoft's supported JSON/HTTP (REST) transport. SOAP and POX were
  // retired on 2026-08-31; the API key and method names remain unchanged.
  const [queryResult, pageResult] = await Promise.all([
    fetchBingMethod({ fetchImpl, method: "GetQueryStats", siteUrl, apiKey }),
    fetchBingMethod({ fetchImpl, method: "GetPageStats", siteUrl, apiKey }),
  ]);
  return {
    ok: queryResult.ok && pageResult.ok,
    site_url: siteUrl,
    query_status: queryResult.status,
    page_status: pageResult.status,
    top_queries: queryResult.rows,
    top_pages: pageResult.rows,
    row_limit_per_dimension: BING_ROW_LIMIT,
    limitations: ["Bing Webmaster API statistics may refresh less frequently than Google Search Console."],
  };
}

async function submitIndexNowToBing({ urls, fetchImpl = fetch }) {
  if (!urls.length) return { skipped: true, reason: "NO_URLS" };
  try {
    const response = await fetchImpl("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: HOST,
        key: INDEXNOW_KEY,
        keyLocation: "https://" + HOST + "/" + INDEXNOW_KEY + ".txt",
        urlList: urls.slice(0, 10000),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { ok: response.ok, status: response.status, submitted: Math.min(urls.length, 10000) };
  } catch (error) {
    return { ok: false, error: "INDEXNOW_" + errorKind(error), submitted: 0 };
  }
}

export async function runSeoAnalytics({
  env = process.env,
  fetchImpl = fetch,
  now = new Date(),
  sitemapXml = "",
  submitIndexNow = false,
} = {}) {
  const urls = extractSitemapUrls(sitemapXml);
  const [gsc, bing] = await Promise.all([
    fetchGscAnalytics({ env, fetchImpl, now }),
    fetchBingAnalytics({ env, fetchImpl }),
  ]);
  const indexnow = submitIndexNow
    ? await submitIndexNowToBing({ urls, fetchImpl })
    : { skipped: true, reason: "NOT_EXPLICITLY_REQUESTED" };

  return {
    schema_version: "geomacro.seo-analytics.v2",
    generated_at: now.toISOString(),
    canonical_site: SITE_URL,
    sitemap_url_count: urls.length,
    gsc,
    bing,
    indexnow,
    guardrails: {
      google_search_console_read_only: true,
      bing_webmaster_read_only: true,
      indexnow_submission_requires_explicit_dispatch_input: true,
      no_website_mutations: true,
      no_social_or_directory_publishing: true,
      no_paid_services: true,
      credentials_or_access_tokens_in_report: false,
    },
  };
}

async function main() {
  const outArg = process.argv.find(arg => arg.startsWith("--out="));
  const outPath = path.resolve(ROOT, outArg ? outArg.slice(6) : "artifacts/seo/latest-seo-report.json");
  const submitIndexNow = process.argv.includes("--submit-indexnow");
  const sitemapXml = fs.readFileSync(path.join(ROOT, "public/sitemap.xml"), "utf8");
  const report = await runSeoAnalytics({ sitemapXml, submitIndexNow });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({
    schema_version: report.schema_version,
    sitemap_url_count: report.sitemap_url_count,
    gsc_ok: report.gsc.ok ?? report.gsc.skipped ?? false,
    gsc_queries: report.gsc.top_queries?.length ?? 0,
    gsc_pages: report.gsc.top_pages?.length ?? 0,
    bing_ok: report.bing.ok ?? report.bing.skipped ?? false,
    bing_queries: report.bing.top_queries?.length ?? 0,
    bing_pages: report.bing.top_pages?.length ?? 0,
    indexnow: report.indexnow,
  }, null, 2));
}

if (process.argv[1] && import.meta.url === new URL("file://" + path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "SEO_ANALYTICS_FAILED");
    process.exitCode = 1;
  });
}

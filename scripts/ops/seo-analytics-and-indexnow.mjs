import fs from "node:fs";
import path from "node:path";

const SITE_URL = "https://geomacro.live/";
const HOST = "geomacro.live";
const INDEXNOW_KEY = "e8a4f2c9b1d7403e8f6a5c2d9b4e1a70";

function extractSitemapUrls(xmlPath) {
  const xml = fs.readFileSync(xmlPath, "utf8");
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
}

async function submitIndexNow(urls) {
  if (!urls.length) return { skipped: true, reason: "NO_URLS" };
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`,
      urlList: urls.slice(0, 10000),
    }),
  });
  return { status: res.status, ok: res.ok, submitted: Math.min(urls.length, 10000) };
}

async function fetchGscAnalytics() {
  const clientId = process.env.GSC_CLIENT_ID;
  const clientSecret = process.env.GSC_CLIENT_SECRET;
  const refreshToken = process.env.GSC_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    return { skipped: true, reason: "GSC_CREDENTIALS_NOT_SET" };
  }
  const tokRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const tok = await tokRes.json();
  if (!tok.access_token) {
    return { ok: false, error: "GSC_TOKEN_REFRESH_FAILED" };
  }
  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10);
  const queryBody = (dimensions) => JSON.stringify({ startDate: start, endDate: end, dimensions, rowLimit: 25 });
  const headers = { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" };
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE_URL)}/searchAnalytics/query`;

  const [qRes, pRes] = await Promise.all([
    fetch(endpoint, { method: "POST", headers, body: queryBody(["query"]) }),
    fetch(endpoint, { method: "POST", headers, body: queryBody(["page"]) }),
  ]);
  const queries = qRes.ok ? (await qRes.json()).rows || [] : [];
  const pages = pRes.ok ? (await pRes.json()).rows || [] : [];
  const strikingDistance = queries.filter(r => r.position >= 4 && r.position <= 25);
  return { ok: qRes.ok && pRes.ok, start, end, top_queries: queries, top_pages: pages, striking_distance: strikingDistance };
}

async function submitBingUrlBatch(urls) {
  const apiKey = process.env.BING_WEBMASTER_API_KEY;
  if (!apiKey) return { skipped: true, reason: "BING_API_KEY_NOT_SET" };
  if (!urls.length) return { skipped: true, reason: "NO_URLS" };
  const url = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey=${encodeURIComponent(apiKey)}`;
  const batch = urls.slice(0, 500);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ siteUrl: SITE_URL, urlList: batch }),
  });
  return { ok: res.ok, status: res.status, submitted: batch.length };
}

async function fetchBingAnalytics() {
  const apiKey = process.env.BING_WEBMASTER_API_KEY;
  if (!apiKey) return { skipped: true, reason: "BING_API_KEY_NOT_SET" };
  const qUrl = `https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=${encodeURIComponent(SITE_URL)}&apikey=${encodeURIComponent(apiKey)}`;
  const pUrl = `https://ssl.bing.com/webmaster/api.svc/json/GetPageStats?siteUrl=${encodeURIComponent(SITE_URL)}&apikey=${encodeURIComponent(apiKey)}`;
  const [qRes, pRes] = await Promise.all([fetch(qUrl), fetch(pUrl)]);
  const queries = qRes.ok ? ((await qRes.json()).d || []).slice(0, 25) : [];
  const pages = pRes.ok ? ((await pRes.json()).d || []).slice(0, 25) : [];
  return { ok: qRes.ok && pRes.ok, query_status: qRes.status, page_status: pRes.status, top_queries: queries, top_pages: pages };
}

const outArg = process.argv.find(a => a.startsWith("--out="));
const outPath = outArg ? outArg.slice(6) : "artifacts/seo/latest-seo-report.json";
const dryRun = process.argv.includes("--dry-run");
const urls = extractSitemapUrls("public/sitemap.xml");

const report = {
  generated_at: new Date().toISOString(),
  sitemap_urls: urls.length,
  indexnow: dryRun ? { dry_run: true, urls: urls.length } : await submitIndexNow(urls),
  bing_submit: dryRun ? { dry_run: true, urls: Math.min(urls.length, 500) } : await submitBingUrlBatch(urls),
  gsc: dryRun ? { dry_run: true } : await fetchGscAnalytics(),
  bing: dryRun ? { dry_run: true } : await fetchBingAnalytics(),
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  sitemap_urls: report.sitemap_urls,
  indexnow: report.indexnow,
  bing_submit: report.bing_submit,
  gsc_ok: report.gsc.ok ?? report.gsc.skipped ?? false,
  gsc_queries: report.gsc.top_queries?.length ?? 0,
  bing_ok: report.bing.ok ?? report.bing.skipped ?? false,
  bing_queries: report.bing.top_queries?.length ?? 0,
}, null, 2));

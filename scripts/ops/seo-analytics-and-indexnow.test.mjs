import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGscDateRange,
  extractSitemapUrls,
  fetchBingAnalytics,
  fetchGscAnalytics,
  runSeoAnalytics,
} from "./seo-analytics-and-indexnow.mjs";

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return payload; },
  };
}

test("GSC date window covers 28 complete UTC dates and excludes the latest three", () => {
  assert.deepEqual(
    buildGscDateRange(new Date("2026-12-14T05:30:00.000Z")),
    { startDate: "2026-11-14", endDate: "2026-12-11" },
  );
});

test("sitemap URLs are deduplicated and restricted to the canonical HTTPS host", () => {
  const xml = "<urlset><url><loc>https://geomacro.live/</loc></url>" +
    "<url><loc>https://geomacro.live/pricing</loc></url>" +
    "<url><loc>https://geomacro.live/</loc></url></urlset>";
  assert.deepEqual(extractSitemapUrls(xml), [
    "https://geomacro.live/",
    "https://geomacro.live/pricing",
  ]);
  assert.throws(
    () => extractSitemapUrls("<urlset><url><loc>https://evil.example/</loc></url></urlset>"),
    /SEO_SITEMAP_CONTAINS_NON_CANONICAL_URL/,
  );
  assert.throws(
    () => extractSitemapUrls("<urlset><url><loc>http://geomacro.live/</loc></url></urlset>"),
    /SEO_SITEMAP_CONTAINS_NON_CANONICAL_URL/,
  );
});

test("GSC uses least-privilege credentials, discovers the connected domain property and bounds query rows", async () => {
  const calls = [];
  const env = {
    GSC_CLIENT_ID: "test-client-id",
    GSC_CLIENT_SECRET: "test-client-secret",
    GSC_REFRESH_TOKEN: "test-refresh-token",
  };
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url) === "https://oauth2.googleapis.com/token") {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get("grant_type"), "refresh_token");
      assert.equal(form.get("refresh_token"), env.GSC_REFRESH_TOKEN);
      return response({ access_token: "test-access-token" });
    }
    if (String(url) === "https://www.googleapis.com/webmasters/v3/sites") {
      assert.equal(options.headers.Authorization, "Bearer test-access-token");
      return response({
        siteEntry: [
          { siteUrl: "https://other.example/", permissionLevel: "siteOwner" },
          { siteUrl: "sc-domain:geomacro.live", permissionLevel: "siteOwner" },
        ],
      });
    }
    assert.match(String(url), /\/sites\/sc-domain%3Ageomacro\.live\/searchAnalytics\/query$/);
    assert.equal(options.headers.Authorization, "Bearer test-access-token");
    const body = JSON.parse(options.body);
    assert.equal(body.startDate, "2026-11-14");
    assert.equal(body.endDate, "2026-12-11");
    assert.equal(body.rowLimit, 1000);
    if (body.dimensions[0] === "query") {
      return response({ rows: [
        { keys: ["geomacro risk gate"], clicks: 12, impressions: 120, ctr: 0.1, position: 8.5 },
        { keys: ["geomacro"], clicks: 30, impressions: 300, ctr: 0.1, position: 2.1 },
      ] });
    }
    return response({ rows: [
      { keys: ["https://geomacro.live/pricing"], clicks: 8, impressions: 80, ctr: 0.1, position: 5.2 },
    ] });
  };

  const result = await fetchGscAnalytics({
    env,
    fetchImpl,
    now: new Date("2026-12-14T05:30:00.000Z"),
  });
  assert.equal(result.ok, true);
  assert.equal(result.property, "sc-domain:geomacro.live");
  assert.equal(result.top_queries.length, 2);
  assert.equal(result.top_pages.length, 1);
  assert.equal(result.striking_distance.length, 1);
  assert.equal(calls.length, 4);
  const serialized = JSON.stringify(result);
  for (const secret of [env.GSC_CLIENT_SECRET, env.GSC_REFRESH_TOKEN, "test-access-token"]) {
    assert.equal(serialized.includes(secret), false);
  }
});

test("GSC configured property must be present in the authorized account", async () => {
  const fetchImpl = async url => {
    if (String(url) === "https://oauth2.googleapis.com/token") return response({ access_token: "access" });
    return response({ siteEntry: [{ siteUrl: "sc-domain:geomacro.live" }] });
  };
  const result = await fetchGscAnalytics({
    env: {
      GSC_CLIENT_ID: "id",
      GSC_CLIENT_SECRET: "secret",
      GSC_REFRESH_TOKEN: "refresh",
      GSC_SITE_URL: "https://geomacro.live/",
    },
    fetchImpl,
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, "GSC_CONFIGURED_PROPERTY_NOT_ACCESSIBLE");
});

test("Bing uses the supported JSON/HTTP endpoint and does not expose the API key in results", async () => {
  const apiKey = "bing-test-secret";
  const calls = [];
  const result = await fetchBingAnalytics({
    env: { BING_WEBMASTER_API_KEY: apiKey },
    fetchImpl: async url => {
      const parsed = new URL(String(url));
      calls.push(parsed);
      assert.match(parsed.pathname, /\/webmaster\/api\.svc\/json\//);
      assert.equal(parsed.searchParams.get("apikey"), apiKey);
      assert.equal(parsed.searchParams.get("siteUrl"), "https://geomacro.live/");
      if (parsed.pathname.endsWith("/GetQueryStats")) {
        return response({ d: [{ Query: "geomacro", Clicks: 5 }] });
      }
      return response({ d: [{ Page: "https://geomacro.live/", Clicks: 3 }] });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.top_queries.length, 1);
  assert.equal(result.top_pages.length, 1);
  assert.equal(calls.length, 2);
  assert.equal(JSON.stringify(result).includes(apiKey), false);
});

test("Bing rejects a non-canonical site URL before sending an API request", async () => {
  let calls = 0;
  const result = await fetchBingAnalytics({
    env: { BING_WEBMASTER_API_KEY: "test-key", BING_SITE_URL: "https://evil.example/" },
    fetchImpl: async () => { calls += 1; return response({ d: [] }); },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, "BING_SITE_URL_INVALID");
  assert.equal(calls, 0);
});

test("scheduled analytics mode does not submit sitemap URLs to IndexNow", async () => {
  let calls = 0;
  const report = await runSeoAnalytics({
    env: {},
    fetchImpl: async () => { calls += 1; return response({}); },
    sitemapXml: "<urlset><url><loc>https://geomacro.live/</loc></url></urlset>",
    now: new Date("2026-12-14T05:30:00.000Z"),
  });
  assert.equal(calls, 0);
  assert.equal(report.indexnow.skipped, true);
  assert.equal(report.indexnow.reason, "NOT_EXPLICITLY_REQUESTED");
  assert.equal(report.guardrails.google_search_console_read_only, true);
  assert.equal(report.guardrails.bing_webmaster_read_only, true);
});

test("IndexNow submission occurs only when explicitly requested", async () => {
  const calls = [];
  const report = await runSeoAnalytics({
    env: {},
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      return response({}, 202);
    },
    sitemapXml: "<urlset><url><loc>https://geomacro.live/</loc></url></urlset>",
    now: new Date("2026-12-14T05:30:00.000Z"),
    submitIndexNow: true,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.indexnow.org/indexnow");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(report.indexnow.ok, true);
  assert.equal(report.indexnow.submitted, 1);
});

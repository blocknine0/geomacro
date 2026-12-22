import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {isXmlFeedBody, parseFeedItems} from "../ops/ingest-africa-realtime-rss.mjs";

test("africa-realtime-rss-sources.v1.json has all 12 verified feeds across 3 categories", () => {
  const cfg = JSON.parse(readFileSync("config/africa-realtime-rss-sources.v1.json", "utf8"));
  assert.equal(cfg.schema, "geomacro.africa-realtime-rss-sources.v1");
  assert.equal(cfg.sources.length, 12);
  const cats = new Set(cfg.sources.map(s => s.category));
  assert.deepEqual([...cats].sort(), ["CRITICAL_MINERALS", "GEOPOLITICS", "MACRO_FX"]);
  for (const s of cfg.sources) {
    assert.match(s.url, /^https:\/\//u);
    assert.equal(s.attribution_required, true);
    assert.match(s.attribution_url, /^https:\/\//u);
  }
});

test("isXmlFeedBody accepts africanews application/xhtml+xml RSS 2.0 and rejects plain HTML", () => {
  const rss = '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Africanews</title></channel></rss>';
  assert.equal(isXmlFeedBody(rss, "application/xhtml+xml; charset=utf-8"), true);
  assert.equal(isXmlFeedBody("<!doctype html><html><body>Access denied</body></html>", "text/html"), false);
  assert.equal(isXmlFeedBody(rss, "text/html"), false);
});

test("parseFeedItems extracts RSS 2.0 items with attribution and plain text summary", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Cobalt &amp; Copper Update]]></title>
      <link>https://allafrica.com/stories/202612220001.html</link>
      <pubDate>Tue, 22 Dec 2026 12:00:00 GMT</pubDate>
      <description><![CDATA[<p>Supply update from DRC &amp; Zambia.</p>]]></description>
    </item>
  </channel></rss>`;
  const items = parseFeedItems(xml, {
    id: "allafrica_mining",
    category: "CRITICAL_MINERALS",
    scope: "regional_africa_all54",
    label: "AllAfrica Mineral Resources & Mining",
    attribution_url: "https://allafrica.com"
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Cobalt & Copper Update");
  assert.equal(items[0].summary, "Supply update from DRC & Zambia.");
  assert.equal(items[0].attribution_url, "https://allafrica.com");
  assert.equal(items[0].published_at, "2026-12-22T12:00:00.000Z");
});

test("parseFeedItems handles dc:date namespaced tags without unicode regex SyntaxError", () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
  <rss xmlns:dc="http://purl.org/dc/elements/1.1/" version="2.0"><channel>
    <item>
      <title>CBN Monetary Policy Circular</title>
      <link>https://www.cbn.gov.ng/news/1</link>
      <dc:date>2026-12-22T10:00:00Z</dc:date>
      <description>Official FX rule update.</description>
    </item>
  </channel></rss>`;
  const items = parseFeedItems(xml, {
    id: "cbn_nigeria_newsfeed",
    category: "MACRO_FX",
    scope: "country_nga",
    label: "Central Bank of Nigeria Official News & Circulars",
    attribution_url: "https://www.cbn.gov.ng"
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].published_at, "2026-12-22T10:00:00.000Z");
});

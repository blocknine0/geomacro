import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {parseJsonSnapshot} from "../ops/ingest-global-realtime-feeds.mjs";
import {isXmlFeedBody, parseFeedItems} from "../ops/ingest-africa-realtime-rss.mjs";

test("global-realtime-feeds-sources.v1.json has all 9 verified feeds (7 RSS + 2 JSON)", () => {
  const cfg = JSON.parse(readFileSync("config/global-realtime-feeds-sources.v1.json", "utf8"));
  assert.equal(cfg.schema, "geomacro.global-realtime-feeds-sources.v1");
  assert.equal(cfg.sources.length, 9);
  assert.equal(cfg.sources.filter(s => s.format === "rss").length, 7);
  assert.equal(cfg.sources.filter(s => s.format === "json").length, 2);
});

test("reused XML parser handles BIS RSS 1.0 RDF format with dc:date", () => {
  const rdf = `<?xml version="1.0" encoding="utf-8"?>
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <item>
      <title>BIS Quarterly Review Release</title>
      <link>https://www.bis.org/press/p261222.htm</link>
      <dc:date>2026-12-22T08:00:00Z</dc:date>
      <description>Global banking liquidity update.</description>
    </item>
  </rdf:RDF>`;
  assert.equal(isXmlFeedBody(rdf, "application/rss+xml"), true);
  const items = parseFeedItems(rdf, {
    id: "bis_all_press_releases",
    category: "MACRO_FX",
    scope: "global",
    label: "BIS All Press Releases (RSS 1.0/RDF)",
    attribution_url: "https://www.bis.org"
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].published_at, "2026-12-22T08:00:00.000Z");
});

test("parseJsonSnapshot parses Frankfurter v2 FX and UN Comtrade preview payloads", () => {
  const fx = parseJsonSnapshot(
    {date: "2026-12-22", base: "EUR", rates: {USD: 1.08, INR: 92.5}},
    {id: "frankfurter_v2_fx_rates"}
  );
  assert.equal(fx.count, 2);
  assert.equal(fx.as_of, "2026-12-22");

  const comtrade = parseJsonSnapshot(
    {data: [{refYear: 2024, cmdCode: "2603", primaryValue: 123456}]},
    {id: "un_comtrade_public_copper_hs2603"}
  );
  assert.equal(comtrade.count, 1);
  assert.equal(comtrade.as_of, 2024);
});

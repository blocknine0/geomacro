"""AST-isolated regression tests for EU Council URL day and Xinhua index day precision."""
import ast
import re
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

wp = Path("workers/telegram-flash/worker.py")
tree = ast.parse(wp.read_text(encoding="utf-8"))
ns = {"Any": Any, "datetime": datetime, "re": re, "urljoin": urljoin}
for name in ("enrich_eu_council_url_day", "parse_xinhua_china_index_entries"):
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == name)
    exec(compile(ast.Module(body=[fn], type_ignores=[]), str(wp), "exec"), ns)

eu_enrich = ns["enrich_eu_council_url_day"]
xh_parse = ns["parse_xinhua_china_index_entries"]

# EU Council tests
entries = [
    {"link": "https://www.consilium.europa.eu/en/press/press-releases/2026/12/24/statement-test/"},
    {"link": "https://www.consilium.europa.eu/en/press/press-releases/2026/02/30/invalid-date/"},
    {"link": "https://evil.example/en/press/press-releases/2026/12/24/spoof/"},
    {"link": "https://www.consilium.europa.eu/en/press/press-releases/2026/12/23/already/", "published": "2026-12-23T10:00:00+00:00"},
]
assert eu_enrich(entries) == 1
assert entries[0]["published"] == "2026-12-24"
assert "published_parsed" not in entries[0]
assert "published" not in entries[1]
assert "published" not in entries[2]
assert entries[3]["published"] == "2026-12-23T10:00:00+00:00"

# Xinhua tests
sample_html = b"""<div class="item"><div class="tit"><a href="../20261227/abc123/c.html" target="_blank">China headline test</a><span class="time">2026-12-27 13:39:00</span></div></div>"""
items = xh_parse(sample_html, "https://english.news.cn/china/index.htm")
assert len(items) == 1
assert items[0]["link"] == "https://english.news.cn/20261227/abc123/c.html"
assert items[0]["title"] == "China headline test"
assert items[0]["published"] == "2026-12-27"
assert "published_parsed" not in items[0]



# Permanent upstream recovery tests.
import json
from datetime import date
from urllib.parse import urljoin, urlparse

registry = json.loads(Path("config/unified-rss-feed-registry.v1.json").read_text(encoding="utf-8"))
registry_by_name = {row["name"]: row for row in registry["sources"]}
xh_registry = registry_by_name["xinhua_english_china_rss"]
assert xh_registry["url"] == "https://english.news.cn/china/index.htm"
assert xh_registry["superseded_url"] == "https://www.xinhuanet.com/english/rss/chinarss.xml"
mining_registry = registry_by_name["mining_com_critical_minerals_rss"]
assert mining_registry["alternate_url"] == "https://www.mining.com/region/usa/feed/"
assert mining_registry["alternate_country_iso3"] == "USA"
assert mining_registry["ingest_enabled"] is False
assert mining_registry["access_status"] == "PUBLISHER_HTTP_403"
pib_registry = registry_by_name["india_pib_licensed_minerals_rss"]
assert pib_registry["alternate_url"] == "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3"
assert pib_registry["ingest_enabled"] is False
assert pib_registry["access_status"] == "PUBLISHER_HTTP_403"
eu_registry = registry_by_name["eu_council_press_rss"]
assert eu_registry["alternate_url"] == "https://www.consilium.europa.eu/en/about-site/rss/rss-press-releases/"
assert xh_registry["max_entry_age_hours"] == 96
assert eu_registry["max_entry_age_hours"] == 96
rights = json.loads(Path("config/india-pib-official-reuse-rights.json").read_text(encoding="utf-8"))
assert rights["alternate_feed_url"] == "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3"
assert rights["fallback_url"] == "https://www.pib.gov.in/AllRelease.aspx?lang=1&reg=1"
unified = json.loads(Path("config/unified-rss-feed-registry.v1.json").read_text(encoding="utf-8"))
by_name = {row["name"]: row for row in unified["sources"]}
assert by_name["india_pib_licensed_minerals_rss"]["alternate_url"] == rights["alternate_feed_url"]
assert by_name["eu_council_press_rss"]["alternate_url"] == "https://www.consilium.europa.eu/en/about-site/rss/rss-press-releases/"

ns.update({"Any": Any, "datetime": datetime, "date": date, "re": re, "urljoin": urljoin, "urlparse": urlparse})
for name in ("NewsPageParser", "parse_pib_all_releases_entries", "enrich_eu_council_url_day", "parse_official_page_fallback"):
    node = next(
        item for item in tree.body
        if (isinstance(item, ast.FunctionDef) and item.name == name)
        or (isinstance(item, ast.ClassDef) and item.name == name)
    )
    exec(compile(ast.Module(body=[node], type_ignores=[]), str(wp), "exec"), ns)
pib_parse = ns["parse_pib_all_releases_entries"]
NewsPageParser = ns["NewsPageParser"]
parse_fallback = ns["parse_official_page_fallback"]

pib_sample = b"""
<h3>Ministry of Mines</h3>
<ul>
<li><a href="PressReleseDetailm.aspx?PRID=900001&amp;lang=1">Year End Review 2026</a>
<span>Posted on: 27 Dec 2026</span></li>
<li><a href="PressReleseDetailm.aspx?PRID=900002&amp;lang=1">Critical Minerals Initiative update</a>
<span>Posted on: 24 Dec 2026</span></li>
</ul>
<h3>Ministry of Coal</h3>
<ul><li><a href="PressReleseDetailm.aspx?PRID=900003">Coal update</a>
<span>Posted on: 27 Dec 2026</span></li></ul>
"""
pib_rows = pib_parse(pib_sample, "https://www.pib.gov.in/AllRelease.aspx?lang=1&reg=1")
assert len(pib_rows) == 2, pib_rows
assert pib_rows[0]["published"] == "2026-12-27"
assert pib_rows[1]["published"] == "2026-12-24"
assert all(urlparse(row["link"]).hostname == "www.pib.gov.in" for row in pib_rows)
assert all("PRID=" in row["link"] for row in pib_rows)

eu_source = {
    "source_id": "eu_council_press_rss",
    "fallback_link_prefix": "/en/press/press-releases/",
}
eu_html = b"""
<h2>24 December 2026</h2>
<a href="/en/press/press-releases/2026/12/24/statement-test/">Council statement</a>
<h2>Last review</h2><span>27 December 2026</span>
"""
eu_rows = parse_fallback(eu_source, eu_html, "https://www.consilium.europa.eu/en/press/press-releases/")
assert len(eu_rows) == 1
assert eu_rows[0]["published"] == "2026-12-24"
assert "published_parsed" not in eu_rows[0]

# #4672 parser regression: HTMLParser decodes the source entity exactly once.
bis_html = b'<a href="/media-releases/2026/1234.htm">Policy &amp; market &amp;amp; stability</a>'
bis_parser = NewsPageParser("/media-releases/", "https://www.bis.org/media/news")
bis_rows = bis_parser.feed(bis_html)
assert len(bis_rows) == 1
assert bis_rows[0]["title"] == "Policy & market &amp; stability"
assert "<" not in bis_rows[0]["title"]

print("test-eu-xinhua-day-precision.py: ALL PASSED")

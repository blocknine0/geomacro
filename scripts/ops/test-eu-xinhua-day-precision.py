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

print("test-eu-xinhua-day-precision.py: ALL PASSED")

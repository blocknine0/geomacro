"""AST-isolated regression tests for enrich_rdf_dc_date_published."""
import ast
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

wp = Path("workers/telegram-flash/worker.py")
tree = ast.parse(wp.read_text(encoding="utf-8"))
ns = {"Any": Any, "datetime": datetime, "timezone": timezone}
fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "enrich_rdf_dc_date_published")
exec(compile(ast.Module(body=[fn], type_ignores=[]), str(wp), "exec"), ns)
enrich = ns["enrich_rdf_dc_date_published"]

rdf_xml = b"""<?xml version="1.0" encoding="utf-8"?>
<rdf:RDF xmlns="http://purl.org/rss/1.0/" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <item rdf:about="https://www.bis.org/media-releases/20261218-test">
    <title>Test release</title>
    <link>https://www.bis.org/media-releases/20261218-test</link>
    <dc:date>2026-12-18T00:00:00Z</dc:date>
  </item>
  <item rdf:about="https://www.bis.org/media-releases/naive">
    <title>Naive</title>
    <link>https://www.bis.org/media-releases/naive</link>
    <dc:date>2026-12-18T00:00:00</dc:date>
  </item>
  <item rdf:about="https://www.bis.org/media-releases/malformed">
    <title>Malformed</title>
    <link>https://www.bis.org/media-releases/malformed</link>
    <dc:date>not-a-date</dc:date>
  </item>
</rdf:RDF>"""

entries = [
    {"link": "https://www.bis.org/media-releases/20261218-test", "updated": "2026-12-18T00:00:00Z"},
    {"link": "https://www.bis.org/media-releases/naive"},
    {"link": "https://www.bis.org/media-releases/malformed"},
    {"link": "https://www.bis.org/media-releases/unmatched", "updated": "2026-12-20T00:00:00Z"},
]
count = enrich(rdf_xml, entries)
assert count == 1, f"expected 1, got {count}"
assert entries[0]["dc:date"] == "2026-12-18T00:00:00Z"
assert entries[0]["published"] == "2026-12-18T00:00:00+00:00"
assert entries[0]["published_parsed"].tm_year == 2026
assert "published_parsed" not in entries[1]
assert "published_parsed" not in entries[2]
assert "published_parsed" not in entries[3]

# Non-RDF Atom with <updated> only must never be touched
atom_xml = b"<feed><entry><link>https://example.com/1</link><updated>2026-12-20T00:00:00Z</updated></entry></feed>"
assert enrich(atom_xml, [{"link": "https://example.com/1"}]) == 0

# Malformed XML fails closed
assert enrich(b"<rdf:RDF><dc:date>2026-12-18T00:00:00Z", [{"link": "x"}]) == 0

print("test-bis-rdf-dc-date.py: 3/3 PASSED")

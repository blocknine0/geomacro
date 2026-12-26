#!/usr/bin/env python3
"""Offline contract tests for EU Council native datePublished enrichment."""
import ast
import json
import re
import unittest
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

WORKER_PATH = Path(__file__).resolve().parents[2] / "workers" / "telegram-flash" / "worker.py"
tree = ast.parse(WORKER_PATH.read_text(encoding="utf-8"), filename=str(WORKER_PATH))
NAMES = {
    "set_native_published",
    "extract_native_article_published_at",
    "enrich_eu_council_press_published_at",
    "_fetch_consilium_article_html",
}
nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in NAMES]
if {n.name for n in nodes} != NAMES:
    raise AssertionError("EU_COUNCIL_NATIVE_PUBLISHED_CONTRACT_MISSING")
ns: dict[str, Any] = {
    "Any": Any, "json": json, "re": re, "datetime": datetime,
    "timezone": timezone, "urlparse": urlparse,
    "fetch_web_page_sync": lambda *args, **kwargs: (200, b""),
}
exec(compile(ast.Module(body=nodes, type_ignores=[]), "<eu-council-native-published>", "exec"), ns)
set_native_published = ns["set_native_published"]
extract_native_article_published_at = ns["extract_native_article_published_at"]
enrich_eu_council_press_published_at = ns["enrich_eu_council_press_published_at"]

FEED = "https://www.consilium.europa.eu/en/rss/pressreleases.ashx"
ARTICLE = "https://www.consilium.europa.eu/en/press/press-releases/2026/12/23/test-release/"


class EUCouncilNativePublicationTests(unittest.TestCase):
    def test_extracts_article_published_meta_and_ignores_modified_and_review(self):
        html = b"""
        <html><head>
          <meta property="article:published_time" content="2026-12-23T12:58:00+01:00">
          <meta property="article:modified_time" content="2026-12-24T09:00:00+01:00">
          <meta name="last-review" content="2026-12-24">
        </head></html>
        """
        self.assertEqual(
            extract_native_article_published_at(html),
            "2026-12-23T12:58:00+01:00",
        )

    def test_extracts_datepublished_microdata_and_jsonld(self):
        html = b"""
        <time itemprop="datePublished" datetime="2026-12-23T12:58:00+01:00"></time>
        <script type="application/ld+json">
          {"@type":"NewsArticle","datePublished":"2026-12-23T12:58:00+01:00",
           "dateModified":"2026-12-24T09:00:00+01:00"}
        </script>
        """
        self.assertEqual(
            extract_native_article_published_at(html),
            "2026-12-23T12:58:00+01:00",
        )

    def test_accepts_visible_pre_title_publisher_time_but_not_last_review(self):
        html = b"""
        <div class="article-header">
          <span>Statements and remarks</span>
          <time datetime="2026-12-23T12:58:00+01:00">23 December 2026 12:58</time>
          <h1>Official Council statement</h1>
        </div>
        <div class="footer"><time datetime="2026-12-24T09:00:00+01:00">Last review</time></div>
        """
        self.assertEqual(
            extract_native_article_published_at(html),
            "2026-12-23T12:58:00+01:00",
        )

    def test_rejects_modified_only_unzoned_or_generic_page_date(self):
        html = b"""
        <meta property="article:modified_time" content="2026-12-23T12:58:00+01:00">
        <meta name="last-review" content="2026-12-24">
        <time datetime="2026-12-24T09:00:00"></time>
        """
        self.assertIsNone(extract_native_article_published_at(html))

    def test_sets_native_timezone_aware_timestamp_for_downstream_feed_clock(self):
        row = {}
        self.assertTrue(set_native_published(row, "2026-12-23T12:58:00+01:00"))
        self.assertEqual(row["published"], "2026-12-23T12:58:00+01:00")
        self.assertEqual(row["published_parsed"][:6], (2026, 12, 23, 11, 58, 0))

    def test_enrichment_is_first_party_bounded_and_does_not_overwrite_native_feed_clock(self):
        entries = [
            {"link": ARTICLE},
            {"link": ARTICLE + "already/", "published": "2026-12-23T10:00:00Z"},
            {"link": "https://example.org/en/press/press-releases/2026/12/23/no/"},
            {"link": "https://www.consilium.europa.eu/en/other/page/"},
        ]
        called = []
        def fake_fetch(url):
            called.append(url)
            return b'<meta property="article:published_time" content="2026-12-23T12:58:00+01:00">'

        count = enrich_eu_council_press_published_at(entries, FEED, fetcher=fake_fetch, max_lookups=2)
        self.assertEqual(count, 1)
        self.assertEqual(called, [ARTICLE])
        self.assertEqual(entries[0]["published_parsed"][:6], (2026, 12, 23, 11, 58, 0))
        self.assertEqual(entries[1]["published"], "2026-12-23T10:00:00Z")

    def test_lookup_cap_is_honoured(self):
        entries = [{"link": ARTICLE + str(i) + "/"} for i in range(5)]
        called = []
        count = enrich_eu_council_press_published_at(
            entries, FEED,
            fetcher=lambda url: (called.append(url) or b'<meta property="article:published_time" content="2026-12-23T12:58:00+01:00">'),
            max_lookups=2,
        )
        self.assertEqual(count, 2)
        self.assertEqual(len(called), 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)

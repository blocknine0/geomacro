import ast
import re
import unittest
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

WORKER_PATH = Path(__file__).resolve().parents[2] / "workers" / "telegram-flash" / "worker.py"
tree = ast.parse(WORKER_PATH.read_text(encoding="utf-8"), filename=str(WORKER_PATH))
nodes = [
    n for n in tree.body
    if (isinstance(n, ast.ClassDef) and n.name == "NewsPageParser")
    or (isinstance(n, ast.FunctionDef) and n.name == "native_list_publication_date")
]
if len(nodes) != 2:
    raise AssertionError("DATED_NEWS_PAGE_PARSER_CONTRACT_MISSING")
ns: dict[str, Any] = {"Any": Any, "urljoin": urljoin, "re": re, "datetime": datetime}
exec(compile(ast.Module(body=nodes, type_ignores=[]), str(WORKER_PATH), "exec"), ns)
NewsPageParser = ns["NewsPageParser"]


class NewsPageParserTests(unittest.TestCase):
    def test_does_not_double_unescape_entities_into_broken_tags(self):
        html = b"""
        <html><body>
          <a href="/press/r261224a.htm">BIS report &lt;Q4&gt; &amp; liquidity review</a>
          <a href="/press/r261224b.htm">Read article</a>
        </body></html>
        """
        entries = NewsPageParser("/press/", "https://www.bis.org/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["link"], "https://www.bis.org/press/r261224a.htm")
        self.assertEqual(entries[0]["title"], "BIS report <Q4> & liquidity review")

    def test_pib_all_releases_extracts_issuer_posted_day(self):
        html = b"""
        <ul>
          <li><a href="/PressReleasePage.aspx?PRID=2353789">Expanding Domestic Processing of Critical Minerals</a>
          Posted On: 26 DEC 2026 11:30AM</li>
        </ul>
        """
        entries = NewsPageParser("PressReleasePage.aspx", "https://www.pib.gov.in/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["published"], "2026-12-26")
        self.assertNotIn("published_parsed", entries[0])

    def test_xinhua_current_china_list_extracts_native_day_without_fake_timezone(self):
        html = b"""
        <ul>
          <li><a href="/english/20261226/e7d654e3865a4bfea4a1c02cd87ebd45/c.html">
          China recovers remaining volume of ancient silk manuscripts from U.S.</a>2026-12-26 14:32:30</li>
        </ul>
        """
        entries = NewsPageParser("/english/", "https://www.xinhuanet.com/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["published"], "2026-12-26")
        self.assertNotIn("published_parsed", entries[0])

    def test_container_only_fallback_ignores_navigation_and_requires_article_card(self):
        html = b"""
        <nav><a href="/latest">Latest navigation</a></nav>
        <article>
          <a href="/story/critical-minerals">Critical minerals update</a>
          <time class="entry-date published" datetime="2026-12-26T09:00:00+00:00"></time>
        </article>
        """
        entries = NewsPageParser("/", "https://www.mining.com/", container_only=True).feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["title"], "Critical minerals update")
        self.assertEqual(entries[0]["published"], "2026-12-26")

    def test_bis_media_release_heading_carries_native_day_and_cleans_title(self):
        html = b"""
        <div class="media-release">
          <h3><a href="/media-releases/20261218-bis-statement">
          Media release 18 Dec 2026 Statement from Fabio Panetta on ECB appointment</a></h3>
        </div>
        """
        entries = NewsPageParser("/media-releases/", "https://www.bis.org/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["published"], "2026-12-18")
        self.assertEqual(entries[0]["title"], "Statement from Fabio Panetta on ECB appointment")

    def test_mining_heading_only_discards_non_heading_article_links(self):
        html = b"""
        <article>
          <h2><a href="/critical-minerals/rare-earth-update/">Rare earth supply update</a></h2>
          <a href="/author/staff/">Staff Writer</a>
          <time class="entry-date published" datetime="2026-12-26T09:00:00+00:00"></time>
        </article>
        """
        entries = NewsPageParser(
            "/", "https://www.mining.com/",
            container_only=True, heading_only=True,
        ).feed(html)
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["title"], "Rare earth supply update")
        self.assertEqual(entries[0]["published"], "2026-12-26")

    def test_page_list_without_issuer_date_stays_undated(self):
        html = b'<ul><li><a href="/story/1">Undated original</a></li></ul>'
        entries = NewsPageParser("/story/", "https://www.example.gov/").feed(html)
        self.assertEqual(len(entries), 1)
        self.assertNotIn("published", entries[0])


if __name__ == "__main__":
    unittest.main()

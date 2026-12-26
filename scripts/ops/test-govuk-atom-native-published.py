import ast
import re
import unittest
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

WORKER_PATH = Path(__file__).resolve().parents[2] / "workers" / "telegram-flash" / "worker.py"
tree = ast.parse(WORKER_PATH.read_text(encoding="utf-8"), filename=str(WORKER_PATH))
nodes = [
    n for n in tree.body
    if isinstance(n, ast.FunctionDef)
    and n.name in {"set_native_published", "enrich_govuk_atom_first_published_at"}
]
if len(nodes) != 2:
    raise AssertionError("GOVUK_NATIVE_PUBLISHED_HELPERS_MISSING")
mod_ns: dict[str, Any] = {
    "Any": Any,
    "urlparse": urlparse,
    "datetime": datetime,
    "timezone": timezone,
    "re": re,
    "_fetch_govuk_content_json_sync": lambda _url, timeout_seconds=8: {},
}
exec(compile(ast.Module(body=nodes, type_ignores=[]), str(WORKER_PATH), "exec"), mod_ns)
enrich_govuk_atom_first_published_at = mod_ns["enrich_govuk_atom_first_published_at"]

FEED = "https://www.gov.uk/government/organisations/foreign-commonwealth-development-office.atom"


class GovukAtomNativePublishedTests(unittest.TestCase):
    def test_populates_first_published_at_without_substituting_updated(self):
        entries = [
            {
                "link": "https://www.gov.uk/government/news/statement-in-support-of-finland",
                "updated": "2026-12-26T10:00:00Z",
            },
            {
                "link": "https://www.gov.uk/government/news/updated-only-item",
                "updated": "2026-12-26T10:00:00Z",
            },
        ]

        def fake_fetch(api_url):
            if api_url.endswith("statement-in-support-of-finland"):
                return {
                    "first_published_at": "2026-12-25T16:41:00+00:00",
                    "public_updated_at": "2026-12-26T10:00:00+00:00",
                }
            return {"public_updated_at": "2026-12-26T10:00:00+00:00"}

        count = enrich_govuk_atom_first_published_at(entries, FEED, fetcher=fake_fetch)
        self.assertEqual(count, 1)
        self.assertEqual(entries[0]["published"], "2026-12-25T16:41:00+00:00")
        self.assertEqual(entries[0]["published_parsed"][:6], (2026, 12, 25, 16, 41, 0))
        self.assertNotIn("published", entries[1])

    def test_never_overwrites_existing_native_published_or_non_govuk(self):
        entries = [
            {
                "link": "https://www.gov.uk/government/news/already-dated",
                "published": "2026-12-25T09:00:00Z",
            },
            {
                "link": "https://example.org/government/news/not-govuk",
            },
        ]
        called = []

        def fake_fetch(api_url):
            called.append(api_url)
            return {"first_published_at": "2026-12-26T00:00:00Z"}

        count = enrich_govuk_atom_first_published_at(entries, FEED, fetcher=fake_fetch)
        self.assertEqual(count, 0)
        self.assertEqual(called, [])
        self.assertEqual(entries[0]["published"], "2026-12-25T09:00:00Z")

    def test_fails_closed_on_api_error_and_ignores_non_govuk_feed(self):
        entries = [{"link": "https://www.gov.uk/government/news/error-item"}]

        def boom(_api_url):
            raise TimeoutError("simulated timeout")

        self.assertEqual(enrich_govuk_atom_first_published_at(entries, FEED, fetcher=boom), 0)
        self.assertNotIn("published", entries[0])
        self.assertEqual(
            enrich_govuk_atom_first_published_at(
                entries, "https://example.org/feed.atom", fetcher=lambda _: {"first_published_at": "2026-12-25T00:00:00Z"}
            ),
            0,
        )

    def test_rejects_timezone_naive_first_published_at(self):
        entries = [{"link": "https://www.gov.uk/government/news/naive"}]
        count = enrich_govuk_atom_first_published_at(
            entries, FEED, fetcher=lambda _url: {"first_published_at": "2026-12-25T16:41:00"}
        )
        self.assertEqual(count, 0)
        self.assertNotIn("published", entries[0])

    def test_respects_max_lookups(self):
        entries = [
            {"link": f"https://www.gov.uk/government/news/item-{i}"}
            for i in range(5)
        ]
        called = []

        def fake_fetch(api_url):
            called.append(api_url)
            return {"first_published_at": "2026-12-25T12:00:00+00:00"}

        count = enrich_govuk_atom_first_published_at(entries, FEED, fetcher=fake_fetch, max_lookups=2)
        self.assertEqual(count, 2)
        self.assertEqual(len(called), 2)


if __name__ == "__main__":
    unittest.main()

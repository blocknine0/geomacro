#!/usr/bin/env python3
"""Offline publisher-host and safe RSS error-code contracts."""
import ast
import re
import unittest
from pathlib import Path
from typing import Any

WORKER = Path("workers/telegram-flash/worker.py")
tree = ast.parse(WORKER.read_text(encoding="utf-8"), filename=str(WORKER))
NAMES = {"same_publisher_host", "rss_error_code"}
nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in NAMES]
if {n.name for n in nodes} != NAMES:
    raise AssertionError("RSS_SOURCE_ACCESS_POLICY_HELPERS_MISSING")
ns: dict[str, Any] = {"re": re}
exec(compile(ast.Module(body=nodes, type_ignores=[]), "<rss-source-access-policy>", "exec"), ns)
same_publisher_host = ns["same_publisher_host"]
rss_error_code = ns["rss_error_code"]


class SourceAccessPolicyTests(unittest.TestCase):
    def test_only_registered_publisher_aliases_are_allowed(self):
        self.assertTrue(same_publisher_host("pib.gov.in", "www.pib.gov.in"))
        self.assertTrue(same_publisher_host("www.mining.com", "mining.com"))
        self.assertTrue(same_publisher_host("www.bis.org", "www.bis.org"))
        self.assertFalse(same_publisher_host("pib.gov.in", "pib-proxy.example"))
        self.assertFalse(same_publisher_host("mining.com", "feedproxy.example"))
        self.assertFalse(same_publisher_host("www.bis.org", "example.org"))

    def test_http_403_is_reported_as_denied_not_retried_as_transient(self):
        self.assertEqual(
            rss_error_code(RuntimeError("Feed HTTP 403: private upstream body token=secret")),
            "HTTP_403_ACCESS_DENIED",
        )
        self.assertEqual(
            rss_error_code(RuntimeError("Web page HTTP 403: upstream response details")),
            "HTTP_403_ACCESS_DENIED",
        )

    def test_transient_status_and_parse_failures_are_distinguished(self):
        self.assertEqual(rss_error_code(RuntimeError("Feed HTTP 429: rate limited")), "HTTP_429_RATE_LIMITED")
        self.assertEqual(rss_error_code(RuntimeError("Feed HTTP 503: unavailable")), "HTTP_5XX_UPSTREAM")
        self.assertEqual(rss_error_code(RuntimeError("Feed parse failed: private body")), "FEED_PARSE_FAILED")

    def test_unknown_errors_are_bounded_without_including_exception_text(self):
        message = "secret header Bearer abc123 and private response"
        code = rss_error_code(RuntimeError(message))
        self.assertEqual(code, "SOURCE_FETCH_OR_PARSE_FAILED")
        self.assertNotIn("secret", code)
        self.assertNotIn("abc123", code)


if __name__ == "__main__":
    unittest.main(verbosity=2)

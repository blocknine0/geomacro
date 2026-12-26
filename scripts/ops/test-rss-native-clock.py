#!/usr/bin/env python3
"""Guard RSS publisher-native timestamp detection against accidental double escaping.

Load only the pure function from worker.py so this regression test cannot start
the Telegram worker or contact publishers, tokens, payments or live systems.
"""
import ast
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import unittest


def clock_detector():
    source = Path("workers/telegram-flash/worker.py").read_text(encoding="utf-8")
    parsed = ast.parse(source, filename="workers/telegram-flash/worker.py")
    matches = [
        node for node in parsed.body
        if isinstance(node, ast.FunctionDef)
        and node.name == "feed_source_timestamp_has_clock"
    ]
    if len(matches) != 1:
        raise AssertionError("RSS_NATIVE_CLOCK_DETECTOR_NOT_UNIQUE")
    code = compile(ast.Module(body=matches, type_ignores=[]), "<rss-clock>", "exec")
    namespace = {"re": re, "Any": object}
    exec(code, namespace)
    return namespace["feed_source_timestamp_has_clock"]


def date_only_detector():
    source = Path("workers/telegram-flash/worker.py").read_text(encoding="utf-8")
    parsed = ast.parse(source, filename="workers/telegram-flash/worker.py")
    funcs = [node for node in parsed.body
             if isinstance(node, ast.FunctionDef)
             and node.name == "native_publication_day"]
    if len(funcs) != 1:
        raise AssertionError("RSS_NATIVE_DATE_ONLY_DETECTOR_NOT_UNIQUE")
    from datetime import datetime
    ns = {"re": re, "Any": object, "datetime": datetime}
    exec(compile(ast.Module(body=funcs, type_ignores=[]), "<native-date>", "exec"), ns)
    return ns["native_publication_day"]


def canada_json_parser():
    source = Path("workers/telegram-flash/worker.py").read_text(encoding="utf-8")
    parsed = ast.parse(source, filename="workers/telegram-flash/worker.py")
    matches = [
        node for node in parsed.body
        if isinstance(node, ast.FunctionDef)
        and node.name == "parse_official_canada_json_feed"
    ]
    if len(matches) != 1:
        raise AssertionError("CANADA_JSON_FEED_PARSER_NOT_UNIQUE")
    namespace = {"json": json, "datetime": datetime, "timezone": timezone, "Any": object, "re": re}
    code = compile(ast.Module(body=matches, type_ignores=[]), "<canada-json-feed>", "exec")
    exec(code, namespace)
    return namespace["parse_official_canada_json_feed"]


class CanadaNativePublicationTimeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.parse = staticmethod(canada_json_parser())

    def test_published_date_timezone_is_preserved_and_normalized(self):
        raw = json.dumps({"feed": {"entry": [{
            "title": "Critical minerals policy release",
            "publishedDate": "2026-11-04T08:30:00-05:00",
            "link": "https://www.canada.ca/news/1",
            "teaser": "Official release",
        }]}}).encode()
        rows = self.parse(raw)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["published"], "2026-11-04T08:30:00-05:00")
        self.assertEqual(rows[0]["published_parsed"][:6], (2026, 11, 4, 13, 30, 0))

    def test_date_only_publication_keeps_day_precision(self):
        raw = json.dumps({"feed": {"entry": [{
            "title": "Date-only release",
            "publishedDate": "2026-11-04",
            "link": "https://www.canada.ca/news/3",
        }]}}).encode()
        rows = self.parse(raw)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["published"], "2026-11-04")
        self.assertNotIn("published_parsed", rows[0])

    def test_missing_or_timezone_naive_publication_is_not_invented(self):
        raw = json.dumps({"feed": {"entry": [
            {"title": "Missing clock", "link": "https://www.canada.ca/news/1"},
            {"title": "Naive clock", "publishedDate": "2026-11-04T08:30:00",
             "link": "https://www.canada.ca/news/2"},
        ]}}).encode()
        self.assertEqual(self.parse(raw), [])


class PublisherNativeClockTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.detect = staticmethod(clock_detector())

    def test_rfc822_publisher_time(self):
        self.assertTrue(self.detect({
            "published": "Tue, 03 Nov 2026 12:46:23 GMT"
        }))

    def test_iso8601_publisher_time(self):
        self.assertTrue(self.detect({
            "published": "2026-11-03T12:46:23+00:00"
        }))

    def test_dc_date_with_native_time(self):
        self.assertTrue(self.detect({
            "dc:date": "2026-11-03T12:46:23Z"
        }))

    def test_day_only_not_assigned_fake_hour(self):
        self.assertFalse(self.detect({"published": "2026-11-03"}))

    def test_missing_clock_not_promoted(self):
        self.assertFalse(self.detect({"title": "New policy release"}))

    def test_narrative_text_not_assigned_clock(self):
        self.assertFalse(self.detect({"published": "Tuesday, November 3, 2026"}))

    def test_compact_year_is_not_a_publication_time(self):
        self.assertFalse(self.detect({"published": "2026-11-03 2026"}))

    def test_out_of_range_minutes_is_not_a_clock(self):
        self.assertFalse(self.detect({"published": "2026-11-03T12:70:00Z"}))



class PublisherNativeDateOnlyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.date = staticmethod(date_only_detector())

    def test_precise_original_iso_date_preserved_without_invented_hour(self):
        self.assertEqual(self.date({"published": "2026-11-03"}), "2026-11-03")

    def test_official_date_only_rfc_published_is_preserved_as_date(self):
        self.assertEqual(self.date({"published": "Tue, 03 Nov 2026"}), "2026-11-03")

    def test_issuer_dc_date_precision_is_preserved(self):
        self.assertEqual(self.date({"dc:date": "2026-11-03"}), "2026-11-03")

    def test_no_last_modified_or_aggregation_clock_substitution(self):
        self.assertIsNone(self.date({"updated": "2026-11-03", "created": "2026-11-03"}))

    def test_no_calendar_invalid_or_narrative_date_or_fake_hour(self):
        for entry in (
            {"published": "2026-02-30"},
            {"published": "2026-11-03T15:10:00Z"},
            {"published": "Tuesday, November 3, 2026"},
            {"headline": "Critical minerals update"},
        ):
            with self.subTest(entry=entry):
                self.assertIsNone(self.date(entry))

class GovernedSourceRegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tree = ast.parse(Path("workers/telegram-flash/worker.py").read_text(encoding="utf-8"))
        assignments = [node for node in tree.body
                       if isinstance(node, ast.AnnAssign)
                       and isinstance(node.target, ast.Name)
                       and node.target.id == "DEFAULT_RSS_FEEDS"]
        if len(assignments) != 1:
            raise AssertionError("RSS_DEFAULT_SOURCE_REGISTRY_UNAVAILABLE")
        cls.sources = {entry["source_id"]: entry
                       for entry in ast.literal_eval(assignments[0].value)}

    def test_independent_critical_materials_feeds(self):
        doe = self.sources["doe_critical_materials_rss"]
        mining = self.sources["mining_com_critical_minerals_rss"]
        self.assertEqual(doe["url"], "https://www.energy.gov/rss/energygov/2193718")
        self.assertEqual(mining["url"], "https://www.mining.com/feed/")
        self.assertEqual(mining["timeout_seconds"], 8)
        self.assertEqual(mining["retry_attempts"], 3)
        self.assertEqual(doe["event_type"], "CRITICAL_MINERALS_GOVERNMENT_RELEASE")
        self.assertEqual(mining["event_type"], "CRITICAL_MINERALS_INDUSTRY_REPORT")
        self.assertNotEqual(doe["source_id"], "usgs_minerals_news_rss")
        self.assertEqual(len(self.sources), 31)

    def test_bis_media_original_issuer_rss_alternate_is_same_publisher(self):
        source = self.sources["bis_rss_media_releases"]
        self.assertEqual(source["retry_attempts"], 2)
        self.assertEqual(source["timeout_seconds"], 8)
        self.assertTrue(source["alternate_feed_url"].startswith("https://www.bis.org/doclist/all_pressrels.rss?"))
        self.assertEqual(source["fallback_url"], "https://www.bis.org/media/news")
        self.assertEqual(source["fallback_link_prefix"], "/media-releases/")

    def test_eu_official_rss_uses_article_date_enrichment_and_not_last_review(self):
        source = self.sources["eu_council_press_rss"]
        self.assertEqual(source["retry_attempts"], 3)
        self.assertIn("consilium.europa.eu", source["url"])
        self.assertIn("/en/press/press-releases/", source["fallback_url"])
        self.assertEqual(source["fallback_link_prefix"], "/en/press/press-releases/")

    def test_pib_and_mining_recovery_paths_are_same_publisher(self):
        pib = self.sources["india_pib_licensed_minerals_rss"]
        self.assertEqual(pib["alternate_feed_url"], "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1")
        self.assertEqual(pib["fallback_url"], "https://www.pib.gov.in/AllRelease.aspx?lang=1&reg=1")
        self.assertEqual(pib["fallback_link_prefix"], "PressRelease")
        self.assertTrue(pib["fallback_container_only"])
        self.assertFalse(pib["enabled"])
        self.assertEqual(pib["disabled_reason"], "HTTP_403_ACCESS_DENIED_REQUIRES_PUBLISHER_ALLOWLIST")
        mining = self.sources["mining_com_critical_minerals_rss"]
        self.assertEqual(mining["alternate_feed_url"], "https://mining.com/feed/")
        self.assertEqual(mining["fallback_url"], "https://www.mining.com/")
        self.assertTrue(mining["fallback_container_only"])
        self.assertTrue(mining["fallback_heading_only"])
        self.assertFalse(mining["enabled"])
        self.assertEqual(mining["disabled_reason"], "HTTP_403_ACCESS_DENIED_REQUIRES_PUBLISHER_ALLOWLIST")
        usgs = self.sources["usgs_minerals_news_rss"]
        self.assertEqual(usgs["fallback_url"], "https://www.usgs.gov/news/news-releases/state-news-releases?page=0")
        self.assertTrue(usgs["fallback_container_only"])
        self.assertIn("mineral", usgs["required_title_keywords"])
        xinhua = self.sources["xinhua_english_china_rss"]
        self.assertTrue(xinhua["fallback_container_only"])

    def test_xinhua_retires_frozen_2017_feed_in_favour_of_official_dated_current_list(self):
        source = self.sources["xinhua_english_china_rss"]
        self.assertEqual(source["max_entry_age_hours"], 24)
        self.assertEqual(source["fallback_url"], "https://www.xinhuanet.com/english/list/china-chinaworld.htm")
        self.assertEqual(source["fallback_link_prefix"], "/english/")


if __name__ == "__main__":
    unittest.main(verbosity=2)

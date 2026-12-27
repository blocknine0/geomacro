import asyncio
import hashlib
import math
import json
import os
import random
import re
import socket
import sys
import time
import http.client
import urllib.error
import urllib.request
from urllib.parse import urljoin, urlencode, urlparse
from calendar import timegm
from datetime import datetime, timezone
from typing import Any

import feedparser
from telethon import TelegramClient, events
from telethon.sessions import StringSession


def require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def parse_channels(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


def parse_optional_source_ids(value: str | None) -> list[str] | None:
    if value is None or not value.strip():
        return None
    return list(dict.fromkeys(
        item.strip()
        for item in value.split(",")
        if item.strip()
    ))


def parse_reliability() -> dict[str, float]:
    raw = os.environ.get("TELEGRAM_SOURCE_RELIABILITY_JSON", "{}").strip()
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError("TELEGRAM_SOURCE_RELIABILITY_JSON must be valid JSON") from exc

    if not isinstance(value, dict):
        raise RuntimeError("TELEGRAM_SOURCE_RELIABILITY_JSON must be a JSON object")

    result: dict[str, float] = {}
    for key, score in value.items():
        if not isinstance(key, str):
            continue
        try:
            numeric = float(score)
        except (TypeError, ValueError):
            continue
        result[key.lstrip("@").lower()] = max(0.0, min(100.0, numeric))
    return result


INGEST_URL = require_env("GEOMACRO_FLASH_INGEST_URL")
INGEST_TOKEN = os.environ.get("GEOMACRO_FLASH_INGEST_TOKEN", "").strip()
OIDC_TOKEN = os.environ.get("GEOMACRO_FLASH_OIDC_TOKEN", "").strip()


def ingest_url_is_loopback() -> bool:
    parsed = urlparse(INGEST_URL)
    return parsed.scheme in {"http", "https"} and parsed.hostname in {"127.0.0.1", "localhost", "::1"}

TELEGRAM_ENABLED = env_bool("TELEGRAM_ENABLED", True)
RSS_ENABLED = env_bool("BREAKING_RSS_ENABLED", True)
RSS_RUN_ONCE = env_bool("BREAKING_RSS_RUN_ONCE", False)

TELEGRAM_CHANNELS = parse_channels(os.environ.get("TELEGRAM_CHANNELS", ""))
TELEGRAM_SOURCE_RELIABILITY = parse_reliability()

RSS_POLL_SECONDS = max(
    20,
    min(
        300,
        int(os.environ.get("BREAKING_RSS_POLL_SECONDS", "45")),
    ),
)

RSS_BOOTSTRAP_MAX_ITEMS = max(
    1,
    min(
        100,
        int(os.environ.get("BREAKING_RSS_BOOTSTRAP_MAX_ITEMS", "25")),
    ),
)

USER_AGENT = os.environ.get(
    "BREAKING_FEED_USER_AGENT",
    "GeoMacro-Research-Bot/1.0 (+https://geomacro.live)",
).strip()

HIGH_CONFIDENCE_HEADLINE_COUNTRIES: list[tuple[str, str]] = [
    ("CHN", r"\b(?:china|chinese|beijing|prc|pboc|people'?s republic of china)\b"),
]

class NewsPageParser:
    def __init__(self, link_prefix: str, base_url: str):
        from html.parser import HTMLParser

        class _Parser(HTMLParser):
            def __init__(self, outer: "NewsPageParser"):
                super().__init__(convert_charrefs=True)
                self.outer = outer
                self.in_link = False
                self.href: str | None = None
                self.text_parts: list[str] = []

            def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
                if tag != "a":
                    return
                href = dict(attrs).get("href")
                if not isinstance(href, str) or not href:
                    return
                if self.outer.link_prefix not in href:
                    return
                self.in_link = True
                self.href = href
                self.text_parts = []

            def handle_data(self, data: str) -> None:
                if self.in_link:
                    self.text_parts.append(data)

            def handle_endtag(self, tag: str) -> None:
                if tag != "a" or not self.in_link:
                    return
                title = " ".join("".join(self.text_parts).split()).strip()
                href = self.href
                self.in_link = False
                self.href = None
                self.text_parts = []
                if not href or not title or title.lower() == "read article":
                    return
                absolute = urljoin(self.outer.base_url, href)
                self.outer.entries.append({
                    "id": absolute,
                    "link": absolute,
                    "title": title[:1200],
                })

        self.link_prefix = link_prefix
        self.base_url = base_url
        self.entries: list[dict[str, Any]] = []
        self._parser = _Parser(self)

    def feed(self, raw: bytes) -> list[dict[str, Any]]:
        text = raw.decode("utf-8", errors="replace")
        # HTMLParser(convert_charrefs=True) already decodes HTML entities;
        # calling html.unescape() beforehand corrupts markup and leaks raw < / >
        # into extracted headlines.
        self._parser.feed(text)
        self._parser.close()

        unique: dict[str, dict[str, Any]] = {}
        for entry in self.entries:
            unique[entry["link"]] = entry
        return list(unique.values())




def parse_pib_all_releases_entries(raw: bytes, base_url: str) -> list[dict[str, Any]]:
    """Extract dated Ministry of Mines releases from PIB's official All Releases page."""
    parsed_base = urlparse(str(base_url or "").strip())
    if (
        parsed_base.scheme != "https"
        or parsed_base.hostname not in {"pib.gov.in", "www.pib.gov.in"}
        or parsed_base.path.lower() != "/allrelease.aspx"
    ):
        return []

    from html.parser import HTMLParser

    class _PIBAllReleasesParser(HTMLParser):
        def __init__(self) -> None:
            super().__init__(convert_charrefs=True)
            self.in_heading = False
            self.heading_parts: list[str] = []
            self.active_mines_section = False
            self.in_anchor = False
            self.pending: dict[str, Any] | None = None
            self.items: list[dict[str, Any]] = []

        def _finish_pending(self) -> None:
            if not self.pending:
                return
            title = " ".join("".join(self.pending["title"]).split()).strip()
            tail = " ".join("".join(self.pending["tail"]).split()).strip()
            date_match = re.search(
                r"\bPosted\s+on\s*:\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b",
                tail,
                flags=re.IGNORECASE,
            )
            if title and date_match:
                raw_day = date_match.group(1).strip()
                parsed_day = None
                for date_format in ("%d %b %Y", "%d %B %Y"):
                    try:
                        parsed_day = datetime.strptime(raw_day, date_format).date()
                        break
                    except ValueError:
                        continue
                link = str(self.pending.get("link") or "")
                if parsed_day and link and not any(item["link"] == link for item in self.items):
                    self.items.append({
                        "id": link,
                        "link": link,
                        "title": title[:1200],
                        "published": parsed_day.isoformat(),
                    })
            self.pending = None
            self.in_anchor = False

        def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
            lower = tag.lower()
            if lower in {"h1", "h2", "h3", "h4", "h5", "h6"}:
                self._finish_pending()
                self.in_heading = True
                self.heading_parts = []
                return
            if lower != "a" or not self.active_mines_section:
                return
            self._finish_pending()
            href = dict(attrs).get("href")
            if not isinstance(href, str) or not href.strip():
                return
            link = urljoin(base_url, href.strip())
            parsed_link = urlparse(link)
            if (
                parsed_link.scheme != "https"
                or parsed_link.hostname not in {"pib.gov.in", "www.pib.gov.in"}
                or "pressrel" not in parsed_link.path.lower()
                or re.search(r"(?:^|&)PRID=\d+(?:&|$)", parsed_link.query, re.IGNORECASE) is None
            ):
                return
            self.pending = {"link": link, "title": [], "tail": []}
            self.in_anchor = True

        def handle_data(self, data: str) -> None:
            if self.in_heading:
                self.heading_parts.append(data)
            elif self.pending:
                target = "title" if self.in_anchor else "tail"
                self.pending[target].append(data)

        def handle_endtag(self, tag: str) -> None:
            lower = tag.lower()
            if lower == "a":
                self.in_anchor = False
            elif lower in {"h1", "h2", "h3", "h4", "h5", "h6"} and self.in_heading:
                heading = " ".join("".join(self.heading_parts).split()).strip().casefold()
                self.active_mines_section = heading == "ministry of mines"
                self.in_heading = False
                self.heading_parts = []

    parser = _PIBAllReleasesParser()
    parser.feed(raw.decode("utf-8", errors="replace"))
    parser.close()
    parser._finish_pending()
    return parser.items


DEFAULT_RSS_FEEDS: list[dict[str, Any]] = [
    {
        "source_id": "un_all_documents_rss",
        "name": "UN Documents All Documents RSS",
        "url": "https://docs.un.org/rss/allundocs.xml",
        "event_type": "GEOPOLITICS_UN_DOCUMENT",
        "fallback_url": "https://www.un.org/en/documents",
        "fallback_link_prefix": "/en/documents",
        "source_reliability": 98.0,
        "max_entry_age_hours": 168,
    },
    {
        "source_id": "un_human_rights_council_rss",
        "name": "UN Human Rights Council RSS",
        "url": "https://docs.un.org/rss/hrc.xml",
        "event_type": "GEOPOLITICS_HUMAN_RIGHTS",
        "fallback_url": "https://hrcportal.ohchr.org/hrc-sessions",
        "fallback_link_prefix": "/",
        "source_reliability": 98.0,
        "max_entry_age_hours": 168,
    },
    {
        "source_id": "un_geneva_press_rss",
        "name": "UN Geneva Press Releases RSS",
        "url": "https://www.ungeneva.org/news-media/press-releases-list/rss.xml",
        "event_type": "GEOPOLITICS_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 48,
    },
    {
        "source_id": "un_security_council_docs_rss",
        "name": "UN Security Council Documents RSS",
        "url": "https://docs.un.org/rss/scdocs.xml",
        "event_type": "GEOPOLITICS_SECURITY_DOCUMENT",
        "fallback_url": "https://main.un.org/securitycouncil/en/content/resolutions-0",
        "fallback_link_prefix": "/securitycouncil/en/content/",
        "source_reliability": 98.0,
        "max_entry_age_hours": 168,
    },
    {
        "source_id": "eu_council_press_rss",
        "name": "Council of the EU Press Releases RSS",
        "url": "https://www.consilium.europa.eu/en/rss/pressreleases.ashx",
        "event_type": "GEOPOLITICS_EU_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        # RSS permalink dates are native day-only values; D1 separately
        # enforces its stricter 72-hour admission window.
        "max_entry_age_hours": 96,
        "timeout_seconds": 35,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
        # Official Council RSS directory exposes this canonical alternate feed.
        "alternate_feed_url": "https://www.consilium.europa.eu/en/about-site/rss/rss-press-releases/",
        # Only first-party page discovery; HTML fallback never invents
        # publisher-native publication timestamps.
        "fallback_url": "https://www.consilium.europa.eu/en/press/press-releases/",
        "fallback_link_prefix": "/en/press/press-releases/",
    },
    {
        "source_id": "ecb_press_rss",
        "name": "ECB Press Releases RSS",
        "url": "https://www.ecb.europa.eu/rss/press.html",
        "event_type": "MACRO_ECB_RELEASE",
        "source_reliability": 98.0,
        "max_entry_age_hours": 72,
    },
    {
        "source_id": "ecb_market_information_rss",
        "name": "ECB Market Information Dissemination RSS",
        "url": "https://mid.ecb.europa.eu/rss/mid.xml",
        "event_type": "MACRO_MARKET_INFORMATION",
        "source_reliability": 98.0,
        "max_entry_age_hours": 168,
    },
    {
        "source_id": "un_geneva_meeting_summaries_rss",
        "name": "UN Geneva Meeting Summaries RSS",
        "url": "https://www.ungeneva.org/news-media/meeting-summaries-list/rss.xml",
        "event_type": "GEOPOLITICS_OFFICIAL_MEETING",
        "source_reliability": 95.0,
        "max_entry_age_hours": 168,
    },

    {
        "source_id": "aljazeera_rss",
        "name": "Al Jazeera RSS",
        "url": "https://www.aljazeera.com/xml/rss/all.xml",
        "event_type": "GEOPOLITICS_BREAKING",
        "source_reliability": 70.0,
        "priority_keywords": [
            "china",
            "chinese",
            "beijing",
            "taiwan",
            "south china sea",
            "philippines",
        ],
        "priority_max_items": 5,
    },
    {
        "source_id": "bbc_world_rss",
        "name": "BBC News World RSS",
        "url": "https://feeds.bbci.co.uk/news/world/rss.xml",
        "event_type": "GEOPOLITICS_BREAKING",
        "source_reliability": 85.0,
        "priority_keywords": [
            "china",
            "chinese",
            "beijing",
            "taiwan",
            "south china sea",
            "philippines",
        ],
        "priority_max_items": 5,
    },
    {
        "source_id": "xinhua_english_china_rss",
        "name": "Xinhua English China Index",
        "url": "https://english.news.cn/china/index.htm",
        "fallback_url": "https://english.news.cn/china/index.htm",
        "fallback_link_prefix": "/",
        "event_type": "GEOPOLITICS_BREAKING",
        "source_reliability": 90.0,
        "country_iso3": "CHN",
        # Index supplies native day-only dates; this 96h collection window
        # accounts for day precision. D1 still applies its stricter 72h gate.
        "max_entry_age_hours": 96,
        "priority_keywords": [
            "china",
            "chinese",
            "beijing",
            "taiwan",
            "south china sea",
            "philippines",
            "trump",
            "xi",
            "sanctions",
            "tariff",
            "trade",
            "export",
            "imports",
            "military",
            "missile",
            "drone",
            "semiconductor",
            "chip",
            "rare earth",
            "critical mineral",
        ],
        "priority_max_items": 10,
        "fallback_url": "https://english.news.cn/china/index.htm",
        "fallback_link_prefix": "/2026",
    },
    {
        "source_id": "scmp_china_rss",
        "name": "South China Morning Post China RSS",
        "url": "https://www.scmp.com/rss/4/feed",
        "event_type": "GEOPOLITICS_BREAKING",
        "source_reliability": 80.0,
        "country_iso3": "CHN",
        "priority_keywords": [
            "china",
            "chinese",
            "beijing",
            "taiwan",
            "south china sea",
            "united states",
            "trump",
            "xi",
        ],
        "priority_max_items": 10,
    },
    {
        "source_id": "federal_reserve_press_rss",
        "name": "Federal Reserve Press Releases",
        "url": "https://www.federalreserve.gov/feeds/press_all.xml",
        "event_type": "MACRO_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "country_iso3": "USA",
        "fallback_url": "https://www.federalreserve.gov/newsevents/pressreleases/2026-press.htm",
        "fallback_link_prefix": "/newsevents/pressreleases/",
    },
    {
        "source_id": "forexlive_rss",
        "name": "ForexLive RSS",
        "url": "https://www.forexlive.com/feed/news",
        "event_type": "MACRO_BREAKING",
        "source_reliability": 65.0,
        "priority_keywords": [
            "china",
            "chinese",
            "beijing",
            "taiwan",
            "south china sea",
            "philippines",
        ],
        "priority_max_items": 5,
    },
    {
        "source_id": "bis_rss_media_releases",
        "name": "BIS Media Releases RSS",
        "url": "https://www.bis.org/doclist/all_pressrels.rss",
        # Same first-party RSS with BIS's public media release filter. Keep
        # publisher-native clock and article ID; never use a third-party RSS
        # proxy to bypass server denial.
        "alternate_feed_url": "https://www.bis.org/doclist/all_pressrels.rss?from=&till=&objid=pressrels&page=&paging_length=20&sort_list=date_desc&theme=simpledate_source&ml=false&mlurl=&emptylisttext=",
        "fallback_url": "https://www.bis.org/media/news",
        "fallback_link_prefix": "/media-releases/",
        "event_type": "MACRO_BIS_RELEASE",
        "source_reliability": 98.0,
        "max_entry_age_hours": 168,
        "timeout_seconds": 8,
        "retry_attempts": 2,
        "retry_backoff_seconds": 1.0,
    },
    {
        "source_id": "bis_rss_central_banker_speeches",
        "name": "BIS Central Bankers Speeches RSS",
        "url": "https://www.bis.org/doclist/cbspeeches.rss",
        "event_type": "MACRO_BIS_SPEECH",
        "source_reliability": 95.0,
        "max_entry_age_hours": 168,
    },
    {
        "source_id": "nrcan_news_atom",
        "name": "Natural Resources Canada News Releases Atom",
        "url": "https://api.io.canada.ca/io-server/gc/news/en/v2?dept=naturalresourcescanada&sort=publishedDate&orderBy=desc&publishedDate%3E=2021-07-23&pick=50&format=json&atomtitle=Natural%20Resources%20Canada",
        "event_type": "CRITICAL_MINERALS_GOVERNMENT_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 168,
        "priority_keywords": [
            "critical mineral",
            "critical minerals",
            "lithium",
            "cobalt",
            "nickel",
            "graphite",
            "rare earth",
            "rare-earth",
            "copper",
            "mining",
            "minerals",
            "mineral"
        ],
        "priority_max_items": 10,
    },
    {
        # Independent DOE first-party feed. Keep its issuer separate from
        # USGS; an alternative cannot impersonate the inaccessible source.
        "source_id": "doe_critical_materials_rss",
        "name": "US DOE Critical Materials RSS",
        "url": "https://www.energy.gov/rss/energygov/2193718",
        "event_type": "CRITICAL_MINERALS_GOVERNMENT_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 168,
        "timeout_seconds": 25,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
    },
    {
        # Discovery of publisher metadata only. MINING.com third-party
        # articles are NOT commercially licensed by RSS availability.
        "source_id": "mining_com_critical_minerals_rss",
        "name": "MINING.com industry RSS (minerals-filtered)",
        "url": "https://www.mining.com/feed/",
        "event_type": "CRITICAL_MINERALS_INDUSTRY_REPORT",
        "source_reliability": 65.0,
        "max_entry_age_hours": 72,
        # Four bounded attempts total. HTTP 403 remains a genuine access
        # restriction: fetch_feed_sync must not evade a publisher's denial.
        "timeout_seconds": 8,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
        # Same-publisher USA feed is a bounded, explicitly regional recovery path.
        "alternate_feed_url": "https://www.mining.com/region/usa/feed/",
        "alternate_country_iso3": "USA",
        "ingest_enabled": False,
        "access_status": "PUBLISHER_HTTP_403",
        "access_reason": "Global and same-publisher USA RSS both returned HTTP 403 from the production CI runner; publisher allowlisting is required.",
    },
    {
        # Independent specialist mining publisher. Private metadata discovery
        # only; its RSS availability does not establish commercial reuse rights.
        "source_id": "mining_technology_critical_minerals_rss",
        "name": "Mining Technology Global Mining News",
        "url": "https://www.mining-technology.com/feed/",
        "event_type": "CRITICAL_MINERALS_INDUSTRY_REPORT",
        "source_reliability": 68.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 20,
        "retry_attempts": 2,
        "retry_backoff_seconds": 2,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "critical material",
            "strategic mineral", "rare earth", "lithium", "cobalt", "nickel",
            "graphite", "copper", "tungsten", "gallium", "germanium",
            "tin", "tantalum", "mineral processing", "mineral exploration",
            "battery metal", "mine development", "mining",
        ],
        "priority_keywords": [
            "critical mineral", "rare earth", "lithium", "cobalt", "nickel",
            "graphite", "copper", "tungsten", "gallium", "germanium",
        ],
        "priority_max_items": 10,
    },
    {
        # Independent global mining publisher. Native RSS pubDate is required;
        # publication-country is not inferred from publisher geography.
        "source_id": "mining_journal_critical_minerals_rss",
        "name": "Mining Journal Global News",
        "url": "https://www.mining-journal.com/feeds/rss/most-popular",
        "event_type": "CRITICAL_MINERALS_INDUSTRY_REPORT",
        "source_reliability": 70.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 20,
        "retry_attempts": 2,
        "retry_backoff_seconds": 2,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "critical material",
            "strategic mineral", "rare earth", "lithium", "cobalt", "nickel",
            "graphite", "copper", "tungsten", "gallium", "germanium",
            "tin", "tantalum", "mineral processing", "mineral exploration",
            "battery metal", "mine development", "mining",
        ],
        "priority_keywords": [
            "critical mineral", "rare earth", "lithium", "cobalt", "nickel",
            "graphite", "copper", "tungsten", "gallium", "germanium",
        ],
        "priority_max_items": 10,
    },
    {
        "source_id": "usgs_minerals_news_rss",
        "name": "USGS Minerals News RSS",
        "url": "https://www.usgs.gov/news/minerals/feed",
        "event_type": "CRITICAL_MINERALS_BREAKING",
        "source_reliability": 90.0,
        "timeout_seconds": 25,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
        "fallback_url": "https://www.usgs.gov/programs/mineral-resources-program/news",
        "fallback_link_prefix": "/programs/mineral-resources-program/news/",
    },
    {
        # UK Crown-copyright official releases, normally reusable under OGL v3
        # with attribution. This is NOT a Telegram channel or Telegram grant.
        "source_id": "uk_fcdo_ogl_official_atom",
        "name": "UK FCDO Official Activity (OGL)",
        "url": "https://www.gov.uk/government/organisations/foreign-commonwealth-development-office.atom",
        "event_type": "GEOPOLITICS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "security council", "sanction", "sanctions", "ceasefire", "conflict",
            "diplomatic", "treaty", "military", "foreign minister",
            "international law", "ambassador", "invasion", "ukraine",
            "russia", "iran", "taiwan", "gaza", "united nations",
            "middle east", "peace talks", "border dispute",
        ],
    },
    {
        # UK OGL official economic-policy releases, NOT Telegram content.
        "source_id": "uk_hmt_ogl_official_atom",
        "name": "UK HM Treasury Official Activity (OGL)",
        "url": "https://www.gov.uk/government/organisations/hm-treasury.atom",
        "event_type": "MACRO_UK_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "inflation", "interest rate", "monetary policy", "economic",
            "fiscal", "budget", "government bond", "gilts",
            "public debt", "exchange rate", "currency", "tax policy",
            "financial stability", "international reserves", "gdp",
            "trade deficit", "treasury bond",
        ],
    },
    {
        # Critical-mineral announcements may be infrequent; never redate old posts.
        "source_id": "uk_dbt_ogl_minerals_atom",
        "name": "UK Department for Business and Trade (Minerals-filtered OGL)",
        "url": "https://www.gov.uk/government/organisations/department-for-business-and-trade.atom",
        "event_type": "CRITICAL_MINERALS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "critical raw material",
            "critical raw materials", "rare earth", "rare earths",
            "lithium", "cobalt", "nickel", "graphite", "tungsten",
            "gallium", "germanium", "mining", "mineral supply",
            "magnet supply", "battery material",
        ],
    },
    {
        "source_id": "uk_desnz_ogl_minerals_atom",
        "name": "UK Energy Security & Net Zero (Minerals-filtered OGL)",
        "url": "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero.atom",
        "event_type": "CRITICAL_MINERALS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "critical raw material",
            "critical raw materials", "rare earth", "rare earths",
            "lithium", "cobalt", "nickel", "graphite", "tungsten",
            "gallium", "germanium", "mining", "mineral supply",
            "magnet supply", "battery material",
        ],
    },
    {
        # Official Geological Survey of India attached-office channel.
        # Public video metadata only: no video, transcript or description bodies.
        "source_id": "india_gsi_official_minerals_youtube_atom",
        "name": "India Geological Survey Official Updates (metadata only)",
        "url": "https://www.youtube.com/feeds/videos.xml?channel_id=UCoFiGeQoYPP-mJzRPgAwsfw",
        "event_type": "CRITICAL_MINERALS_INDIA_OFFICIAL_RELEASE",
        "country_iso3": "IND",
        "source_reliability": 88.0,
        "max_entry_age_hours": 168,
        "timeout_seconds": 20,
        "retry_attempts": 2,
        "retry_backoff_seconds": 2,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "rare earth", "rare-earth",
            "lithium", "cobalt", "nickel", "graphite", "tungsten",
            "mineral exploration", "mineral resource", "mineral discovery",
            "geological survey", "mineral potential",
        ],
        "priority_keywords": [
            "critical mineral", "rare earth", "lithium", "cobalt", "nickel",
            "graphite", "tungsten", "mineral exploration",
        ],
        "priority_max_items": 10,
    },
    {
        # India PIB original government press releases. Its published
        # copyright policy permits reproduction without prior approval, with
        # attribution and third-party exceptions. This is NOT Telegram data.
        "source_id": "india_pib_licensed_minerals_rss",
        "name": "India PIB Official Critical Minerals Releases (free-reuse)",
        "url": "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1",
        "event_type": "CRITICAL_MINERALS_INDIA_OFFICIAL_RELEASE",
        "country_iso3": "IND",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "retry_backoff_seconds": 1,
        "required_title_keywords": [
            "critical mineral", "critical minerals", "strategic minerals",
            "rare earth", "rare earths", "lithium", "cobalt", "nickel",
            "graphite", "gallium", "germanium", "mineral export",
            "mineral supply", "national critical mineral mission",
            "rare earth elements",
        ],
        "priority_keywords": [
            "critical mineral", "strategic mineral", "rare earth",
            "lithium", "cobalt", "nickel", "graphite", "gallium",
        ],
        "priority_max_items": 10,
        "alternate_feed_url": "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3",
        "ingest_enabled": False,
        "access_status": "PUBLISHER_HTTP_403",
        "access_reason": "PIB primary RSS, official regional RSS and official All Releases fallback all returned HTTP 403 from the production CI runner; publisher allowlisting is required.",
        "fallback_url": "https://www.pib.gov.in/AllRelease.aspx?lang=1&reg=1",
        "fallback_link_prefix": "/PressReleseDetailm.aspx",
    },
    {
        "source_id": "uk_mod_ogl_security_atom",
        "name": "UK Ministry of Defence Security Releases (OGL)",
        "url": "https://www.gov.uk/government/organisations/ministry-of-defence.atom",
        "event_type": "GEOPOLITICS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "ukraine",
            "russia",
            "military",
            "missile",
            "defence agreement",
            "defense agreement",
            "airstrike",
            "armed forces",
            "warship",
            "security pact",
            "troops",
            "border conflict",
            "peacekeeping",
            "nato",
            "allied forces",
            "sanctions"
        ]
    },
    {
        "source_id": "uk_cabinet_ogl_security_atom",
        "name": "UK Cabinet Office Security & International Affairs (OGL)",
        "url": "https://www.gov.uk/government/organisations/cabinet-office.atom",
        "event_type": "GEOPOLITICS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "national security",
            "international security",
            "cyber attack",
            "cyberattack",
            "sanctions",
            "foreign interference",
            "international relations",
            "hostile state",
            "intelligence threat",
            "geopolitical",
            "security strategy",
            "military",
            "diplomatic",
            "state threat"
        ]
    },
    {
        "source_id": "uk_obr_ogl_macro_atom",
        "name": "UK Office for Budget Responsibility Forecasts (OGL)",
        "url": "https://www.gov.uk/government/organisations/office-for-budget-responsibility.atom",
        "event_type": "MACRO_UK_OFFICIAL_RELEASE",
        "source_reliability": 95,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "economic forecast",
            "fiscal outlook",
            "fiscal risks",
            "public finances",
            "public debt",
            "gdp",
            "inflation",
            "budget",
            "borrowing",
            "deficit",
            "tax receipts",
            "national debt",
            "interest rate",
            "economic growth"
        ]
    },
    {
        "source_id": "uk_bist_ogl_minerals_atom",
        "name": "UK Business Innovation Science and Trade Critical Minerals (OGL)",
        "url": "https://www.gov.uk/government/organisations/department-for-business-innovation-science-and-trade.atom",
        "event_type": "CRITICAL_MINERALS_UK_OFFICIAL_RELEASE",
        "source_reliability": 95,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "required_title_keywords": [
            "critical mineral",
            "critical minerals",
            "critical raw material",
            "critical raw materials",
            "rare earth",
            "rare earths",
            "lithium",
            "cobalt",
            "nickel",
            "graphite",
            "tungsten",
            "gallium",
            "germanium",
            "mining",
            "mineral supply",
            "magnet supply",
            "battery material",
            "mineral processing"
        ]
    },
    {
        "source_id": "un_hq_official_press_rss",
        "name": "United Nations Headquarters Official Press RSS",
        "url": "https://press.un.org/en/rss.xml",
        "event_type": "GEOPOLITICS_UN_OFFICIAL_PRESS",
        "source_reliability": 96,
        "max_entry_age_hours": 72,
        "timeout_seconds": 18,
        "retry_attempts": 2,
        "required_title_keywords": [
            "security council",
            "sanctions",
            "armed conflict",
            "peacekeeping",
            "ceasefire",
            "military",
            "disarmament",
            "border",
            "refugees",
            "humanitarian crisis",
            "peace process",
            "international law",
            "security situation",
            "middle east",
            "nuclear proliferation",
            "foreign affairs",
            "invasion",
            "diplomatic",
            "political mission",
            "international security"
        ]
    },
    {
        "source_id": "wto_global_trade_rss",
        "name": "WTO Official Global Trade News RSS",
        "url": "https://www.wto.org/library/rss/latest_news_e.xml",
        "event_type": "MACRO_GLOBAL_OFFICIAL_TRADE",
        "source_reliability": 96,
        "max_entry_age_hours": 168,
        "timeout_seconds": 20,
        "retry_attempts": 2,
        "required_title_keywords": [
            "trade",
            "tariff",
            "export",
            "import",
            "goods",
            "services trade",
            "customs",
            "world trade",
            "trade policy",
            "market access",
            "dispute",
            "trade finance",
            "international commerce",
            "trade growth",
            "supply chains"
        ]
    },
]


def parse_rss_feeds() -> list[dict[str, Any]]:
    raw = os.environ.get("BREAKING_RSS_FEEDS_JSON", "").strip()
    if not raw:
        return DEFAULT_RSS_FEEDS

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise RuntimeError("BREAKING_RSS_FEEDS_JSON must be valid JSON") from exc

    if not isinstance(parsed, list):
        raise RuntimeError("BREAKING_RSS_FEEDS_JSON must be a JSON array")

    feeds: list[dict[str, Any]] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        source_id = str(item.get("source_id", "")).strip()
        name = str(item.get("name", source_id)).strip()
        url = str(item.get("url", "")).strip()
        event_type = str(item.get("event_type", "BREAKING_NEWS")).strip()
        if not source_id or not url:
            continue
        feed = {
            "source_id": source_id,
            "name": name[:300],
            "url": url,
            "event_type": event_type[:200],
            "source_reliability": max(
                0.0,
                min(100.0, float(item.get("source_reliability", 50.0))),
            ),
        }

        timeout_seconds = item.get("timeout_seconds")
        priority_keywords = item.get("priority_keywords")
        if isinstance(priority_keywords, list):
            feed["priority_keywords"] = [
                str(value).strip()
                for value in priority_keywords
                if str(value).strip()
            ][:30]

        priority_max_items = item.get("priority_max_items")
        if priority_max_items is not None:
            feed["priority_max_items"] = max(
                0,
                min(10, int(priority_max_items)),
            )

        max_entry_age_hours = item.get("max_entry_age_hours")
        if max_entry_age_hours is not None:
            feed["max_entry_age_hours"] = max(
                1,
                min(168, float(max_entry_age_hours)),
            )

        fallback_url = item.get("fallback_url")
        if isinstance(fallback_url, str) and fallback_url.strip():
            feed["fallback_url"] = fallback_url.strip()[:1000]

        fallback_link_prefix = item.get("fallback_link_prefix")
        if isinstance(fallback_link_prefix, str) and fallback_link_prefix.strip():
            feed["fallback_link_prefix"] = fallback_link_prefix.strip()[:300]

        if timeout_seconds is not None:
            feed["timeout_seconds"] = max(
                10,
                min(90, int(timeout_seconds)),
            )

        retry_attempts = item.get("retry_attempts")
        if retry_attempts is not None:
            feed["retry_attempts"] = max(
                2,
                min(5, int(retry_attempts)),
            )

        retry_backoff_seconds = item.get("retry_backoff_seconds")
        if retry_backoff_seconds is not None:
            feed["retry_backoff_seconds"] = max(
                0.0,
                min(10.0, float(retry_backoff_seconds)),
            )
        country_iso3 = str(item.get("country_iso3", "")).strip().upper()
        if len(country_iso3) == 3:
            feed["country_iso3"] = country_iso3
        feeds.append(feed)

    return feeds


RSS_FEEDS = parse_rss_feeds()

MAX_TELEGRAM_BODY_CHARS = max(
    500,
    min(
        12000,
        int(os.environ.get("TELEGRAM_MAX_BODY_CHARS", "6000")),
    ),
)


def headline_from_text(text: str) -> str:
    for line in text.splitlines():
        cleaned = " ".join(line.split()).strip()
        if cleaned:
            return cleaned[:1200]
    return "Breaking flash"


def channel_key(entity: Any) -> str:
    username = getattr(entity, "username", None)
    if isinstance(username, str) and username.strip():
        return username.lstrip("@").lower()
    return str(getattr(entity, "id", "unknown"))


def channel_label(entity: Any) -> str:
    title = getattr(entity, "title", None)
    username = getattr(entity, "username", None)
    if isinstance(title, str) and title.strip():
        return title.strip()[:300]
    if isinstance(username, str) and username.strip():
        return f"@{username.lstrip('@')}"[:300]
    return str(getattr(entity, "id", "unknown"))[:300]


def telegram_source_url(entity: Any, message_id: int) -> str | None:
    username = getattr(entity, "username", None)
    if isinstance(username, str) and username.strip():
        return f"https://t.me/{username.lstrip('@')}/{message_id}"
    return None


def refresh_oidc_token_sync() -> bool:
    global OIDC_TOKEN

    request_url = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL", "").strip()
    request_token = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "").strip()
    if not request_url or not request_token:
        return False

    separator = "&" if "?" in request_url else "?"
    token_request = urllib.request.Request(
        f"{request_url}{separator}{urlencode({'audience': 'https://geomacro.live/actions/live-flash-rss'})}",
        headers={
            "Accept": "application/json",
            "Authorization": f"bearer {request_token}",
        },
        method="GET",
    )

    try:
        with urllib.request.urlopen(token_request, timeout=15) as response:
            body = response.read().decode("utf-8", errors="replace")
            payload = json.loads(body)
    except urllib.error.HTTPError:
        return False
    except (
        TimeoutError,
        socket.timeout,
        urllib.error.URLError,
        http.client.IncompleteRead,
        ConnectionError,
        ConnectionResetError,
        ConnectionAbortedError,
        BrokenPipeError,
    ):
        return False

    token = str(payload.get("value", "")).strip()
    if not token:
        return False

    OIDC_TOKEN = token
    return True


def post_json_sync(payload: dict[str, Any]) -> dict[str, Any]:
    def send_request() -> dict[str, Any]:
        request = urllib.request.Request(
            INGEST_URL,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
            method="POST",
        )

        if INGEST_TOKEN:
            request.add_header("x-geomacro-flash-token", INGEST_TOKEN)
        if OIDC_TOKEN:
            request.add_header("x-geomacro-github-oidc-token", OIDC_TOKEN)
            request.add_header("Authorization", f"Bearer {OIDC_TOKEN}")

        with urllib.request.urlopen(request, timeout=15) as response:
            body = response.read().decode("utf-8", errors="replace")
            return json.loads(body)

    try:
        return send_request()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        if exc.code == 401 and refresh_oidc_token_sync():
            try:
                return send_request()
            except urllib.error.HTTPError as retry_exc:
                retry_detail = retry_exc.read().decode("utf-8", errors="replace")
                raise RuntimeError(
                    f"Geomacro flash ingest HTTP {retry_exc.code}: {retry_detail[:1000]}"
                ) from retry_exc
        raise RuntimeError(
            f"Geomacro flash ingest HTTP {exc.code}: {detail[:1000]}"
        ) from exc


def fetch_web_page_sync(
    url: str,
    timeout_seconds: int = 30,
    retry_attempts: int = 1,
    retry_backoff_seconds: float = 2.0,
) -> tuple[int, bytes]:
    headers = {
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "User-Agent": USER_AGENT,
    }
    last_error: Exception | None = None

    for attempt in range(retry_attempts + 1):
        request = urllib.request.Request(url, headers=headers, method="GET")
        try:
            with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
                return int(response.status), response.read()
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            if 500 <= exc.code < 600 and attempt < retry_attempts:
                last_error = exc
            else:
                raise RuntimeError(f"Web page HTTP {exc.code}: {detail[:500]}") from exc
        except (
            TimeoutError,
            socket.timeout,
            urllib.error.URLError,
            http.client.IncompleteRead,
            ConnectionError,
            ConnectionResetError,
            ConnectionAbortedError,
            BrokenPipeError,
        ) as exc:
            last_error = exc

        if attempt < retry_attempts:
            time.sleep(retry_backoff_seconds * (attempt + 1))

    raise RuntimeError(
        f"Web page read failed after {retry_attempts + 1} attempts: {last_error}"
    ) from last_error


def fetch_feed_sync(
    url: str,
    etag: str | None,
    modified: str | None,
    timeout_seconds: int = 20,
    retry_attempts: int = 2,
    retry_backoff_seconds: float = 1.0,
) -> tuple[int, bytes, str | None, str | None]:
    headers = {
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
        "User-Agent": USER_AGENT,
    }
    if etag:
        headers["If-None-Match"] = etag
    if modified:
        headers["If-Modified-Since"] = modified

    last_error: Exception | None = None

    for attempt in range(retry_attempts + 1):
        request = urllib.request.Request(url, headers=headers, method="GET")
        try:
            with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
                return (
                    int(response.status),
                    response.read(),
                    response.headers.get("ETag"),
                    response.headers.get("Last-Modified"),
                )
        except urllib.error.HTTPError as exc:
            if exc.code == 304:
                return 304, b"", etag, modified
            detail = exc.read().decode("utf-8", errors="replace")
            if 500 <= exc.code < 600 and attempt < retry_attempts:
                last_error = exc
            else:
                raise RuntimeError(f"Feed HTTP {exc.code}: {detail[:500]}") from exc
        except (
            TimeoutError,
            socket.timeout,
            urllib.error.URLError,
            http.client.IncompleteRead,
            ConnectionError,
            ConnectionResetError,
            ConnectionAbortedError,
            BrokenPipeError,
        ) as exc:
            last_error = exc

        if attempt < retry_attempts:
            time.sleep(retry_backoff_seconds * (attempt + 1))

    raise RuntimeError(
        f"Feed read failed after {retry_attempts + 1} attempts: {last_error}"
    ) from last_error




def _fetch_govuk_content_json_sync(api_url: str, timeout_seconds: int = 8) -> dict[str, Any]:
    req = urllib.request.Request(
        api_url,
        headers={
            "User-Agent": "GeoMacroResearch/1.0 (+https://geomacro.live)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


def enrich_govuk_atom_first_published_at(
    entries: list[dict[str, Any]],
    feed_url: str,
    fetcher: Any = _fetch_govuk_content_json_sync,
    max_lookups: int = 10,
) -> int:
    """Populate genuine native first_published_at on GOV.UK OGL Atom entries.

    GOV.UK Atom feeds emit <updated> without <published>. Never substitute
    public_updated_at or <updated>; only accept the official Content API's
    first_published_at field, and fail closed on any error.
    """
    parsed_feed = urlparse(str(feed_url or "").strip())
    if (
        parsed_feed.scheme != "https"
        or parsed_feed.hostname != "www.gov.uk"
        or not parsed_feed.path.endswith(".atom")
    ):
        return 0

    enriched = 0
    lookups = 0
    for entry in entries:
        if lookups >= max_lookups:
            break
        if any(
            isinstance(entry.get(k), str) and entry.get(k).strip()
            for k in ("published", "pubDate", "pubdate", "dc:date")
        ):
            continue
        link = str(entry.get("link") or "").strip()
        parsed_link = urlparse(link)
        if (
            parsed_link.scheme != "https"
            or parsed_link.hostname != "www.gov.uk"
            or not parsed_link.path.startswith("/government/")
        ):
            continue
        lookups += 1
        api_url = f"https://www.gov.uk/api/content{parsed_link.path}"
        try:
            payload = fetcher(api_url)
        except Exception:
            continue
        if not isinstance(payload, dict):
            continue
        first_pub = payload.get("first_published_at")
        if isinstance(first_pub, str) and first_pub.strip():
            raw_ts = first_pub.strip()
            try:
                parsed_dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
                if parsed_dt.tzinfo is None:
                    continue
                utc_dt = parsed_dt.astimezone(timezone.utc)
            except ValueError:
                continue
            entry["published"] = utc_dt.isoformat()
            entry["published_parsed"] = utc_dt.utctimetuple()
            enriched += 1
    return enriched


class LenientFeedParser:
    """Recover basic RSS/Atom entries when the XML is malformed but readable."""

    FIELD_TAGS = {
        "title",
        "link",
        "id",
        "guid",
        "pubdate",
        "published",
        "updated",
        "created",
        "summary",
        "description",
        "content:encoded",
        "dc:date",
    }

    ENTRY_TAGS = {"item", "entry"}

    def __init__(self, base_url: str):
        from html.parser import HTMLParser

        self.base_url = base_url
        self.entries: list[dict[str, Any]] = []
        self.current: dict[str, Any] | None = None
        self.field: str | None = None
        self.field_parts: list[str] = []

        outer = self

        class Parser(HTMLParser):
            def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
                name = tag.lower()
                if name in outer.ENTRY_TAGS:
                    outer.current = {}
                    outer.field = None
                    outer.field_parts = []
                    return
                if outer.current is None or name not in outer.FIELD_TAGS:
                    return

                outer.field = name
                outer.field_parts = []
                attributes = dict(attrs)
                if name == "link":
                    href = attributes.get("href")
                    if isinstance(href, str) and href.strip():
                        outer.current["link"] = urljoin(
                            outer.base_url,
                            href.strip(),
                        )

            def handle_startendtag(
                self,
                tag: str,
                attrs: list[tuple[str, str | None]],
            ) -> None:
                self.handle_starttag(tag, attrs)
                self.handle_endtag(tag)

            def handle_data(self, data: str) -> None:
                if outer.current is not None and outer.field is not None:
                    outer.field_parts.append(data)

            def handle_entityref(self, name: str) -> None:
                if outer.current is not None and outer.field is not None:
                    outer.field_parts.append(f"&{name};")

            def handle_charref(self, name: str) -> None:
                if outer.current is not None and outer.field is not None:
                    outer.field_parts.append(f"&#{name};")

            def handle_endtag(self, tag: str) -> None:
                name = tag.lower()
                if outer.current is None:
                    return

                if outer.field == name:
                    value = " ".join("".join(outer.field_parts).split()).strip()
                    if value:
                        outer.current[name] = value[:4000]
                    outer.field = None
                    outer.field_parts = []
                    return

                if name not in outer.ENTRY_TAGS:
                    return

                current = outer.current
                outer.current = None
                outer.field = None
                outer.field_parts = []

                title = str(current.get("title", "")).strip()
                identity = str(
                    current.get("id")
                    or current.get("guid")
                    or current.get("link")
                    or "",
                ).strip()
                link = str(current.get("link", "")).strip()
                if not title or not identity:
                    return

                if link:
                    current["link"] = urljoin(outer.base_url, link)
                current["id"] = identity
                outer.entries.append(current)

        self._parser = Parser()

    def parse(self, raw: bytes) -> list[dict[str, Any]]:
        from html import unescape

        text = raw.decode("utf-8", errors="replace")
        self._parser.feed(unescape(text))
        self._parser.close()

        unique: dict[str, dict[str, Any]] = {}
        for entry in self.entries:
            identity = feed_entry_identity(entry, "__lenient__")
            unique[identity] = entry
        return list(unique.values())


def parse_official_canada_json_feed(raw: bytes) -> list[dict[str, Any]]:
    """Map Canada News API JSON records without inventing publication clocks."""
    try:
        document = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return []
    feed = document.get("feed") if isinstance(document, dict) else None
    json_entries = feed.get("entry") if isinstance(feed, dict) else None
    if not isinstance(json_entries, list):
        return []

    normalized: list[dict[str, Any]] = []
    for item in json_entries:
        if not isinstance(item, dict):
            continue
        title = item.get("title")
        published = item.get("publishedDate")
        link = item.get("link")
        if not all(isinstance(value, str) and value.strip()
                   for value in (title, published, link)):
            continue
        published_text = published.strip()
        moment = None
        if re.fullmatch(r"20\d{2}-\d{2}-\d{2}", published_text):
            try:
                datetime.strptime(published_text, "%Y-%m-%d")
            except ValueError:
                continue
        else:
            try:
                moment = datetime.fromisoformat(published_text.replace("Z", "+00:00"))
            except ValueError:
                continue
            if moment.tzinfo is None:
                continue
        entry: dict[str, Any] = {
            "title": title.strip(),
            "published": published_text,
            "link": link.strip(),
            "id": link.strip(),
        }
        if moment is not None:
            entry["published_parsed"] = moment.astimezone(timezone.utc).utctimetuple()
        teaser = item.get("teaser")
        if isinstance(teaser, str) and teaser.strip():
            entry["summary"] = teaser.strip()
        normalized.append(entry)
    return normalized




def enrich_eu_council_url_day(entries: list[Any]) -> int:
    """Populate day-only published date from official EU Council release URLs.

    The Council RSS omits pubDate/dc:date and article pages return HTTP 403 to
    automated requests. Strictly extracts YYYY-MM-DD from the publisher's own
    /en/press/press-releases/YYYY/MM/DD/ path without inventing any clock/hour.
    """
    pattern = re.compile(
        r"^https://www\.consilium\.europa\.eu/en/press/press-releases/(\d{4})/(\d{2})/(\d{2})/"
    )
    enriched = 0
    for entry in entries:
        if entry.get("published_parsed"):
            continue
        if isinstance(entry.get("published"), str) and entry.get("published", "").strip():
            continue
        link = str(entry.get("link", "")).strip()
        match = pattern.match(link)
        if not match:
            continue
        day = f"{match.group(1)}-{match.group(2)}-{match.group(3)}"
        try:
            datetime.strptime(day, "%Y-%m-%d")
        except ValueError:
            continue
        entry["published"] = day
        enriched += 1
    return enriched


def parse_xinhua_china_index_entries(raw: bytes, base_url: str) -> list[dict[str, Any]]:
    """Parse current Xinhua English China index page using day precision only.

    Xinhua omits timezone offsets on its displayed HH:MM:SS clock, so only the
    YYYY-MM-DD publication day is preserved (no invented timezone/instant).
    """
    text = raw.decode("utf-8", errors="replace")
    pattern = re.compile(
        r'<a[^>]+href="([^"]*?/(\d{8})/[^"]+/c\.html)"[^>]*>(.*?)</a>\s*<span[^>]+class="time"[^>]*>\s*(\d{4}-\d{2}-\d{2})',
        re.IGNORECASE | re.DOTALL,
    )
    items: list[dict[str, Any]] = []
    seen: set[str] = set()
    for match in pattern.finditer(text):
        href = match.group(1).strip()
        title = " ".join(re.sub(r"<[^>]+>", " ", match.group(3)).split())
        day = match.group(4).strip()
        try:
            datetime.strptime(day, "%Y-%m-%d")
        except ValueError:
            continue
        full_url = urljoin(base_url, href)
        if not title or full_url in seen or not full_url.startswith("https://english.news.cn/"):
            continue
        seen.add(full_url)
        items.append({"title": title[:1200], "link": full_url, "id": full_url, "published": day})
        if len(items) >= 20:
            break
    return items


def enrich_rdf_dc_date_published(raw: bytes, entries: list[Any]) -> int:
    """Populate published/published_parsed strictly from explicit RDF <dc:date>.

    feedparser maps RSS 1.0 / RDF <dc:date> into entry['updated'] instead of
    entry['published']. This helper reads <dc:date> directly from the XML <item>
    elements only (never <atom:updated>, <updated>, or <dcterms:modified>) and
    fails closed on missing, naive, malformed, or unmatched entries.
    """
    if not entries or b"dc:date" not in raw:
        return 0
    import xml.etree.ElementTree as ET

    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return 0

    dc_date_tag = "{http://purl.org/dc/elements/1.1/}date"
    rdf_about_attr = "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about"
    by_id: dict[str, str] = {}

    for elem in root.iter():
        if not elem.tag.endswith("}item") and elem.tag != "item":
            continue
        raw_dc_date = ""
        link_text = ""
        for child in elem:
            if child.tag == dc_date_tag and child.text and child.text.strip():
                raw_dc_date = child.text.strip()
            elif (child.tag.endswith("}link") or child.tag == "link") and child.text and child.text.strip():
                link_text = child.text.strip()
        if not raw_dc_date:
            continue
        about_val = str(elem.attrib.get(rdf_about_attr, "")).strip()
        if link_text:
            by_id[link_text] = raw_dc_date
        if about_val:
            by_id[about_val] = raw_dc_date

    if not by_id:
        return 0

    enriched = 0
    for entry in entries:
        if entry.get("published_parsed"):
            continue
        if isinstance(entry.get("published"), str) and entry.get("published", "").strip():
            continue
        matched_date = None
        for key in ("link", "id"):
            val = str(entry.get(key, "")).strip()
            if val and val in by_id:
                matched_date = by_id[val]
                break
        if not matched_date:
            continue
        try:
            parsed_dt = datetime.fromisoformat(matched_date.replace("Z", "+00:00"))
            if parsed_dt.tzinfo is None:
                continue
            utc_dt = parsed_dt.astimezone(timezone.utc)
        except ValueError:
            continue
        entry["dc:date"] = matched_date
        entry["published"] = utc_dt.isoformat()
        entry["published_parsed"] = utc_dt.utctimetuple()
        enriched += 1
    return enriched


def parse_rss_entries(raw: bytes, base_url: str) -> tuple[list[dict[str, Any]], str]:
    if base_url == "https://english.news.cn/china/index.htm":
        xh_entries = parse_xinhua_china_index_entries(raw, base_url)
        if xh_entries:
            return xh_entries, "official_html_day_only"
        raise RuntimeError("Xinhua English China index returned no dated entries")

    # The Canada API's Atom view exposes <updated>, not <published>. Use its
    # explicit JSON publishedDate field instead of treating mutable updates as
    # original publication times.
    canada_entries = parse_official_canada_json_feed(raw)
    if canada_entries:
        return canada_entries, "rss"

    parsed = feedparser.parse(raw)
    if parsed.entries:
        entries = list(parsed.entries)
        enrich_rdf_dc_date_published(raw, entries)
        if "consilium.europa.eu" in base_url:
            enrich_eu_council_url_day(entries)
        return entries, "rss"

    # Keep the parser's malformed-feed signal explicit for diagnostics/tests,
    # while still attempting recovery even when the flag is not set reliably.
    bozo = getattr(parsed, "bozo", False)
    _ = bozo

    # Feedparser can report malformed/empty RSS without setting bozo reliably.
    # Always attempt the bounded HTML-compatible recovery parser before failing.
    recovered = LenientFeedParser(base_url).parse(raw)
    if recovered:
        from email.utils import parsedate_to_datetime

        for entry in recovered:
            for source_key, parsed_key in (
                ("published", "published_parsed"),
                ("updated", "updated_parsed"),
                ("created", "created_parsed"),
                ("dc:date", "published_parsed"),
            ):
                value = entry.get(source_key)
                if parsed_key in entry or not isinstance(value, str):
                    continue
                try:
                    moment = parsedate_to_datetime(value)
                    entry[parsed_key] = moment.utctimetuple()
                except (TypeError, ValueError, OverflowError):
                    try:
                        moment = datetime.fromisoformat(
                            value.replace("Z", "+00:00")
                        )
                        entry[parsed_key] = moment.astimezone(
                            timezone.utc
                        ).utctimetuple()
                    except (TypeError, ValueError, OverflowError):
                        continue
        return recovered, "rss_lenient"

    detail = getattr(parsed, "bozo_exception", "unknown error")
    raise RuntimeError(f"Feed parse failed: {detail}")


def structured_time_to_iso(value: Any) -> str | None:
    if value is None:
        return None
    try:
        timestamp = timegm(value)
    except Exception:
        return None
    return datetime.fromtimestamp(timestamp, tz=timezone.utc).isoformat()


def feed_source_timestamp_has_clock(entry: Any) -> bool:
    # Date-only feed metadata must never become a precise publication instant.
    # Strict freshness may use publisher-supplied publication time only.
    raw = None
    for raw_key in ("published", "dc:date"):
        value = entry.get(raw_key)
        if isinstance(value, str) and value.strip():
            raw = value.strip()
            break
    if not raw:
        return False
    return bool(
        re.search(
            r"(?:T|\s)(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}|\s|$)",
            raw,
            flags=re.IGNORECASE,
        )
    )


def native_publication_day(entry: Any) -> str | None:
    """Preserve a publisher's exact date-only precision, never assign an hour.

    The canonical private D1 adapter accepts YYYY-MM-DD as a publication date,
    then applies its independent 72-hour bound. An 'updated' or 'checked' date
    does NOT establish the original publication date and is never used.
    """
    for key in ("published", "dc:date"):
        raw = entry.get(key)
        if not isinstance(raw, str):
            continue
        value = raw.strip()
        if re.fullmatch(r"20\d{2}-\d{2}-\d{2}", value):
            try:
                datetime.strptime(value, "%Y-%m-%d")
                return value
            except ValueError:
                continue
        # Publisher RFC822-style date without a clock is still date precision.
        if re.fullmatch(
            r"(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+\d{1,2}\s+"
            r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+20\d{2}",
            value, flags=re.IGNORECASE,
        ):
            normalized = re.sub(
                r"^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+",
                "", value, flags=re.IGNORECASE,
            )
            try:
                return datetime.strptime(normalized.title(), "%d %b %Y").date().isoformat()
            except ValueError:
                continue
    return None


def feed_entry_timestamp(entry: Any) -> str | None:
    if not feed_source_timestamp_has_clock(entry):
        return native_publication_day(entry)
    return structured_time_to_iso(entry.get("published_parsed"))

def feed_entry_publication_epoch(entry: Any) -> float | None:
    """Return a comparison bound from publisher-native publication metadata only.

    For day-only dates, midnight UTC is used only as a conservative freshness
    lower bound. The original value remains YYYY-MM-DD and is never promoted
    to an invented publication instant.
    """
    parsed = entry.get("published_parsed")
    if parsed:
        try:
            return float(timegm(parsed))
        except (TypeError, ValueError, OverflowError):
            pass
    day = native_publication_day(entry)
    if not day:
        return None
    try:
        return datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()
    except ValueError:
        return None



def feed_entry_matches_required_title(
    entry: Any,
    required_keywords: list[str],
) -> bool:
    """A strict, first-party category gate for broad government Atom feeds.

    Operates on source TITLE, not publisher boilerplate in descriptions.
    Word boundaries avoid matching misleading substrings such as "war" in
    "award". An empty requirement is treated as a denied configuration.
    """
    title = " ".join(str(entry.get("title", "")).split()).lower()
    if not title or not required_keywords:
        return False
    return any(
        re.search(
            r"(?<!\w)" + re.escape(word.strip().lower()) + r"(?!\w)",
            title,
        ) is not None
        for word in required_keywords
        if isinstance(word, str) and word.strip()
    )


def feed_entry_matches_priority(
    entry: Any,
    keywords: list[str],
) -> bool:
    text = " ".join(
        str(entry.get(key, "")).strip()
        for key in ("title", "summary", "description")
    ).lower()
    return any(
        keyword.strip().lower() in text
        for keyword in keywords
        if keyword.strip()
    )


def feed_entry_identity(entry: Any, source_id: str) -> str:
    for key in ("id", "guid", "link"):
        value = entry.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()[:500]

    material = json.dumps(
        {
            "source_id": source_id,
            "title": str(entry.get("title", "")),
            "published": str(entry.get("published", "")),
            "updated": str(entry.get("updated", "")),
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def clean_link(entry: Any) -> str | None:
    link = entry.get("link")
    if isinstance(link, str) and link.strip():
        return link.strip()[:2000]
    return None


def parse_official_page_fallback(feed: dict[str, Any], raw: bytes, page_url: str) -> list[dict[str, Any]]:
    """Use source-specific first-party HTML parsing for governed RSS fallbacks."""
    source_id = str(feed.get("source_id") or "")
    if source_id == "india_pib_licensed_minerals_rss":
        entries = parse_pib_all_releases_entries(raw, page_url)
    elif source_id == "xinhua_english_china_rss" and page_url == "https://english.news.cn/china/index.htm":
        entries = parse_xinhua_china_index_entries(raw, page_url)
    else:
        parser = NewsPageParser(str(feed.get("fallback_link_prefix", "")), page_url)
        entries = parser.feed(raw)

    page_host = urlparse(page_url).hostname or ""
    if page_host in {"consilium.europa.eu", "www.consilium.europa.eu"}:
        enrich_eu_council_url_day(entries)
    return entries


async def submit_telegram_message(message: Any) -> None:
    entity = await message.get_chat()
    text = (message.raw_text or "").strip()

    if not text:
        return

    chat_id = getattr(entity, "id", None)
    message_id = int(message.id)

    public_username = getattr(entity, "username", None)
    if not isinstance(public_username, str) or not public_username.strip():
        raise RuntimeError(
            "Telegram raw-signal source must be a public channel with a username"
        )

    key = public_username.lstrip("@").lower()

    message_date = message.date
    if message_date.tzinfo is None:
        message_date = message_date.replace(tzinfo=timezone.utc)

    payload = {
        "source_id": "telegram_mtproto_flash",
        "source_record_id": f"{chat_id}:{message_id}",
        "published_at": message_date.astimezone(timezone.utc).isoformat(),
        "headline": headline_from_text(text),
        "body": text[:MAX_TELEGRAM_BODY_CHARS],
        "source_channel": channel_label(entity),
        "source_channel_key": key,
        "source_url": telegram_source_url(entity, message_id),
        "source_reliability": TELEGRAM_SOURCE_RELIABILITY.get(key, 50.0),
        "verification_status": "UNVERIFIED",
        "event_type": "TELEGRAM_BREAKING_FLASH",
        "raw_payload": {
            "telegram_chat_id": chat_id,
            "telegram_message_id": message_id,
            "telegram_username": getattr(entity, "username", None),
            "edit_date": (
                message.edit_date.astimezone(timezone.utc).isoformat()
                if message.edit_date is not None
                else None
            ),
            "has_media": message.media is not None,
        },
    }

    result = await asyncio.to_thread(post_json_sync, payload)

    print(
        json.dumps(
            {
                "kind": "telegram",
                "ok": result.get("ok"),
                "flash_id": result.get("flash_id"),
                "channel": key,
                "message_id": message_id,
                "countries": result.get("countries", []),
                "scoring_eligible": result.get("scoring_eligible"),
            },
            ensure_ascii=False,
        ),
        flush=True,
    )


async def safe_submit_telegram(message: Any) -> None:
    try:
        await submit_telegram_message(message)
    except Exception as exc:
        print(
            json.dumps(
                {
                    "kind": "telegram",
                    "ok": False,
                    "error": str(exc),
                    "message_id": getattr(message, "id", None),
                },
                ensure_ascii=False,
            ),
            file=sys.stderr,
            flush=True,
        )


async def run_telegram() -> None:
    if not TELEGRAM_ENABLED:
        print(json.dumps({"telegram": "disabled"}), flush=True)
        return

    if not TELEGRAM_CHANNELS:
        raise RuntimeError(
            "TELEGRAM_ENABLED=true but TELEGRAM_CHANNELS is empty"
        )

    api_id = int(require_env("TELEGRAM_API_ID"))
    api_hash = require_env("TELEGRAM_API_HASH")
    session = require_env("TELEGRAM_SESSION")

    client = TelegramClient(StringSession(session), api_id, api_hash)
    await client.start()

    resolved = []
    for channel in TELEGRAM_CHANNELS:
        entity = await client.get_entity(channel)
        username = getattr(entity, "username", None)
        if not isinstance(username, str) or not username.strip():
            raise RuntimeError(
                f"Configured Telegram source {channel!r} is not a public username channel"
            )
        resolved.append(entity)
        print(
            json.dumps(
                {
                    "telegram": "configured",
                    "channel": channel_key(entity),
                    "label": channel_label(entity),
                },
                ensure_ascii=False,
            ),
            flush=True,
        )

    @client.on(events.NewMessage(chats=resolved))
    async def on_new_message(event: Any) -> None:
        await safe_submit_telegram(event.message)

    @client.on(events.MessageEdited(chats=resolved))
    async def on_message_edited(event: Any) -> None:
        await safe_submit_telegram(event.message)

    print(
        json.dumps(
            {
                "telegram": "ready",
                "channels": len(resolved),
            }
        ),
        flush=True,
    )

    await client.run_until_disconnected()


async def process_feed(
    feed: dict[str, Any],
    state: dict[str, dict[str, Any]],
) -> None:
    source_id = str(feed["source_id"])
    url = str(feed["url"])
    current = state.setdefault(
        source_id,
        {
            "etag": None,
            "modified": None,
            "seen": set(),
            "bootstrapped": False,
        },
    )

    transport = "rss"
    alternate_country_iso3: str | None = None
    try:
        status, raw, etag, modified = await asyncio.to_thread(
            fetch_feed_sync,
            url,
            current["etag"],
            current["modified"],
            int(feed.get("timeout_seconds", 20)),
            max(2, int(feed.get("retry_attempts", 2))),
            float(feed.get("retry_backoff_seconds", 1.0)),
        )
    except Exception as primary_error:
        alternate_url = str(feed.get("alternate_feed_url", "")).strip()
        # The alternate must be the SAME first-party HTTPS publisher. Never
        # proxy via a new domain or let a denied source escape its publisher.
        original_host = urlparse(url).hostname
        alternate = urlparse(alternate_url)
        if alternate_url and (
            alternate.scheme != "https"
            or alternate.hostname != original_host
            or alternate.username is not None
            or alternate.password is not None
            or alternate.fragment
        ):
            raise RuntimeError("Official RSS alternate publisher domain invalid")
        if alternate_url:
            try:
                status, raw, etag, modified = await asyncio.to_thread(
                    fetch_feed_sync,
                    alternate_url,
                    None,
                    None,
                    int(feed.get("timeout_seconds", 20)),
                    max(2, int(feed.get("retry_attempts", 2))),
                    float(feed.get("retry_backoff_seconds", 1.0)),
                )
                url = alternate_url
                transport = "rss_alternate"
                alternate_country_iso3 = str(feed.get("alternate_country_iso3") or "").strip().upper() or None
                # An ETag from the alternate RSS must not cause a future
                # primary endpoint request to produce an unrelated 304.
                etag, modified = None, None
            except Exception:
                alternate_url = ""
        if not alternate_url:
            fallback_url = str(feed.get("fallback_url", "")).strip()
            fallback_link_prefix = str(feed.get("fallback_link_prefix", "")).strip()
            if not fallback_url or not fallback_link_prefix:
                raise

            status, raw = await asyncio.to_thread(
                fetch_web_page_sync,
                fallback_url,
                35,
                2,
                3.0,
            )
            transport = "official_page_fallback"

    if status == 304:
        print(
            json.dumps(
                {
                    "kind": "rss_source_complete",
                    "source_id": source_id,
                    "ok": True,
                    "http_status": 304,
                    "transport": transport,
                    "entries_seen": 0,
                    "new_items": 0,
                    "up_to_date": True,
                }
            ),
            flush=True,
        )
        return

    current["etag"] = etag
    current["modified"] = modified

    if transport in {"rss", "rss_alternate"}:
        try:
            all_entries, _parse_mode = parse_rss_entries(raw, url)
            if source_id == "india_pib_licensed_minerals_rss" and not any(
                feed_entry_timestamp(entry) for entry in all_entries
            ):
                raise RuntimeError("PIB primary RSS has no native publication dates")
            if source_id == "mining_com_critical_minerals_rss" and not any(
                feed_entry_timestamp(entry) for entry in all_entries
            ):
                raise RuntimeError("Mining.com primary feed contains no native publication dates")
            if source_id == "eu_council_press_rss" and not any(
                feed_entry_timestamp(entry) for entry in all_entries
            ):
                raise RuntimeError("EU Council RSS entries have no publisher-native publication date")
            if all_entries and urlparse(str(url or "")).hostname == "www.gov.uk":
                await asyncio.to_thread(enrich_govuk_atom_first_published_at, all_entries, url)
        except Exception:
            # A publisher may return HTTP 200 with an HTML denial or malformed
            # body. Try only the configured same-publisher alternate feed
            # before the source's official HTML fallback.
            alternate_url = str(feed.get("alternate_feed_url", "")).strip()
            used_alternate = False
            if transport == "rss" and url == str(feed.get("url", "")) and alternate_url:
                original_host = urlparse(url).hostname
                alternate = urlparse(alternate_url)
                if (
                    alternate.scheme != "https"
                    or alternate.hostname != original_host
                    or alternate.username is not None
                    or alternate.password is not None
                    or alternate.fragment
                ):
                    raise RuntimeError("Official RSS alternate publisher domain invalid")
                try:
                    alternate_status, alternate_raw, _, _ = await asyncio.to_thread(
                        fetch_feed_sync,
                        alternate_url,
                        None,
                        None,
                        int(feed.get("timeout_seconds", 20)),
                        max(2, int(feed.get("retry_attempts", 2))),
                        float(feed.get("retry_backoff_seconds", 1.0)),
                    )
                    alternate_entries, _alternate_mode = parse_rss_entries(alternate_raw, alternate_url)
                    if not alternate_entries:
                        raise RuntimeError("Official RSS alternate returned no entries")
                    all_entries = alternate_entries
                    status = alternate_status
                    url = alternate_url
                    transport = "rss_alternate"
                    alternate_country_iso3 = str(feed.get("alternate_country_iso3") or "").strip().upper() or None
                    current["etag"], current["modified"] = None, None
                    used_alternate = True
                except Exception:
                    used_alternate = False

            if not used_alternate:
                fallback_url = str(feed.get("fallback_url", "")).strip()
                fallback_link_prefix = str(feed.get("fallback_link_prefix", "")).strip()
                if not fallback_url or not fallback_link_prefix:
                    raise
                fallback_status, fallback_raw = await asyncio.to_thread(
                    fetch_web_page_sync,
                    fallback_url,
                    35,
                    2,
                    3.0,
                )
                if fallback_status < 200 or fallback_status >= 400:
                    raise RuntimeError(f"Official fallback page HTTP {fallback_status}")
                all_entries = parse_official_page_fallback(feed, fallback_raw, fallback_url)
                if not all_entries:
                    raise RuntimeError(
                        "RSS parse failed and official fallback page returned no governed news entries"
                    )
                status = fallback_status
                transport = "official_page_fallback"

        # Treat HTTP 200 as transport success, not freshness success. Some
        # publishers retain legacy RSS URLs that serve archival entries.
        max_entry_age_hours = feed.get("max_entry_age_hours")
        fallback_url = str(feed.get("fallback_url", "")).strip()
        fallback_link_prefix = str(feed.get("fallback_link_prefix", "")).strip()
        if max_entry_age_hours is not None and fallback_url and fallback_link_prefix:
            published_times = [
                value for entry in all_entries
                if (value := feed_entry_publication_epoch(entry)) is not None
            ]
            latest_published = max(published_times, default=float("nan"))
            stale_cutoff = time.time() - float(max_entry_age_hours) * 60 * 60
            if not math.isfinite(latest_published) or latest_published < stale_cutoff:
                fallback_status, fallback_raw = await asyncio.to_thread(
                    fetch_web_page_sync,
                    fallback_url,
                    35,
                    2,
                    3.0,
                )
                if fallback_status < 200 or fallback_status >= 400:
                    raise RuntimeError(f"Official freshness fallback HTTP {fallback_status}")
                fallback_entries = parse_official_page_fallback(feed, fallback_raw, fallback_url)
                fallback_times = [
                    value for entry in fallback_entries
                    if (value := feed_entry_publication_epoch(entry)) is not None
                ]
                latest_fallback = max(fallback_times, default=float("nan"))
                if not math.isfinite(latest_fallback) or latest_fallback < stale_cutoff:
                    # No fresh publisher-native item exists; complete this source
                    # cycle with zero candidates rather than replaying old posts.
                    all_entries = []
                    print(json.dumps({
                        "kind": "rss_source_stale",
                        "source_id": source_id,
                        "http_status": fallback_status,
                        "entries_seen": len(fallback_entries),
                        "max_entry_age_hours": int(max_entry_age_hours),
                    }), flush=True)
                else:
                    all_entries = fallback_entries
                    transport = "official_page_fallback"

    else:
        all_entries = parse_official_page_fallback(feed, raw, str(feed.get("fallback_url", "")))
        if not all_entries:
            raise RuntimeError(
                "Official fallback page returned no governed news entries"
            )
    if not current["bootstrapped"]:
        latest_entries = all_entries[:RSS_BOOTSTRAP_MAX_ITEMS]
        priority_keywords = [
            str(value).strip()
            for value in feed.get("priority_keywords", [])
            if str(value).strip()
        ]
        priority_max_items = max(
            0,
            min(10, int(feed.get("priority_max_items", 0))),
        )
        priority_entries = [
            entry
            for entry in all_entries[RSS_BOOTSTRAP_MAX_ITEMS:]
            if feed_entry_matches_priority(entry, priority_keywords)
        ][:priority_max_items]
        seen_ids = {
            feed_entry_identity(entry, source_id)
            for entry in latest_entries
        }
        entries = latest_entries + [
            entry
            for entry in priority_entries
            if feed_entry_identity(entry, source_id) not in seen_ids
        ]
    else:
        entries = all_entries

    new_count = 0
    for entry in reversed(entries):
        required_titles = feed.get("required_title_keywords")
        if required_titles is not None and not feed_entry_matches_required_title(
            entry, required_titles
        ):
            # Never store or admit unrelated general government announcements
            # to a news domain solely because its publisher is on our registry.
            continue
        identity = feed_entry_identity(entry, source_id)
        if identity in current["seen"]:
            continue

        title = " ".join(str(entry.get("title", "")).split()).strip()
        if not title:
            continue

        payload: dict[str, Any] = {
            "source_id": source_id,
            "source_record_id": identity,
            "published_at": feed_entry_timestamp(entry),
            "headline": title[:1200],
            "body": None,
            "source_channel": str(feed.get("name", source_id))[:300],
            "source_url": clean_link(entry),
            "source_reliability": float(feed.get("source_reliability", 50.0)),
            "verification_status": "UNVERIFIED",
            "event_type": str(feed.get("event_type", "BREAKING_NEWS"))[:200],
            "raw_payload": {
                "feed_guid": str(entry.get("id", entry.get("guid", "")))[:500] or None,
                "feed_published": str(entry.get("published", ""))[:200] or None,
                "feed_updated": str(entry.get("updated", ""))[:200] or None,
            },
        }

        country_iso3 = feed.get("country_iso3") or alternate_country_iso3
        if isinstance(country_iso3, str) and len(country_iso3) == 3:
            payload["country_iso3"] = country_iso3
        else:
            normalized_title = " ".join(title.split()).strip().lower()
            for iso3, pattern in HIGH_CONFIDENCE_HEADLINE_COUNTRIES:
                if re.search(pattern, normalized_title, flags=re.IGNORECASE):
                    payload["country_iso3"] = iso3
                    break

        result = await asyncio.to_thread(post_json_sync, payload)
        current["seen"].add(identity)
        new_count += 1

        if len(current["seen"]) > 5000:
            current["seen"] = set(list(current["seen"])[-2500:])

        print(
            json.dumps(
                {
                    "kind": "rss",
                    "ok": result.get("ok"),
                    "source_id": source_id,
                    "flash_id": result.get("flash_id"),
                    "countries": result.get("countries", []),
                    "headline": title[:180],
                },
                ensure_ascii=False,
            ),
            flush=True,
        )

    priority_items_selected = max(
        0,
        len(entries) - RSS_BOOTSTRAP_MAX_ITEMS,
    )

    current["bootstrapped"] = True

    completion = {
        "kind": "rss_source_complete",
        "source_id": source_id,
        "ok": True,
        "http_status": status,
        "transport": transport,
        "entries_seen": len(entries),
        "new_items": new_count,
        "priority_items_selected": priority_items_selected,
    }

    print(json.dumps(completion), flush=True)
    print(
        json.dumps(
            {
                "kind": "rss_poll",
                "source_id": source_id,
                "http_status": status,
                "transport": transport,
                "entries_seen": len(entries),
                "new_items": new_count,
                "priority_items_selected": priority_items_selected,
            }
        ),
        flush=True,
    )


async def run_rss() -> None:
    if not RSS_ENABLED:
        print(json.dumps({"rss": "disabled"}), flush=True)
        return

    if not RSS_FEEDS:
        raise RuntimeError("BREAKING_RSS_ENABLED=true but no RSS feeds are configured")

    state: dict[str, dict[str, Any]] = {}
    failure_count: dict[str, int] = {}

    requested_source_ids = parse_optional_source_ids(
        os.environ.get("BREAKING_RSS_SOURCE_IDS")
    )
    feeds = RSS_FEEDS
    if requested_source_ids is not None:
        configured = {str(feed["source_id"]) for feed in RSS_FEEDS}
        unknown = sorted(set(requested_source_ids) - configured)
        if unknown:
            raise RuntimeError(
                "BREAKING_RSS_SOURCE_IDS contains unknown source IDs: "
                + ", ".join(unknown)
            )
        selected = set(requested_source_ids)
        feeds = [
            feed for feed in RSS_FEEDS
            if str(feed["source_id"]) in selected
        ]
        if not feeds:
            raise RuntimeError(
                "BREAKING_RSS_SOURCE_IDS selected no configured RSS feeds"
            )

    disabled_feeds = [feed for feed in feeds if feed.get("ingest_enabled") is False]
    feeds = [feed for feed in feeds if feed.get("ingest_enabled") is not False]
    disabled_sources = [
        {
            "source_id": str(feed.get("source_id") or ""),
            "status": str(feed.get("access_status") or "DISABLED"),
            "reason": str(feed.get("access_reason") or "ingestion_disabled_by_source_policy"),
        }
        for feed in disabled_feeds
    ]
    for disabled in disabled_sources:
        print(json.dumps({
            "kind": "rss_source_disabled",
            **disabled,
        }), flush=True)
    if not feeds:
        raise RuntimeError("RSS_PRIVATE_LANE_HAS_NO_ENABLED_SOURCES")
    print(
        json.dumps(
            {
                "rss": "ready",
                "feeds": [feed["source_id"] for feed in feeds],
                "disabled_sources": disabled_sources,
                "poll_seconds": RSS_POLL_SECONDS,
                "run_once": RSS_RUN_ONCE,
                "source_filter": requested_source_ids,
            }
        ),
        flush=True,
    )

    async def process_one_feed(feed: dict[str, Any]) -> str | None:
        source_id = str(feed["source_id"])
        try:
            await process_feed(feed, state)
            failure_count[source_id] = 0
            return None
        except Exception as exc:
            failure_count[source_id] = failure_count.get(source_id, 0) + 1
            print(
                json.dumps(
                    {
                        "kind": "rss_error",
                        "source_id": source_id,
                        "failures": failure_count[source_id],
                        "error": str(exc),
                    },
                    ensure_ascii=False,
                ),
                file=sys.stderr,
                flush=True,
            )
            return source_id

    while True:
        failed_sources = [
            source_id
            for source_id in await asyncio.gather(
                *(process_one_feed(feed) for feed in feeds)
            )
            if source_id is not None
        ]

        if RSS_RUN_ONCE:
            if not failed_sources:
                return

            retry_cycle = max(
                (failure_count.get(source_id, 0) for source_id in failed_sources),
                default=0,
            )
            max_one_shot_retries = 3
            if retry_cycle >= max_one_shot_retries:
                raise RuntimeError(
                    "One-shot RSS cycle failed after bounded retries for: "
                    + ", ".join(sorted(failed_sources))
                )

            delay = 5 * retry_cycle
            print(
                json.dumps(
                    {
                        "kind": "rss_retry",
                        "retry_cycle": retry_cycle,
                        "delay_seconds": delay,
                        "failed_sources": sorted(failed_sources),
                    }
                ),
                flush=True,
            )
            await asyncio.sleep(delay)
            continue

        jitter = random.uniform(0.0, min(5.0, RSS_POLL_SECONDS * 0.1))
        await asyncio.sleep(RSS_POLL_SECONDS + jitter)


async def main() -> None:
    if not TELEGRAM_ENABLED and not RSS_ENABLED:
        raise RuntimeError("Both Telegram and RSS breaking-news collectors are disabled")

    if TELEGRAM_ENABLED and not INGEST_TOKEN:
        raise RuntimeError(
            "TELEGRAM_ENABLED=true requires GEOMACRO_FLASH_INGEST_TOKEN"
        )

    if RSS_ENABLED and not (INGEST_TOKEN or OIDC_TOKEN or ingest_url_is_loopback()):
        raise RuntimeError(
            "Remote RSS collection requires GEOMACRO_FLASH_INGEST_TOKEN or GEOMACRO_FLASH_OIDC_TOKEN"
        )

    if RSS_RUN_ONCE and TELEGRAM_ENABLED:
        raise RuntimeError("BREAKING_RSS_RUN_ONCE requires TELEGRAM_ENABLED=false")

    tasks = []
    if TELEGRAM_ENABLED:
        tasks.append(asyncio.create_task(run_telegram(), name="telegram"))
    if RSS_ENABLED:
        tasks.append(asyncio.create_task(run_rss(), name="rss"))

    done, pending = await asyncio.wait(
        tasks,
        return_when=asyncio.FIRST_EXCEPTION,
    )

    for task in done:
        error = task.exception()
        if error is not None:
            for pending_task in pending:
                pending_task.cancel()
            raise error

    for task in pending:
        task.cancel()


if __name__ == "__main__":
    started_at = time.time()
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print(
            json.dumps(
                {
                    "shutdown": "keyboard_interrupt",
                    "uptime_seconds": round(time.time() - started_at, 1),
                }
            ),
            flush=True,
        )

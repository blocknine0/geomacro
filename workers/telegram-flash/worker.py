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

def native_list_publication_date(raw: str) -> str | None:
    """Extract an issuer-displayed day without inventing a time or timezone."""
    if not isinstance(raw, str) or not raw.strip():
        return None
    text = " ".join(raw.split())
    patterns = (
        r"\b(20\d{2})-(\d{2})-(\d{2})(?:(?:T|\s+)\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?\b",
        r"\bPosted\s+on\s*:\s*(\d{1,2})\s+"
        r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\b",
        r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+"
        r"(\d{1,2}),?\s+(20\d{2})\b",
        r"\bMedia\s+release\s+(\d{1,2})\s+"
        r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\b",
    )
    for index, pattern in enumerate(patterns):
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if not match:
            continue
        try:
            if index == 0:
                year, month, day = map(int, match.groups())
            elif index in {1, 3}:
                day = int(match.group(1))
                month = {
                    "jan": 1, "feb": 2, "mar": 3, "apr": 4,
                    "may": 5, "jun": 6, "jul": 7, "aug": 8,
                    "sep": 9, "oct": 10, "nov": 11, "dec": 12,
                }[match.group(2).lower()]
                year = int(match.group(3))
            else:
                month = {
                    "january": 1, "february": 2, "march": 3, "april": 4,
                    "may": 5, "june": 6, "july": 7, "august": 8,
                    "september": 9, "october": 10, "november": 11, "december": 12,
                }[match.group(1).lower()]
                day = int(match.group(2))
                year = int(match.group(3))
            return datetime(year, month, day).date().isoformat()
        except (TypeError, ValueError, OverflowError):
            continue
    return None


class NewsPageParser:
    def __init__(
        self,
        link_prefix: str,
        base_url: str,
        container_only: bool = False,
        heading_only: bool = False,
    ):
        from html.parser import HTMLParser

        class _Parser(HTMLParser):
            def __init__(self, outer: "NewsPageParser"):
                super().__init__(convert_charrefs=True)
                self.outer = outer
                self.in_link = False
                self.href: str | None = None
                self.text_parts: list[str] = []
                self.container_tag: str | None = None
                self.container_depth = 0
                self.container_text: list[str] = []
                self.container_entries: list[dict[str, Any]] = []
                self.container_native_day: str | None = None
                self.heading_depth = 0

            def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
                tag = tag.lower()
                attributes = dict(attrs)
                if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
                    self.heading_depth += 1
                if self.container_tag is None and tag in {"li", "article"}:
                    self.container_tag = tag
                    self.container_depth = 1
                    self.container_text = []
                    self.container_entries = []
                    self.container_native_day = None
                elif self.container_tag == tag:
                    self.container_depth += 1

                if self.container_tag and tag == "time":
                    classes = set(str(attributes.get("class") or "").lower().split())
                    itemprop = str(attributes.get("itemprop") or "").lower()
                    if "published" in classes or "datepublished" in itemprop:
                        day = native_list_publication_date(str(attributes.get("datetime") or ""))
                        if day:
                            self.container_native_day = day

                if tag != "a":
                    return
                href = attributes.get("href")
                if not isinstance(href, str) or not href:
                    return
                if self.outer.link_prefix not in href:
                    return
                if self.outer.heading_only and self.container_tag and self.heading_depth <= 0:
                    return
                self.in_link = True
                self.href = href
                self.text_parts = []

            def handle_data(self, data: str) -> None:
                if self.container_tag:
                    self.container_text.append(data)
                if self.in_link:
                    self.text_parts.append(data)

            def _finish_link(self) -> None:
                title = " ".join("".join(self.text_parts).split()).strip()
                href = self.href
                self.in_link = False
                self.href = None
                self.text_parts = []
                if not href or not title or title.lower() == "read article":
                    return
                absolute = urljoin(self.outer.base_url, href)
                entry = {
                    "id": absolute,
                    "link": absolute,
                    "title": title[:1200],
                }
                native_day = native_list_publication_date(title)
                if native_day:
                    entry["published"] = native_day
                    title = re.sub(
                        r"^Media\s+release\s+\d{1,2}\s+"
                        r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+20\d{2}\s+",
                        "",
                        title,
                        flags=re.IGNORECASE,
                    ).strip()
                    entry["title"] = title[:1200]
                if self.container_tag:
                    self.container_entries.append(entry)
                elif not self.outer.container_only:
                    self.outer.entries.append(entry)

            def handle_endtag(self, tag: str) -> None:
                tag = tag.lower()
                if tag == "a" and self.in_link:
                    self._finish_link()

                if tag in {"h1", "h2", "h3", "h4", "h5", "h6"} and self.heading_depth > 0:
                    self.heading_depth -= 1

                if self.container_tag != tag:
                    return
                self.container_depth -= 1
                if self.container_depth > 0:
                    return

                native_day = (
                    self.container_native_day
                    or native_list_publication_date(" ".join(self.container_text))
                )
                for entry in self.container_entries:
                    if native_day:
                        entry["published"] = native_day
                    self.outer.entries.append(entry)

                self.container_tag = None
                self.container_depth = 0
                self.container_text = []
                self.container_entries = []
                self.container_native_day = None

        self.link_prefix = link_prefix
        self.base_url = base_url
        self.container_only = container_only
        self.heading_only = heading_only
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
        "max_entry_age_hours": 72,
        "timeout_seconds": 35,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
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
        "name": "Xinhua English China RSS",
        "url": "https://www.xinhuanet.com/english/rss/chinarss.xml",
        "event_type": "GEOPOLITICS_BREAKING",
        "source_reliability": 90.0,
        "country_iso3": "CHN",
        "max_entry_age_hours": 24,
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
        # Legacy RSS is frozen on 2017 entries. The publisher's official
        # current China list carries dated article links; retain day precision.
        "fallback_url": "https://www.xinhuanet.com/english/list/china-chinaworld.htm",
        "fallback_link_prefix": "/english/",
        "fallback_container_only": True,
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
        # Repeated 403 from feed, same-publisher alias and official homepage on
        # hosted runners. Pause polling until the publisher allows runner egress.
        "enabled": False,
        "disabled_reason": "HTTP_403_ACCESS_DENIED_REQUIRES_PUBLISHER_ALLOWLIST",
        "url": "https://www.mining.com/feed/",
        "event_type": "CRITICAL_MINERALS_INDUSTRY_REPORT",
        "source_reliability": 65.0,
        "max_entry_age_hours": 72,
        # Retry the publisher's canonical apex alias once, then its public
        # homepage article cards if the RSS endpoint denies automated access.
        # The fallback is first-party and accepts only <article> containers.
        "alternate_feed_url": "https://mining.com/feed/",
        "fallback_url": "https://www.mining.com/",
        "fallback_link_prefix": "/",
        "fallback_container_only": True,
        "fallback_heading_only": True,
        "timeout_seconds": 8,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
    },
    {
        "source_id": "usgs_minerals_news_rss",
        "name": "USGS Minerals News RSS",
        "url": "https://www.usgs.gov/news/minerals/feed",
        "event_type": "CRITICAL_MINERALS_BREAKING",
        "source_reliability": 90.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 3,
        "retry_backoff_seconds": 2,
        # Official USGS State News Releases listing; fallback articles stay in
        # the critical-minerals lane only when their titles pass this filter.
        "fallback_url": "https://www.usgs.gov/news/news-releases/state-news-releases?page=0",
        "fallback_link_prefix": "/news/state-news-release/",
        "fallback_container_only": True,
        "required_title_keywords": [
            "mineral", "minerals", "rare earth", "lithium", "cobalt",
            "graphite", "critical mineral", "mineral deposits",
        ],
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
        # India PIB original government press releases. Its published
        # copyright policy permits reproduction without prior approval, with
        # attribution and third-party exceptions. This is NOT Telegram data.
        "source_id": "india_pib_licensed_minerals_rss",
        "name": "India PIB Official Critical Minerals Releases (free-reuse)",
        # Repeated 403 from official RSS, www alias and All Releases page on
        # hosted runners. Pause polling until PIB permits runner egress.
        "enabled": False,
        "disabled_reason": "HTTP_403_ACCESS_DENIED_REQUIRES_PUBLISHER_ALLOWLIST",
        "url": "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1",
        "event_type": "CRITICAL_MINERALS_INDIA_OFFICIAL_RELEASE",
        "country_iso3": "IND",
        "source_reliability": 95.0,
        "max_entry_age_hours": 72,
        "timeout_seconds": 25,
        "retry_attempts": 2,
        "retry_backoff_seconds": 1,
        # The documented national RSS may deny automated runners. Use the
        # issuer's www alias, then its All Releases index, whose item rows carry
        # the original PIB "Posted on" day. No retrieval clock is substituted.
        "alternate_feed_url": "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1",
        "fallback_url": "https://www.pib.gov.in/AllRelease.aspx?lang=1&reg=1",
        "fallback_link_prefix": "PressRelease",
        "fallback_container_only": True,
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
        if item.get("enabled") is False:
            feed["enabled"] = False
            reason = str(item.get("disabled_reason", "SOURCE_DISABLED")).strip()
            feed["disabled_reason"] = (
                reason if re.fullmatch(r"[A-Z0-9_]{3,80}", reason) else "SOURCE_DISABLED"
            )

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

        alternate_feed_url = item.get("alternate_feed_url")
        if isinstance(alternate_feed_url, str) and alternate_feed_url.strip():
            feed["alternate_feed_url"] = alternate_feed_url.strip()[:1000]

        fallback_url = item.get("fallback_url")
        if isinstance(fallback_url, str) and fallback_url.strip():
            feed["fallback_url"] = fallback_url.strip()[:1000]

        if item.get("fallback_container_only") is True:
            feed["fallback_container_only"] = True

        if item.get("fallback_heading_only") is True:
            feed["fallback_heading_only"] = True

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


def set_native_published(entry: dict[str, Any], raw: str) -> bool:
    """Attach issuer-native publication metadata without inventing timezone."""
    if not isinstance(raw, str) or not raw.strip():
        return False
    value = raw.strip()
    if re.fullmatch(r"20\d{2}-\d{2}-\d{2}", value):
        try:
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError:
            return False
        entry["published"] = value
        entry.pop("published_parsed", None)
        return True
    try:
        moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (TypeError, ValueError, OverflowError):
        return False
    if moment.tzinfo is None:
        return False
    entry["published"] = value
    entry["published_parsed"] = moment.astimezone(timezone.utc).utctimetuple()
    return True


def extract_native_article_published_at(raw: bytes) -> str | None:
    """Read only explicit article datePublished metadata from an issuer page."""
    from html.parser import HTMLParser

    class _PublishedParser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.values: list[str] = []
            self.in_jsonld = False
            self.jsonld_parts: list[str] = []
            self.article_heading_seen = False

        def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
            attributes = dict(attrs)
            tag_name = tag.lower()
            if tag_name == "h1":
                self.article_heading_seen = True
            if tag_name == "meta":
                marker = str(
                    attributes.get("property")
                    or attributes.get("name")
                    or attributes.get("itemprop")
                    or ""
                ).strip().lower()
                if marker in {"article:published_time", "og:article:published_time", "datepublished"}:
                    content = attributes.get("content")
                    if isinstance(content, str) and content.strip():
                        self.values.append(content.strip())
            elif tag_name == "time":
                marker = " ".join(
                    str(attributes.get(k) or "")
                    for k in ("itemprop", "property", "class")
                ).lower()
                value = attributes.get("datetime")
                # Consilium's visible original date sits between the category
                # breadcrumb and the article H1. Accept that pre-title clock,
                # but do not mistake the later "Last review" clock for publish.
                published_marker = any(
                    token in marker for token in ("datepublished", "published", "publication")
                )
                if (
                    (published_marker or not self.article_heading_seen)
                    and isinstance(value, str)
                    and value.strip()
                ):
                    self.values.append(value.strip())
            elif tag.lower() == "script" and str(attributes.get("type") or "").lower() == "application/ld+json":
                self.in_jsonld = True
                self.jsonld_parts = []

        def handle_data(self, data: str) -> None:
            if self.in_jsonld:
                self.jsonld_parts.append(data)

        def handle_endtag(self, tag: str) -> None:
            if tag.lower() != "script" or not self.in_jsonld:
                return
            self.in_jsonld = False
            text = "".join(self.jsonld_parts).strip()
            self.jsonld_parts = []
            try:
                document = json.loads(text)
            except (TypeError, ValueError):
                return

            def collect(value: Any) -> None:
                if isinstance(value, dict):
                    published = value.get("datePublished")
                    if isinstance(published, str) and published.strip():
                        self.values.append(published.strip())
                    for child in value.values():
                        if isinstance(child, (dict, list)):
                            collect(child)
                elif isinstance(value, list):
                    for child in value:
                        collect(child)

            collect(document)

    parser = _PublishedParser()
    parser.feed(raw.decode("utf-8", errors="replace"))
    parser.close()
    for value in parser.values:
        probe: dict[str, Any] = {}
        if set_native_published(probe, value):
            return value.strip()
    return None


def _fetch_consilium_article_html(url: str) -> bytes:
    status, raw = fetch_web_page_sync(url, timeout_seconds=12, retry_attempts=1, retry_backoff_seconds=1.0)
    if status < 200 or status >= 300:
        raise RuntimeError("Consilium article page unavailable")
    return raw


def enrich_eu_council_press_published_at(
    entries: list[dict[str, Any]],
    feed_url: str,
    fetcher: Any = _fetch_consilium_article_html,
    max_lookups: int = 10,
) -> int:
    """Resolve Council RSS links to the article's explicit native datePublished."""
    feed = urlparse(str(feed_url or "").strip())
    if (
        feed.scheme != "https"
        or feed.hostname not in {"www.consilium.europa.eu", "consilium.europa.eu"}
        or not feed.path.endswith(".ashx")
    ):
        return 0

    enriched = 0
    lookups = 0
    for entry in entries:
        if lookups >= max_lookups:
            break
        if any(
            isinstance(entry.get(key), str) and entry.get(key).strip()
            for key in ("published", "pubDate", "pubdate", "dc:date")
        ):
            continue
        link = str(entry.get("link") or "").strip()
        article = urlparse(link)
        if (
            article.scheme != "https"
            or article.hostname not in {"www.consilium.europa.eu", "consilium.europa.eu"}
            or not article.path.startswith("/en/press/press-releases/")
        ):
            continue
        lookups += 1
        try:
            raw = fetcher(link)
            if isinstance(raw, tuple) and len(raw) == 2:
                status, body = raw
                if int(status) < 200 or int(status) >= 300:
                    continue
                raw = body
            if not isinstance(raw, bytes):
                continue
            published = extract_native_article_published_at(raw)
        except Exception:
            continue
        if published and set_native_published(entry, published):
            enriched += 1
    return enriched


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
        if isinstance(first_pub, str) and set_native_published(entry, first_pub):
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


def parse_rss_entries(raw: bytes, base_url: str) -> tuple[list[dict[str, Any]], str]:
    # The Canada API's Atom view exposes <updated>, not <published>. Use its
    # explicit JSON publishedDate field instead of treating mutable updates as
    # original publication times.
    canada_entries = parse_official_canada_json_feed(raw)
    if canada_entries:
        return canada_entries, "rss"

    parsed = feedparser.parse(raw)
    if parsed.entries:
        return list(parsed.entries), "rss"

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


PUBLISHER_HOST_ALIASES = {
    "pib.gov.in": frozenset({"www.pib.gov.in"}),
    "www.pib.gov.in": frozenset({"pib.gov.in"}),
    "mining.com": frozenset({"www.mining.com"}),
    "www.mining.com": frozenset({"mining.com"}),
}


def same_publisher_host(original_host: str | None, alternate_host: str | None) -> bool:
    original = str(original_host or "").lower().rstrip(".")
    alternate = str(alternate_host or "").lower().rstrip(".")
    return alternate == original or alternate in PUBLISHER_HOST_ALIASES.get(original, frozenset())


def rss_error_code(error: Exception) -> str:
    """Return a bounded source failure code; never expose publisher response bodies."""
    match = re.search(r"(?:Feed|Web page|Official fallback page) HTTP (\d{3})", str(error))
    if match:
        status = int(match.group(1))
        if status == 403:
            return "HTTP_403_ACCESS_DENIED"
        if status == 404:
            return "HTTP_404_NOT_FOUND"
        if status == 429:
            return "HTTP_429_RATE_LIMITED"
        if 500 <= status < 600:
            return "HTTP_5XX_UPSTREAM"
        return f"HTTP_{status}"
    if "Feed parse failed" in str(error):
        return "FEED_PARSE_FAILED"
    return "SOURCE_FETCH_OR_PARSE_FAILED"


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
    parser_mode = "rss"
    native_publication_enriched_count = 0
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
            or not same_publisher_host(original_host, alternate.hostname)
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

    if transport == "rss":
        try:
            all_entries, parser_mode = parse_rss_entries(raw, url)
            if all_entries and urlparse(str(url or "")).hostname == "www.gov.uk":
                native_publication_enriched_count = await asyncio.to_thread(
                    enrich_govuk_atom_first_published_at, all_entries, url
                )
            elif all_entries and source_id == "eu_council_press_rss":
                native_publication_enriched_count = await asyncio.to_thread(
                    enrich_eu_council_press_published_at, all_entries, url
                )
        except Exception:
            # A reachable feed URL can still serve malformed XML or an
            # anti-bot HTML response. When an official page fallback is
            # configured, recover from that page instead of failing the
            # entire one-shot collection cycle.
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
                raise RuntimeError(
                    f"Official fallback page HTTP {fallback_status}"
                )
            parser = NewsPageParser(
                fallback_link_prefix, fallback_url,
                container_only=feed.get("fallback_container_only") is True,
                heading_only=feed.get("fallback_heading_only") is True,
            )
            all_entries = parser.feed(fallback_raw)
            parser_mode = "official_page_fallback"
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
                timegm(parsed_time) if parsed_time else float("nan")
                for parsed_time in (
                    entry.get("published_parsed")
                    or entry.get("updated_parsed")
                    or entry.get("created_parsed")
                    for entry in all_entries
                )
            ]
            latest_published = max(
                (value for value in published_times if math.isfinite(value)),
                default=float("nan"),
            )
            stale_cutoff = time.time() - float(max_entry_age_hours) * 60 * 60
            if not math.isfinite(latest_published) or latest_published < stale_cutoff:
                fallback_status, fallback_raw = await asyncio.to_thread(
                    fetch_web_page_sync,
                    fallback_url,
                    35,
                    2,
                    3.0,
                )
                parser = NewsPageParser(
                    fallback_link_prefix, fallback_url,
                    container_only=feed.get("fallback_container_only") is True,
                    heading_only=feed.get("fallback_heading_only") is True,
                )
                fallback_entries = parser.feed(fallback_raw)
                if not fallback_entries:
                    raise RuntimeError(
                        "RSS feed was stale and official fallback page returned no governed news entries"
                    )
                all_entries = fallback_entries
                transport = "official_page_fallback"

    else:
        parser = NewsPageParser(
            str(feed.get("fallback_link_prefix", "")),
            str(feed.get("fallback_url", "")),
            container_only=feed.get("fallback_container_only") is True,
            heading_only=feed.get("fallback_heading_only") is True,
        )
        all_entries = parser.feed(raw)
        parser_mode = "official_page_fallback"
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

        country_iso3 = feed.get("country_iso3")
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
        "parser_mode": parser_mode,
        "native_publication_enriched_count": native_publication_enriched_count,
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
                "parser_mode": parser_mode,
                "native_publication_enriched_count": native_publication_enriched_count,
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
    failure_codes: dict[str, str] = {}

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

    print(
        json.dumps(
            {
                "rss": "ready",
                "feeds": [feed["source_id"] for feed in feeds],
                "poll_seconds": RSS_POLL_SECONDS,
                "run_once": RSS_RUN_ONCE,
                "source_filter": requested_source_ids,
            }
        ),
        flush=True,
    )

    async def process_one_feed(feed: dict[str, Any]) -> str | None:
        source_id = str(feed["source_id"])
        if feed.get("enabled") is False:
            reason = str(feed.get("disabled_reason", "SOURCE_DISABLED"))
            if not re.fullmatch(r"[A-Z0-9_]{3,80}", reason):
                reason = "SOURCE_DISABLED"
            print(
                json.dumps({
                    "kind": "rss_source_quarantined",
                    "source_id": source_id,
                    "ok": True,
                    "quarantined": True,
                    "error_code": reason,
                }),
                flush=True,
            )
            return None
        try:
            await process_feed(feed, state)
            failure_count[source_id] = 0
            failure_codes.pop(source_id, None)
            return None
        except Exception as exc:
            failure_count[source_id] = failure_count.get(source_id, 0) + 1
            code = rss_error_code(exc)
            failure_codes[source_id] = code
            # Count-only, secret-free diagnostics. Never emit upstream bodies,
            # article text, URLs, credentials or publisher error payloads.
            print(
                json.dumps(
                    {
                        "kind": "rss_error",
                        "source_id": source_id,
                        "failures": failure_count[source_id],
                        "error_code": code,
                    },
                    ensure_ascii=False,
                ),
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

            permanent_failures = sorted(
                source_id for source_id in failed_sources
                if failure_codes.get(source_id) in {
                    "HTTP_403_ACCESS_DENIED", "HTTP_404_NOT_FOUND",
                }
            )
            if permanent_failures:
                # Publisher access denials/not-found are not transient. Stop
                # this one-shot pass instead of hammering the same endpoints.
                raise RuntimeError(
                    "One-shot RSS cycle stopped on permanent publisher status for: "
                    + ", ".join(permanent_failures)
                )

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

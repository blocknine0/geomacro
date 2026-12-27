#!/usr/bin/env python3
"""Live, secret-free upstream acceptance probes for the canonical RSS collector."""
from __future__ import annotations
import json
import os
import re
import sys
from datetime import date, datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
# The worker module requires its downstream ingest URL at import time. The probe
# only invokes pure parsers and publisher fetchers, never the ingest transport.
# Provide a deliberately dead loopback URL; no production credential is loaded.
os.environ.setdefault("GEOMACRO_FLASH_INGEST_URL", "http://127.0.0.1:9/probe-no-ingest")
sys.path.insert(0, str(ROOT / "workers" / "telegram-flash"))
import worker  # noqa: E402

USER_AGENT = os.environ.get("BREAKING_FEED_USER_AGENT", "GeoMacro-Research-Bot/1.0 (+https://geomacro.live)").strip()
TIMEOUT = 25


def fetch(url: str, accept: str) -> tuple[int, bytes]:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise RuntimeError("UPSTREAM_URL_NOT_HTTPS")
    request = Request(url, headers={"Accept": accept, "User-Agent": USER_AGENT}, method="GET")
    try:
        with urlopen(request, timeout=TIMEOUT) as response:
            final_url = urlparse(response.geturl())
            if final_url.scheme != "https" or final_url.hostname != parsed.hostname:
                raise RuntimeError("UPSTREAM_REDIRECT_HOST_CHANGED")
            return int(response.status), response.read()
    except HTTPError as exc:
        return int(exc.code), b""
    except (TimeoutError, URLError, OSError) as exc:
        raise RuntimeError("UPSTREAM_TRANSPORT_UNAVAILABLE") from exc


def require_2xx(status: int, source_id: str) -> None:
    if not 200 <= status < 300:
        raise RuntimeError(f"{source_id}_HTTP_{status}")


def date_is_recent(value: str, max_days: int = 3) -> bool:
    try:
        parsed = date.fromisoformat(value[:10])
    except (TypeError, ValueError):
        return False
    return (date.today() - parsed).days in range(0, max_days + 1)


def probe_pib() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "india_pib_licensed_minerals_rss")
    checks = []
    for transport, url in (
        ("rss", str(source["url"])),
        ("rss_alternate", str(source.get("alternate_feed_url") or "")),
    ):
        if not url:
            continue
        try:
            status, raw = fetch(url, "application/rss+xml, application/xml;q=0.9, */*;q=0.5")
        except RuntimeError:
            status, raw = 0, b""
        checks.append({"transport": transport, "http_status": status})
        if 200 <= status < 300:
            try:
                entries, _mode = worker.parse_rss_entries(raw, url)
            except Exception:
                entries = []
            recent = sum(
                1 for item in entries
                if isinstance(item.get("published"), str) and date_is_recent(item["published"], 3)
            )
            if entries and recent:
                if source.get("ingest_enabled") is False:
                    raise RuntimeError("pib_access_recovered_but_source_remains_disabled")
                return {
                    "source_id": source["source_id"], "state": "PASS",
                    "endpoint_checks": checks, "transport": transport,
                    "dated_entries": len(entries), "recent_dated_entries": recent,
                }

    page_url = str(source["fallback_url"])
    try:
        page_status, page_raw = fetch(page_url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5")
    except RuntimeError:
        page_status, page_raw = 0, b""
    checks.append({"transport": "official_page_fallback", "http_status": page_status})
    if 200 <= page_status < 300:
        entries = worker.parse_official_page_fallback(source, page_raw, page_url)
        recent = sum(
            1 for item in entries
            if isinstance(item.get("published"), str) and date_is_recent(item["published"], 3)
        )
        if entries and recent:
            if source.get("ingest_enabled") is False:
                raise RuntimeError("pib_access_recovered_but_source_remains_disabled")
            return {
                "source_id": source["source_id"], "state": "PASS",
                "endpoint_checks": checks, "transport": "official_page_fallback",
                "dated_entries": len(entries), "recent_dated_entries": recent,
            }

    if len(checks) == 3 and all(item["http_status"] == 403 for item in checks):
        if source.get("ingest_enabled") is not False:
            raise RuntimeError("pib_all_official_endpoints_403_source_not_disabled")
        return {
            "source_id": source["source_id"], "state": "BLOCKED",
            "endpoint_checks": checks,
            "reason": "PUBLISHER_HTTP_403_REQUIRES_ALLOWLIST",
            "ingest_enabled": False, "publisher_allowlist_required": True,
        }
    raise RuntimeError("pib_no_accessible_official_endpoint_with_recent_native_dates")


def probe_mining() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "mining_com_critical_minerals_rss")
    checks = []
    parsed = None
    for transport, url in (
        ("rss", str(source["url"])),
        ("rss_alternate", str(source.get("alternate_feed_url") or "")),
    ):
        if not url:
            continue
        try:
            status, raw = fetch(url, "application/rss+xml, application/xml;q=0.9, */*;q=0.5")
        except RuntimeError:
            status, raw = 0, b""
        checks.append({"transport": transport, "http_status": status})
        if not 200 <= status < 300:
            continue
        candidate = worker.feedparser.parse(raw)
        dated = sum(1 for item in candidate.entries if getattr(item, "published_parsed", None) is not None)
        if candidate.entries and dated:
            parsed = candidate
            selected_transport = transport
            break
    if parsed is None:
        if len(checks) == 2 and all(item["http_status"] == 403 for item in checks):
            if source.get("ingest_enabled") is not False:
                raise RuntimeError("mining_all_publisher_endpoints_403_source_not_disabled")
            return {
                "source_id": source["source_id"], "state": "BLOCKED",
                "endpoint_checks": checks,
                "reason": "PUBLISHER_HTTP_403_REQUIRES_ALLOWLIST",
                "ingest_enabled": False, "publisher_allowlist_required": True,
            }
        raise RuntimeError("mining_no_accessible_native_dated_feed")
    if source.get("ingest_enabled") is False:
        raise RuntimeError("mining_access_recovered_but_source_remains_disabled")
    return {
        "source_id": source["source_id"], "state": "PASS",
        "endpoint_checks": checks, "transport": selected_transport,
        "entries": len(parsed.entries),
        "native_dated_entries": sum(1 for item in parsed.entries if getattr(item, "published_parsed", None) is not None),
        "alternate_country_iso3": "USA" if selected_transport == "rss_alternate" else None,
    }


class _MinesPressReleaseProbe(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_row = False
        self.in_cell = False
        self.in_anchor = False
        self.cells = []
        self.cell_text = []
        self.cell_links = []
        self.current_link = None
        self.rows = []

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag == "tr":
            self.in_row = True
            self.cells = []
        elif self.in_row and tag in {"td", "th"}:
            self.in_cell = True
            self.cell_text = []
            self.cell_links = []
        elif self.in_row and self.in_cell and tag == "a":
            href = dict(attrs).get("href")
            self.in_anchor = True
            self.current_link = {"href": href or "", "text": []}
            self.cell_links.append(self.current_link)

    def handle_data(self, data):
        if self.in_row and self.in_cell:
            self.cell_text.append(data)
            if self.in_anchor and self.current_link is not None:
                self.current_link["text"].append(data)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag == "a":
            self.in_anchor = False
            self.current_link = None
        elif tag in {"td", "th"} and self.in_row and self.in_cell:
            self.cells.append({
                "text": " ".join("".join(self.cell_text).split()),
                "links": self.cell_links,
            })
            self.in_cell = False
        elif tag == "tr" and self.in_row:
            if self.cells:
                self.rows.append(self.cells)
            self.in_row = False
            self.in_cell = False


def _native_day_from_text(value: str) -> str | None:
    match = re.search(
        r"\b(?:Published\s+on\s*)?(\d{1,2}[\s-]+[A-Za-z]{3,9}[\s-]+\d{4})\b",
        value,
        re.IGNORECASE,
    )
    if not match:
        return None
    for fmt in ("%d %B %Y", "%d %b %Y", "%d-%b-%Y", "%d-%B-%Y"):
        try:
            normalized = match.group(1).replace("-", " ")
            parse_fmt = fmt.replace("-", " ")
            return datetime.strptime(normalized, parse_fmt).date().isoformat()
        except ValueError:
            pass
    return None


class _GenericOfficialPageProbe(HTMLParser):
    """Count same-publisher links and nearby native dates without retaining bodies."""
    VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input",
                 "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = [{"tag": "document", "attrs": {}, "children": [], "text": []}]
        self.script_srcs = []
        self.anchor_count = 0
        self.date_text_count = 0
        self.jsonld_count = 0

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if tag.lower() == "script":
            src = attr.get("src")
            if src:
                self.script_srcs.append(src)
            if "ld+json" in str(attr.get("type", "")).lower():
                self.jsonld_count += 1
        node = {"tag": tag.lower(), "attrs": attr, "children": [], "text": []}
        self.stack[-1]["children"].append(node)
        if tag.lower() == "a" and attr.get("href"):
            self.anchor_count += 1
        if tag.lower() not in self.VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag.lower() not in self.VOID_TAGS:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self.stack:
            self.stack[-1]["text"].append(data)
            if _native_day_from_text(data):
                self.date_text_count += 1

    def handle_endtag(self, tag):
        tag = tag.lower()
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index]["tag"] == tag:
                del self.stack[index:]
                return

    @staticmethod
    def text_content(node):
        parts = list(node.get("text", []))
        for child in node.get("children", []):
            parts.append(_GenericOfficialPageProbe.text_content(child))
        return " ".join(" ".join(parts).split())

    def dated_same_publisher_links(self, page_url):
        page_host = urlparse(page_url).hostname
        rows = []

        def visit(node, ancestors):
            next_ancestors = ancestors + [node]
            if node.get("tag") == "a":
                href = node.get("attrs", {}).get("href")
                title = self.text_content(node)
                absolute = worker.urljoin(page_url, str(href or ""))
                parsed = urlparse(absolute)
                if (
                    parsed.scheme == "https"
                    and parsed.hostname == page_host
                    and title
                    and title.casefold() not in {"view", "view details", "details", "read more"}
                ):
                    for container in reversed(next_ancestors[:-1]):
                        nearby = self.text_content(container)
                        day = _native_day_from_text(nearby)
                        if day and len(nearby) <= 2500:
                            # Reject dates far away from the title in a broad page container.
                            pos_title = nearby.casefold().find(title.casefold())
                            pos_day = nearby.find(day)
                            if pos_title >= 0 and pos_day >= 0 and abs(pos_title-pos_day) <= 800:
                                rows.append((title, absolute, day))
                                break
            for child in node.get("children", []):
                visit(child, next_ancestors)

        visit(self.stack[0], [])
        unique = {}
        for title, url, day in rows:
            unique[url] = (title, url, day)
        return list(unique.values())


def probe_india_mines_press_release_page() -> dict:
    candidates = (
        ("mines_content_press_release", "https://mines.gov.in/content/press-release"),
        ("mines_webportal_press_release", "https://mines.gov.in/webportal/press-release"),
        ("mines_gazette_notifications", "https://mines.gov.in/webportal/gazette-notifications"),
        ("mines_webportal_news", "https://mines.gov.in/webportal/news"),
        ("gsi_home_recent_documents", "https://gsi.gov.in/?v=1.0.24"),
        ("gsi_home", "https://gsi.gov.in/home/"),
    )
    endpoint_results = []
    # Separate official issuer from PIB: GSI is an attached office of the
    # Ministry of Mines. Only Atom metadata is read; no video/media payload.
    gsi_feed_url = "https://www.youtube.com/feeds/videos.xml?channel_id=UCoFiGeQoYPP-mJzRPgAwsfw"
    try:
        gsi_status, gsi_raw = fetch(
            gsi_feed_url,
            "application/atom+xml, application/xml;q=0.9, */*;q=0.5",
        )
        if not 200 <= gsi_status < 300:
            endpoint_results.append({
                "endpoint": "gsi_official_youtube_atom",
                "state": "UNAVAILABLE",
                "http_status": gsi_status,
            })
        else:
            gsi_feed = worker.feedparser.parse(gsi_raw)
            valid = []
            for entry in gsi_feed.entries:
                stamp = getattr(entry, "published_parsed", None)
                if stamp is not None:
                    try:
                        published = datetime(*stamp[:6], tzinfo=timezone.utc)
                        if 2020 <= published.year <= datetime.now(timezone.utc).year + 1:
                            valid.append((entry, published))
                    except (TypeError, ValueError, OverflowError):
                        pass
            gsi_terms = re.compile(
                r"\\b(critical minerals?|rare[- ]earths?|lithium|cobalt|nickel|"
                r"graphite|tungsten|mineral exploration|mineral resource|"
                r"mineral discovery|geological survey|mineral potential)\\b",
                re.IGNORECASE,
            )
            relevant = sum(
                1 for entry, _ in valid
                if gsi_terms.search(str(getattr(entry, "title", "")))
            )
            latest = max((published for _, published in valid), default=None)
            endpoint_results.append({
                "endpoint": "gsi_official_youtube_atom",
                "state": "PASS" if relevant else ("QUIET_STALE" if valid else "NO_NATIVE_DATES"),
                "http_status": gsi_status,
                "entries": len(gsi_feed.entries),
                "native_dated_entries": len(valid),
                "critical_minerals_relevant_titles": relevant,
                "latest_publication": latest.isoformat() if latest else None,
                "metadata_only": True,
            })
    except Exception as exc:
        endpoint_results.append({
            "endpoint": "gsi_official_youtube_atom",
            "state": "UNAVAILABLE",
            "error": str(exc).split(":")[0][:100],
        })
    for source_id, url in candidates:
        try:
            status, raw = fetch(url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5")
            if not 200 <= status < 300:
                endpoint_results.append({
                    "endpoint": source_id, "state": "UNAVAILABLE", "http_status": status,
                })
                continue
            parser = _GenericOfficialPageProbe()
            parser.feed(raw.decode("utf-8", errors="replace"))
            parser.close()
            # The Ministry site renders its visible press-release table through
            # an Angular bundle. Inspect same-origin main bundle strings for a
            # first-party JSON endpoint; do not scrape or persist article bodies.
            endpoint_candidates = []
            for asset in parser.script_srcs:
                if "main" not in asset or not asset.endswith(".js"):
                    continue
                asset_url = worker.urljoin(url, asset)
                if urlparse(asset_url).hostname != urlparse(url).hostname:
                    continue
                try:
                    asset_status, asset_raw = fetch(asset_url, "application/javascript,*/*;q=0.5")
                    if 200 <= asset_status < 300 and len(asset_raw) <= 3_000_000:
                        js = asset_raw.decode("utf-8", errors="replace")
                        for match in re.finditer(r"""["']([^"'\\]{1,240})["']""", js):
                            value = match.group(1)
                            low = value.casefold()
                            if any(term in low for term in ("api/", "/api", "pressrelease", "press-release", "publication", "announcement")):
                                parsed_value = urlparse(value)
                                candidate_path = parsed_value.path if parsed_value.scheme else value.split("?")[0]
                                if candidate_path.startswith("/") and not candidate_path.startswith("//"):
                                    endpoint_candidates.append(candidate_path[:180])
                except Exception:
                    pass
            endpoint_candidates = sorted(set(endpoint_candidates))[:30]
            dated = parser.dated_same_publisher_links(url)
            relevant_terms = (
                "critical mineral", "strategic mineral", "rare earth", "lithium",
                "cobalt", "nickel", "graphite", "gallium", "germanium",
                "mineral exploration", "mineral block", "mineral auction",
                "mineral value chain", "mineral security", "mining reform",
                "mineral targeting", "resource assessment",
            )
            relevant = sum(
                1 for title, _, _ in dated
                if any(term in title.casefold() for term in relevant_terms)
            )
            endpoint_results.append({
                "endpoint": source_id,
                "state": "DATED_LINKS" if dated else "PAGE_REACHABLE_NO_DATED_LINKS",
                "http_status": status,
                "bytes": len(raw),
                "anchor_count": parser.anchor_count,
                "native_date_text_count": parser.date_text_count,
                "jsonld_blocks": parser.jsonld_count,
                "script_asset_count": len(parser.script_srcs),
                "candidate_api_paths": endpoint_candidates,
                "dated_same_publisher_links": len(dated),
                "critical_minerals_relevant_titles": relevant,
                "latest_publication_day": max((item[2] for item in dated), default=None),
                "script_assets": [
                    urlparse(worker.urljoin(url, src)).path[:160]
                    for src in parser.script_srcs[:8]
                ],
            })
        except Exception as exc:
            endpoint_results.append({
                "endpoint": source_id,
                "state": "UNAVAILABLE",
                "error": str(exc).split(":")[0][:100],
            })
    accepted = [
        row for row in endpoint_results
        if row["state"] == "DATED_LINKS"
        and row["critical_minerals_relevant_titles"] > 0
    ]
    return {
        "source_id": "india_official_mines_replacement_candidates",
        "state": "PASS" if accepted else "NO_DATED_OFFICIAL_LISTING",
        "accepted_publishers": [row["endpoint"] for row in accepted],
        "endpoints": endpoint_results,
        "rights_note": "Use first-party Ministry/GSI metadata only with publisher attribution; third-party document contents and any GSI report reproduction require separate rights review.",
    }


def probe_mining_media_alternatives() -> dict:
    candidates = (
        ("mining_technology_main_rss", "https://www.mining-technology.com/feed/"),
        ("mining_technology_news_rss", "https://www.mining-technology.com/news/feed/"),
        ("mining_journal_rss", "https://www.mining-journal.com/feeds/rss/most-popular"),
        ("mining_journal_rss", "https://www.mining-journal.com/feeds/rss/most-popular"),
        ("businesswire_natural_resources_rss", "https://feed.businesswire.com/rss/home/?rss=G1QFDERJXkJeGFNYXQ=="),
        ("mining_weekly_latest_news_rss", "https://www.miningweekly.com/page/latest-news/feed"),
    )
    results = []
    now = datetime.now(timezone.utc)
    for source_id, url in candidates:
        try:
            status, raw = fetch(url, "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5")
            if not 200 <= status < 300:
                results.append({"source_id": source_id, "state": "UNAVAILABLE", "http_status": status})
                continue
            parsed = worker.feedparser.parse(raw)
            dated = []
            invalid_dates = 0
            for entry in parsed.entries:
                stamp = getattr(entry, "published_parsed", None)
                if stamp is None:
                    continue
                try:
                    published = datetime(*stamp[:6], tzinfo=timezone.utc)
                except (TypeError, ValueError, OverflowError):
                    invalid_dates += 1
                    continue
                if published.year < 2020 or published > now + __import__("datetime").timedelta(days=1):
                    invalid_dates += 1
                    continue
                dated.append((entry, published))
            # Keep probe relevance identical to the production private-D1
            # mining title gate; a generic "mining" headline is not a critical
            # minerals candidate.
            keyword_re = re.compile(
                r"\b(?:critical minerals?|critical materials?|strategic minerals?|"
                r"rare[- ]earths?|lithium|cobalt|nickel|graphite|copper|gallium|"
                r"germanium|tungsten|antimony|manganese|vanadium|niobium|tantalum|"
                r"bauxite|alumina|potash|phosphate|tin|titanium|uranium|fluorspar|"
                r"lynas|mp materials|mineral processing|ore processing|battery metals?|"
                r"permanent magnets?|mineral offtake|copper mine)\b",
                re.IGNORECASE,
            )
            relevant = sum(
                1 for entry, _ in dated
                if keyword_re.search(str(getattr(entry, "title", "")))
            )
            latest = max((published for _, published in dated), default=None)
            recent_relevant = sum(
                1 for entry, published in dated
                if keyword_re.search(str(getattr(entry, "title", "")))
                and (now - published).total_seconds() <= 72 * 3600
            )
            if not parsed.entries:
                state = "EMPTY_FEED"
            elif not dated:
                state = "NO_VALID_NATIVE_DATES"
            elif relevant == 0:
                state = "NO_RELEVANT_MINING_HEADLINES"
            else:
                state = "PASS" if recent_relevant else "QUIET_STALE"
            results.append({
                "source_id": source_id,
                "state": state,
                "http_status": status,
                "entries": len(parsed.entries),
                "native_dated_entries": len(dated),
                "invalid_or_implausible_dates": invalid_dates,
                "mineral_or_mining_title_count": relevant,
                "fresh_relevant_within_72h": recent_relevant,
                "latest_native_publication": latest.isoformat() if latest else None,
            })
        except Exception as exc:
            results.append({
                "source_id": source_id,
                "state": "UNAVAILABLE",
                "error": str(exc).split(":")[0][:100],
            })
    usable = sum(1 for row in results if row["state"] in {"PASS", "QUIET_STALE"})
    fresh = sum(1 for row in results if row.get("fresh_relevant_within_72h", 0) > 0)
    return {
        "source_id": "mining_media_alternative_candidates",
        "state": "PASS" if usable else "FAIL",
        "usable_candidates": usable,
        "fresh_within_72h_candidates": fresh,
        "candidates": results,
        "rights_scope": "discovery_metadata_only_no_article_body_or_paid_eligibility",
    }


def probe_xinhua() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "xinhua_english_china_rss")
    status, raw = fetch(source["url"], "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5")
    require_2xx(status, source["source_id"])
    entries = worker.parse_xinhua_china_index_entries(raw, source["url"])
    if not entries:
        raise RuntimeError("xinhua_official_index_no_parseable_dated_entries")
    if any(urlparse(item["link"]).hostname != "english.news.cn" for item in entries):
        raise RuntimeError("xinhua_entry_escaped_official_host")
    dated = [
        item for item in entries
        if isinstance(item.get("published"), str)
        and re.fullmatch(r"20\d{2}-\d{2}-\d{2}", item["published"])
    ]
    if len(dated) != len(entries):
        raise RuntimeError("xinhua_entry_missing_native_publication_day")
    recent_96h = [
        item for item in dated
        if date_is_recent(item["published"], 3)
    ]
    latest_day = max(item["published"] for item in dated)
    if not recent_96h:
        # The publisher's current index is reachable and fully parsed, but
        # currently has no item inside the worker's 96-hour date-only window.
        # This is a healthy quiet/stale observation, not a parser failure.
        # The worker's freshness gate emits zero candidates and never replays
        # these old posts as new content.
        return {
            "source_id": source["source_id"], "state": "QUIET_STALE",
            "http_status": status, "entries": len(entries),
            "native_day_precision_entries": len(dated),
            "latest_publication_day": latest_day,
            "recent_worker_window_entries": 0,
            "stale_entries_rejected": len(dated),
            "ingest_new_items": 0,
            "stale_items_replayed": False,
        }
    return {
        "source_id": source["source_id"], "state": "PASS",
        "http_status": status, "entries": len(entries),
        "native_day_precision_entries": len(dated),
        "latest_publication_day": latest_day,
        "recent_worker_window_entries": len(recent_96h),
        "stale_items_replayed": False,
    }


def probe_eu_council() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "eu_council_press_rss")
    checks = []
    for transport, url in (
        ("rss", str(source["url"])),
        ("rss_alternate", str(source.get("alternate_feed_url") or "")),
    ):
        if not url:
            continue
        status, raw = fetch(url, "application/rss+xml, application/xml;q=0.9, */*;q=0.5")
        checks.append({"transport": transport, "http_status": status})
        if not 200 <= status < 300:
            continue
        try:
            entries, _mode = worker.parse_rss_entries(raw, url)
        except Exception:
            entries = []
        dated = [
            item for item in entries
            if isinstance(item.get("published"), str)
            and re.fullmatch(r"20\d{2}-\d{2}-\d{2}", item["published"])
        ]
        if dated:
            return {
                "source_id": source["source_id"], "state": "PASS",
                "endpoint_checks": checks, "transport": transport,
                "entries": len(entries), "native_day_precision_entries": len(dated),
                "latest_publication_day": max(item["published"] for item in dated),
            }

    page_url = str(source["fallback_url"])
    page_status, page_raw = fetch(page_url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5")
    checks.append({"transport": "official_page_fallback", "http_status": page_status})
    if 200 <= page_status < 300:
        entries = worker.parse_official_page_fallback(source, page_raw, page_url)
        dated = [
            item for item in entries
            if isinstance(item.get("published"), str)
            and re.fullmatch(r"20\d{2}-\d{2}-\d{2}", item["published"])
        ]
        if dated and not any(item.get("published_parsed") for item in dated):
            return {
                "source_id": source["source_id"], "state": "PASS",
                "endpoint_checks": checks, "transport": "official_page_fallback",
                "entries": len(entries), "native_day_precision_entries": len(dated),
                "latest_publication_day": max(item["published"] for item in dated),
            }

    if len(checks) == 3 and all(item["http_status"] == 403 for item in checks):
        if source.get("ingest_enabled") is not False:
            raise RuntimeError("eu_council_all_official_endpoints_403_source_not_disabled")
        return {
            "source_id": source["source_id"], "state": "BLOCKED",
            "endpoint_checks": checks,
            "reason": "PUBLISHER_HTTP_403_REQUIRES_ALLOWLIST",
            "ingest_enabled": False, "publisher_allowlist_required": True,
        }
    raise RuntimeError("eu_council_has_no_accessible_native_dated_endpoint")


def probe_bis_fallback() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "bis_rss_media_releases")
    page_url = str(source["fallback_url"])
    status, raw = fetch(page_url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5")
    require_2xx(status, "bis_media_fallback")
    entries = worker.parse_official_page_fallback(source, raw, page_url)
    if not entries:
        raise RuntimeError("bis_media_fallback_has_no_parseable_entries")
    if any("<" in item.get("title", "") or ">" in item.get("title", "") for item in entries):
        raise RuntimeError("bis_media_fallback_headline_contains_markup")
    return {"source_id": source["source_id"], "state": "PASS", "http_status": status,
            "parsed_entries": len(entries), "parser": "NewsPageParser_html_entities_single_decode"}


def probe_govuk() -> dict:
    source = next(x for x in worker.DEFAULT_RSS_FEEDS if x["source_id"] == "uk_fcdo_ogl_official_atom")
    status, raw = fetch(source["url"], "application/atom+xml, application/xml;q=0.9, */*;q=0.5")
    require_2xx(status, source["source_id"])
    entries, mode = worker.parse_rss_entries(raw, source["url"])
    if not entries:
        raise RuntimeError("govuk_atom_has_no_entries")
    before = sum(1 for item in entries if item.get("published"))
    observed = []

    def content_api_fetcher(api_url: str):
        payload = worker._fetch_govuk_content_json_sync(api_url)
        if isinstance(payload, dict) and isinstance(payload.get("first_published_at"), str):
            observed.append(payload["first_published_at"])
        return payload

    enriched = worker.enrich_govuk_atom_first_published_at(entries, source["url"], fetcher=content_api_fetcher, max_lookups=10)
    after = sum(1 for item in entries if item.get("published"))
    if enriched <= 0 or after <= before or enriched != len(observed):
        raise RuntimeError("govuk_content_api_first_published_at_not_used")
    return {"source_id": source["source_id"], "state": "PASS", "http_status": status,
            "atom_entries": len(entries), "first_published_at_enriched": enriched,
            "parser_mode": mode, "native_field": "first_published_at"}


def main() -> None:
    results, failures, blocked = [], [], []
    for probe in (probe_india_mines_press_release_page, probe_mining_media_alternatives, probe_pib, probe_mining, probe_xinhua, probe_eu_council, probe_bis_fallback, probe_govuk):
        source_id = probe.__name__.replace("probe_", "")
        try:
            result = probe()
            results.append(result)
            if result.get("state") == "BLOCKED":
                blocked.append(source_id)
        except Exception as exc:
            failures.append({"source_id": source_id, "error": str(exc).split(":")[0][:120]})
            results.append({"source_id": source_id, "state": "FAIL"})
    print(json.dumps({
        "schema": "geomacro.rss-upstream-live-probe.v1",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "probes": results, "failed_count": len(failures),
        "blocked_count": len(blocked), "blocked_sources": blocked,
        "failures": failures, "secrets_used": False,
        "proxy_or_user_agent_evasion": False,
    }, separators=(",", ":"), sort_keys=True))
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()

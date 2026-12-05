import { GLOBAL_COUNTRY_ALIASES } from "./paid-risk-gate-geopolitics-matrix";

type FeedSpec = { channel: string; url: string; region?: "ASIA" | "EU" | "AFRICA" | "AMER" | "MENA" };

const CORE_FEEDS: Readonly<Record<"geopolitics" | "macro_fx" | "critical_minerals", readonly FeedSpec[]>> = {
  geopolitics: [
    { channel: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { channel: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml", region: "MENA" },
    { channel: "DW World", url: "https://rss.dw.com/rdf/rss-en-world", region: "EU" },
    { channel: "France 24", url: "https://www.france24.com/en/rss", region: "EU" },
    { channel: "UN Peace & Security", url: "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml" },
    { channel: "gCaptain Maritime", url: "https://gcaptain.com/feed/" },
    { channel: "Splash247 Maritime", url: "https://splash247.com/feed/" },
  ],
  macro_fx: [
    { channel: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
    { channel: "DW Business", url: "https://rss.dw.com/rdf/rss-en-bus", region: "EU" },
    { channel: "CNBC World", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362" },
    { channel: "WTO News", url: "https://www.wto.org/library/rss/latest_news_e.xml" },
    { channel: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml", region: "AMER" },
    { channel: "ECB Press", url: "https://www.ecb.europa.eu/rss/press.html", region: "EU" },
    { channel: "Bank of England", url: "https://www.bankofengland.co.uk/rss/news", region: "EU" },
  ],
  critical_minerals: [
    { channel: "US EIA", url: "https://www.eia.gov/rss/press_rss.xml", region: "AMER" },
    { channel: "OilPrice", url: "https://oilprice.com/rss/main" },
    { channel: "WTO News", url: "https://www.wto.org/library/rss/latest_news_e.xml" },
    { channel: "gCaptain Maritime", url: "https://gcaptain.com/feed/" },
    { channel: "Splash247 Maritime", url: "https://splash247.com/feed/" },
    { channel: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  ],
};

const CONTINENTAL_FEEDS: Readonly<Record<"ASIA" | "EU" | "AFRICA" | "AMER" | "MENA", readonly FeedSpec[]>> = {
  ASIA: [
    { channel: "NHK World", url: "https://www3.nhk.or.jp/rss/news/cat0.xml" },
    { channel: "CNA World", url: "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6311" },
    { channel: "Economic Times Markets", url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms" },
    { channel: "Yonhap News", url: "https://en.yna.co.kr/RSS/news.xml" },
    { channel: "ABC Australia", url: "https://www.abc.net.au/news/feed/51120/rss.xml" },
  ],
  EU: [
    { channel: "Euronews", url: "https://www.euronews.com/rss?format=mrss" },
    { channel: "ECB Press", url: "https://www.ecb.europa.eu/rss/press.html" },
    { channel: "Bank of England", url: "https://www.bankofengland.co.uk/rss/news" },
  ],
  AFRICA: [
    { channel: "AllAfrica", url: "https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf" },
    { channel: "UN News Africa", url: "https://news.un.org/feed/subscribe/en/news/region/africa/feed/rss.xml" },
    { channel: "Africanews", url: "https://www.africanews.com/feed/rss" },
  ],
  AMER: [
    { channel: "MercoPress", url: "https://en.mercopress.com/rss/" },
    { channel: "UN News Americas", url: "https://news.un.org/feed/subscribe/en/news/region/americas/feed/rss.xml" },
    { channel: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml" },
  ],
  MENA: [
    { channel: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
    { channel: "UN Peace & Security", url: "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml" },
    { channel: "Splash247 Maritime", url: "https://splash247.com/feed/" },
  ],
};

const REGION_BY_ISO3: Readonly<Record<string, "ASIA" | "EU" | "AFRICA" | "AMER" | "MENA">> = {
  IND: "ASIA", CHN: "ASIA", JPN: "ASIA", KOR: "ASIA", AUS: "ASIA", IDN: "ASIA", TWN: "ASIA", SGP: "ASIA",
  MYS: "ASIA", THA: "ASIA", VNM: "ASIA", PHL: "ASIA", PAK: "ASIA", BGD: "ASIA", LKA: "ASIA", KAZ: "ASIA",
  UZB: "ASIA", MNG: "ASIA", MMR: "ASIA", KHM: "ASIA", LAO: "ASIA", PRK: "ASIA", AFG: "ASIA", HKG: "ASIA", NZL: "ASIA",
  DEU: "EU", GBR: "EU", FRA: "EU", ITA: "EU", ESP: "EU", NLD: "EU", POL: "EU", BEL: "EU", SWE: "EU", NOR: "EU",
  AUT: "EU", IRL: "EU", CHE: "EU", RUS: "EU", UKR: "EU", BLR: "EU", ROU: "EU", BGR: "EU", GRC: "EU", PRT: "EU",
  DNK: "EU", FIN: "EU", CZE: "EU", HUN: "EU", SVK: "EU", HRV: "EU", SRB: "EU", TUR: "EU",
  ZAF: "AFRICA", EGY: "AFRICA", NGA: "AFRICA", KEN: "AFRICA", COD: "AFRICA", ZMB: "AFRICA", MAR: "AFRICA", DZA: "AFRICA",
  ETH: "AFRICA", GHA: "AFRICA", TZA: "AFRICA", AGO: "AFRICA", MOZ: "AFRICA", NAM: "AFRICA", ZWE: "AFRICA", GIN: "AFRICA",
  MDG: "AFRICA", SEN: "AFRICA", CIV: "AFRICA", CMR: "AFRICA", SDN: "AFRICA", SSD: "AFRICA", SOM: "AFRICA", MLI: "AFRICA",
  BFA: "AFRICA", NER: "AFRICA", LBY: "AFRICA", TUN: "AFRICA",
  USA: "AMER", CAN: "AMER", MEX: "AMER", BRA: "AMER", ARG: "AMER", CHL: "AMER", COL: "AMER", PER: "AMER",
  PAN: "AMER", ECU: "AMER", VEN: "AMER", CUB: "AMER", NIC: "AMER", DOM: "AMER", CRI: "AMER",
  SAU: "MENA", ARE: "MENA", ISR: "MENA", IRN: "MENA", IRQ: "MENA", QAT: "MENA", KWT: "MENA", OMN: "MENA",
  JOR: "MENA", LBN: "MENA", SYR: "MENA", YEM: "MENA",
};

function cleanXmlText(raw: string): string {
  return raw.replace(/<!\[CDATA\[|\]\]>/gu, "").replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ").trim();
}

export async function fetchPaidLiveGlobalNewsWire(input: {
  category: "geopolitics" | "macro_fx" | "critical_minerals";
  countryIso3: string;
  fetcher: typeof fetch;
  limit?: number;
}) {
  const iso = input.countryIso3.toUpperCase();
  const region = REGION_BY_ISO3[iso] ?? "EU";
  const baseFeeds = CORE_FEEDS[input.category] ?? CORE_FEEDS.geopolitics;
  const regionalFeeds = CONTINENTAL_FEEDS[region] ?? [];
  const seenUrls = new Set<string>();
  const feeds = [...regionalFeeds, ...baseFeeds].filter((f) => {
    if (seenUrls.has(f.url)) return false;
    seenUrls.add(f.url);
    return true;
  }).slice(0, 10);

  const aliases = (GLOBAL_COUNTRY_ALIASES[iso] ?? [iso]).map((a) => a.toUpperCase());
  const limit = input.limit ?? 5;

  const results = await Promise.allSettled(
    feeds.map(async (f) => {
      const res = await input.fetcher(f.url, {
        method: "GET",
        redirect: "manual",
        headers: { accept: "application/rss+xml,application/atom+xml,application/xml,text/xml", "user-agent": "GeoMacroRiskGate/1.0" },
        signal: AbortSignal.timeout(1200),
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const items: Array<{ channel: string; title: string; link: string | null; published_at: string | null; country_matched: boolean }> = [];
      for (const m of xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gu)) {
        const block = m[1];
        const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/u);
        const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/u) ?? block.match(/<link[^>]*href=['"]([^'"]+)['"]/u);
        const dateM = block.match(/<(?:pubDate|dc:date|updated|published)>([\s\S]*?)<\/(?:pubDate|dc:date|updated|published)>/u);
        const title = titleM ? cleanXmlText(titleM[1]) : "";
        if (!title) continue;
        const upper = title.toUpperCase();
        const countryMatched = aliases.some((a) => upper.includes(a));
        items.push({
          channel: f.channel,
          title,
          link: linkM ? cleanXmlText(linkM[1]) : null,
          published_at: dateM ? cleanXmlText(dateM[1]) : null,
          country_matched: countryMatched,
        });
        if (items.length >= 12) break;
      }
      return items;
    }),
  );

  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const matched = all.filter((x) => x.country_matched);
  const fallback = all.filter((x) => !x.country_matched);
  return {
    region,
    channels_queried: feeds.map((f) => f.channel),
    country_matched_count: matched.length,
    items: [...matched, ...fallback].slice(0, limit),
  };
}

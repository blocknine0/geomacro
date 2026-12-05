import { GLOBAL_COUNTRY_ALIASES } from "./paid-risk-gate-geopolitics-matrix";

type FeedSpec = { channel: string; url: string };

const FEEDS_BY_CATEGORY: Readonly<Record<"geopolitics" | "macro_fx" | "critical_minerals", readonly FeedSpec[]>> = {
  geopolitics: [
    { channel: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { channel: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
    { channel: "DW World", url: "https://rss.dw.com/rdf/rss-en-world" },
    { channel: "France 24", url: "https://www.france24.com/en/rss" },
    { channel: "UN Peace & Security", url: "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml" },
    { channel: "AllAfrica", url: "https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf" },
    { channel: "MercoPress", url: "https://en.mercopress.com/rss/" },
  ],
  macro_fx: [
    { channel: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
    { channel: "DW Business", url: "https://rss.dw.com/rdf/rss-en-bus" },
    { channel: "CNBC World", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362" },
    { channel: "WTO News", url: "https://www.wto.org/library/rss/latest_news_e.xml" },
  ],
  critical_minerals: [
    { channel: "US EIA", url: "https://www.eia.gov/rss/press_rss.xml" },
    { channel: "OilPrice", url: "https://oilprice.com/rss/main" },
    { channel: "WTO News", url: "https://www.wto.org/library/rss/latest_news_e.xml" },
    { channel: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  ],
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
  const feeds = FEEDS_BY_CATEGORY[input.category] ?? FEEDS_BY_CATEGORY.geopolitics;
  const aliases = (GLOBAL_COUNTRY_ALIASES[input.countryIso3.toUpperCase()] ?? [input.countryIso3.toUpperCase()]).map((a) => a.toUpperCase());
  const limit = input.limit ?? 5;

  const results = await Promise.allSettled(
    feeds.map(async (f) => {
      const res = await input.fetcher(f.url, {
        method: "GET",
        redirect: "manual",
        headers: { accept: "application/rss+xml,application/xml,text/xml", "user-agent": "GeoMacroRiskGate/1.0" },
        signal: AbortSignal.timeout(1200),
      });
      if (!res.ok) return [];
      const xml = await res.text();
      const items: Array<{ channel: string; title: string; link: string | null; published_at: string | null; country_matched: boolean }> = [];
      for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gu)) {
        const block = m[1];
        const titleM = block.match(/<title>([\s\S]*?)<\/title>/u);
        const linkM = block.match(/<link>([\s\S]*?)<\/link>/u);
        const dateM = block.match(/<(?:pubDate|dc:date)>([\s\S]*?)<\/(?:pubDate|dc:date)>/u);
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
    channels_queried: feeds.map((f) => f.channel),
    country_matched_count: matched.length,
    items: [...matched, ...fallback].slice(0, limit),
  };
}

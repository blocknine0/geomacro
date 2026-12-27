import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "config/seo-agent.json");

function decodeEntities(value) {
  // Decode only entities present in the original input. A single pass prevents
  // nested values such as "&amp;lt;" from being decoded twice.
  return String(value || "").replace(/&(?:amp|quot|apos|lt|gt|#\d+);/gi, entity => {
    const normalized = entity.toLowerCase();
    const named = {
      "&amp;": "&",
      "&quot;": '"',
      "&apos;": "'",
      "&lt;": "<",
      "&gt;": ">",
    };
    if (Object.hasOwn(named, normalized)) return named[normalized];
    const codePoint = Number(normalized.slice(2, -1));
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
      ? String.fromCodePoint(codePoint)
      : entity;
  });
}

function removeBlockTag(html, tagName) {
  const lower = html.toLowerCase();
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;
  let out = "";
  let pos = 0;
  while (pos < html.length) {
    const start = lower.indexOf(openToken, pos);
    if (start === -1) {
      out += html.slice(pos);
      break;
    }
    const nextChar = lower[start + openToken.length] || "";
    if (nextChar && !/[\s>/]/.test(nextChar)) {
      out += html.slice(pos, start + openToken.length);
      pos = start + openToken.length;
      continue;
    }
    out += html.slice(pos, start) + " ";
    const endTag = lower.indexOf(closeToken, start + openToken.length);
    if (endTag === -1) break;
    const endClose = lower.indexOf(">", endTag + closeToken.length);
    pos = endClose === -1 ? html.length : endClose + 1;
  }
  return out;
}

function stripMarkup(value) {
  const withoutExecutableBlocks = removeBlockTag(removeBlockTag(String(value || ""), "script"), "style");
  return decodeEntities(withoutExecutableBlocks
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ").trim());
}

function parseAttributes(tag) {
  const attrs = {};
  const body = tag.replace(/^<[a-z][^\s/>]*/i, "").replace(/\/?\s*>$/, "");
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of body.matchAll(pattern)) {
    attrs[String(match[1]).toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

export function parseSitemap(xml, canonicalOrigin) {
  const origin = new URL(canonicalOrigin);
  if (origin.protocol !== "https:") throw new Error("SEO_CANONICAL_ORIGIN_MUST_USE_HTTPS");
  const urls = [];
  for (const match of String(xml).matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
    const url = new URL(decodeEntities(match[1].trim()));
    if (url.protocol !== "https:" || url.origin !== origin.origin || url.username || url.password) {
      throw new Error("SEO_SITEMAP_CONTAINS_NON_CANONICAL_ORIGIN");
    }
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/internal/")) {
      throw new Error("SEO_SITEMAP_CONTAINS_DISALLOWED_PATH");
    }
    url.hash = "";
    if (!urls.includes(url.toString())) urls.push(url.toString());
  }
  if (!urls.length) throw new Error("SEO_SITEMAP_HAS_NO_URLS");
  return urls;
}

export function extractPageSignals(html, pageUrl) {
  const source = String(html || "");
  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const meta = {};
  for (const match of source.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const key = String(attrs.name || attrs.property || "").toLowerCase();
    if (key) meta[key] = attrs.content || "";
  }

  let canonical = null;
  for (const match of source.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    if (String(attrs.rel || "").toLowerCase().split(/\s+/).includes("canonical") && attrs.href) {
      try { canonical = new URL(attrs.href, pageUrl).toString(); } catch { canonical = "INVALID"; }
      break;
    }
  }

  const h1 = [...source.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map(match => stripMarkup(match[1])).filter(Boolean);
  const images = [...source.matchAll(/<img\b[^>]*>/gi)].map(match => parseAttributes(match[0]));
  const jsonLdTypes = [];
  for (const match of source.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const value = JSON.parse(match[1]);
      const nodes = Array.isArray(value?.["@graph"]) ? value["@graph"] : [value];
      for (const node of nodes) {
        const type = node?.["@type"];
        if (Array.isArray(type)) jsonLdTypes.push(...type.filter(x => typeof x === "string"));
        else if (typeof type === "string") jsonLdTypes.push(type);
      }
    } catch {
      jsonLdTypes.push("INVALID_JSON_LD");
    }
  }

  const text = stripMarkup(source);
  const title = stripMarkup(titleMatch?.[1] || "");
  const description = String(meta.description || "").trim();
  return {
    url: pageUrl,
    title,
    title_length: title.length,
    description,
    description_length: description.length,
    canonical,
    h1_count: h1.length,
    h1: h1.slice(0, 3),
    image_count: images.length,
    images_missing_alt: images.filter(image => !Object.hasOwn(image, "alt")).length,
    images_empty_alt: images.filter(image => Object.hasOwn(image, "alt") && !String(image.alt).trim()).length,
    json_ld_types: [...new Set(jsonLdTypes)].sort(),
    visible_text_word_count: text ? text.split(/\s+/).length : 0,
    checks: {
      title_present: Boolean(title),
      title_length_heuristic: title.length >= 30 && title.length <= 65,
      description_present: Boolean(description),
      description_length_heuristic: description.length >= 70 && description.length <= 170,
      canonical_present: Boolean(canonical),
      canonical_matches_url: canonical === pageUrl,
      exactly_one_h1: h1.length === 1,
      all_images_have_alt_attribute: images.every(image => Object.hasOwn(image, "alt")),
      structured_data_present: jsonLdTypes.length > 0 && !jsonLdTypes.includes("INVALID_JSON_LD"),
      substantive_text_present: text.split(/\s+/).filter(Boolean).length >= 100,
    },
  };
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function runSeoAudit({ config, fetchImpl = fetch } = {}) {
  if (!config) throw new Error("SEO_AGENT_CONFIG_REQUIRED");
  const origin = new URL(config.canonical_origin);
  if (origin.protocol !== "https:") throw new Error("SEO_CANONICAL_ORIGIN_MUST_USE_HTTPS");
  const sitemap = new URL(config.sitemap_path, origin);
  if (sitemap.origin !== origin.origin || sitemap.protocol !== "https:") {
    throw new Error("SEO_SITEMAP_URL_MUST_USE_CANONICAL_ORIGIN");
  }
  const sitemapUrl = sitemap.toString();
  const sitemapResponse = await fetchImpl(sitemapUrl, {
    headers: { accept: "application/xml,text/xml", "user-agent": config.crawler.user_agent },
    signal: AbortSignal.timeout(config.crawler.timeout_ms),
  });
  if (!sitemapResponse.ok) throw new Error(`SEO_SITEMAP_HTTP_${sitemapResponse.status}`);
  const sitemapFinalUrl = new URL(sitemapResponse.url || sitemapUrl);
  if (sitemapFinalUrl.origin !== origin.origin) throw new Error("SEO_SITEMAP_REDIRECTED_OFF_CANONICAL_ORIGIN");
  const urls = parseSitemap(await sitemapResponse.text(), origin.origin).slice(0, config.crawler.max_urls);

  const pages = await mapLimit(urls, config.crawler.concurrency, async url => {
    try {
      const response = await fetchImpl(url, {
        redirect: "follow",
        headers: { accept: "text/html,application/xhtml+xml", "user-agent": config.crawler.user_agent },
        signal: AbortSignal.timeout(config.crawler.timeout_ms),
      });
      const finalUrl = new URL(response.url || url);
      if (finalUrl.origin !== origin.origin) throw new Error("SEO_CRAWL_REDIRECTED_OFF_CANONICAL_ORIGIN");
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok) return { url, http_status: response.status, content_type: contentType, error: "HTTP_ERROR" };
      if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        return { url, http_status: response.status, content_type: contentType, error: "NON_HTML_CONTENT" };
      }
      const html = await response.text();
      if (Buffer.byteLength(html, "utf8") > config.crawler.max_html_bytes) {
        return { url, http_status: response.status, content_type: contentType, error: "HTML_SIZE_LIMIT_EXCEEDED" };
      }
      return { http_status: response.status, content_type: contentType, ...extractPageSignals(html, url) };
    } catch (error) {
      return { url, error: error instanceof Error ? error.message : "FETCH_FAILED" };
    }
  });

  const titleCounts = new Map();
  const descriptionCounts = new Map();
  for (const page of pages) {
    if (page.title) titleCounts.set(page.title, (titleCounts.get(page.title) || 0) + 1);
    if (page.description) descriptionCounts.set(page.description, (descriptionCounts.get(page.description) || 0) + 1);
  }
  for (const page of pages) {
    if (page.title && titleCounts.get(page.title) > 1) page.checks.duplicate_title = true;
    if (page.description && descriptionCounts.get(page.description) > 1) page.checks.duplicate_description = true;
  }

  const failed = pages.filter(page => page.error || page.http_status !== 200).length;
  return {
    schema_version: "geomacro.seo-audit.v1",
    generated_at: new Date().toISOString(),
    canonical_origin: origin.origin,
    mode: "read-only",
    sitemap: { url: sitemapUrl, discovered_url_count: urls.length, crawled_url_count: pages.length },
    summary: {
      pages_http_or_fetch_failed: failed,
      pages_with_missing_title: pages.filter(page => page.checks && !page.checks.title_present).length,
      pages_with_missing_description: pages.filter(page => page.checks && !page.checks.description_present).length,
      pages_with_canonical_issue: pages.filter(page => page.checks && (!page.checks.canonical_present || !page.checks.canonical_matches_url)).length,
      pages_with_heading_issue: pages.filter(page => page.checks && !page.checks.exactly_one_h1).length,
      images_missing_alt: pages.reduce((sum, page) => sum + (page.images_missing_alt || 0), 0),
      pages_without_structured_data: pages.filter(page => page.checks && !page.checks.structured_data_present).length,
      pages_with_thin_text_heuristic: pages.filter(page => page.checks && !page.checks.substantive_text_present).length,
      pages_with_duplicate_title: [...titleCounts.values()].filter(count => count > 1).reduce((sum, count) => sum + count, 0),
      pages_with_duplicate_description: [...descriptionCounts.values()].filter(count => count > 1).reduce((sum, count) => sum + count, 0),
    },
    pages,
    guardrails: config.guardrails,
    limitations: [
      "This is a technical crawl audit, not a Google ranking or keyword-difficulty measurement.",
      "Title and description length checks are heuristics, not Google ranking rules.",
      "No full page body, raw HTML, credentials, customer data or upstream source data is stored; only SEO signals are retained.",
      "No website files are modified and no external posts or submissions are published.",
    ],
  };
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const report = await runSeoAudit({ config });
  const outPath = path.resolve(ROOT, process.argv.find(arg => arg.startsWith("--out="))?.slice(6) || config.report_path);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(report.summary, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : "SEO_AUDIT_FAILED");
    process.exitCode = 1;
  });
}

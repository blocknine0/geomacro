const SKIP_PREFIXES = ["/api/", "/.well-known/", "/assets/", "/_"];
const STATIC_EXT = /\.(?:json|js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|xml|txt|woff2?|map)$/iu;
const SKIP_TAGS = new Set(["script", "style", "noscript", "svg", "template"]);
const BLOCK_END_TAGS = new Set(["p", "div", "section", "article", "header", "footer", "tr", "ul", "ol", "table", "h1", "h2", "h3", "h4"]);
const ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
};

export function wantsMarkdownResponse(request: Request): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const accept = request.headers.get("accept")?.toLowerCase() ?? "";
  if (!accept.includes("text/markdown")) return false;
  const { pathname } = new URL(request.url);
  if (SKIP_PREFIXES.some((p) => pathname.startsWith(p))) return false;
  if (STATIC_EXT.test(pathname)) return false;
  return true;
}

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(?:nbsp|amp|lt|gt|quot|#39|#x27);/giu, (m) => ENTITY_MAP[m.toLowerCase()] ?? m);
}

function extractHref(attrs: string): string {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/iu.exec(attrs);
  return m ? (m[1] ?? m[2] ?? "").trim() : "";
}

export function htmlToMarkdown(html: string): string {
  const out: string[] = [];
  let pageTitle = "";
  let inTitle = false;
  let titleBuf = "";
  let skipTag: string | null = null;
  let inMain = false;
  const hasMain = /<main[\s>]/iu.test(html);
  let anchorHref: string | null = null;
  let anchorText = "";

  let i = 0;
  while (i < html.length) {
    if (html[i] === "<") {
      const close = html.indexOf(">", i + 1);
      if (close < 0) break;
      const rawTag = html.slice(i + 1, close).trim();
      i = close + 1;

      if (!rawTag || rawTag.startsWith("!") || rawTag.startsWith("?")) continue;
      const isClosing = rawTag.startsWith("/");
      const tagBody = isClosing ? rawTag.slice(1).trim() : rawTag;
      const spaceIdx = tagBody.search(/[\s/]/u);
      const tagName = (spaceIdx < 0 ? tagBody : tagBody.slice(0, spaceIdx)).toLowerCase();
      const attrs = spaceIdx < 0 ? "" : tagBody.slice(spaceIdx);

      if (tagName === "title") {
        if (!isClosing) {
          inTitle = true;
          titleBuf = "";
        } else {
          inTitle = false;
          pageTitle = decodeHtmlEntities(titleBuf).trim();
        }
        continue;
      }

      if (skipTag) {
        if (isClosing && tagName === skipTag) skipTag = null;
        continue;
      }
      if (!isClosing && SKIP_TAGS.has(tagName)) {
        if (!rawTag.endsWith("/")) skipTag = tagName;
        continue;
      }

      if (hasMain && tagName === "main") {
        inMain = !isClosing;
        continue;
      }
      if (hasMain && !inMain) continue;

      if (tagName === "a") {
        if (!isClosing) {
          anchorHref = extractHref(attrs);
          anchorText = "";
        } else {
          const clean = decodeHtmlEntities(anchorText).replace(/\s+/gu, " ").trim();
          if (clean && anchorHref) out.push(`[${clean}](${anchorHref})`);
          else if (clean) out.push(clean);
          anchorHref = null;
          anchorText = "";
        }
        continue;
      }

      if (!isClosing) {
        if (tagName === "h1") out.push("\n# ");
        else if (tagName === "h2") out.push("\n## ");
        else if (tagName === "h3") out.push("\n### ");
        else if (tagName === "h4") out.push("\n#### ");
        else if (tagName === "li") out.push("\n- ");
        else if (tagName === "br" || tagName === "hr") out.push("\n");
        else if (tagName === "td" || tagName === "th") out.push(" | ");
      } else if (BLOCK_END_TAGS.has(tagName)) {
        out.push("\n");
      }
      continue;
    }

    const nextTag = html.indexOf("<", i);
    const textChunk = html.slice(i, nextTag < 0 ? html.length : nextTag);
    i = nextTag < 0 ? html.length : nextTag;

    if (inTitle) {
      titleBuf += textChunk;
    } else if (!skipTag && (!hasMain || inMain)) {
      if (anchorHref !== null) anchorText += textChunk;
      else out.push(textChunk);
    }
  }

  const lines = decodeHtmlEntities(out.join(""))
    .split(/\r?\n/u)
    .map((line) => line.replace(/[ \t]{2,}/gu, " ").trim())
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""));

  let md = lines.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
  if (pageTitle && !md.startsWith(`# ${pageTitle}`)) {
    md = `# ${pageTitle}\n\n${md}`;
  }
  return `${md}\n`;
}

export function buildMarkdownResponse(html: string, method: string, originalHeaders: Headers): Response {
  const markdown = htmlToMarkdown(html);
  const headers = new Headers(originalHeaders);
  headers.set("content-type", "text/markdown; charset=utf-8");
  headers.set("vary", "Accept");
  headers.set("x-markdown-tokens", String(Math.max(1, Math.ceil(markdown.length / 4))));
  headers.delete("content-length");
  return new Response(method === "HEAD" ? null : markdown, {
    status: 200,
    headers,
  });
}


const AGENT_LINK_HEADER = [
  '</openapi-x402.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  '</.well-known/x402>; rel="payment"; type="application/json"',
  '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"',
  '</.well-known/agent-registration.json>; rel="agent-registration"; type="application/json"',
  '</auth.md>; rel="service-meta"; type="text/markdown"',
].join(", ");

export function withAgentLinkHeaders(response: Response, request: Request): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return response;
  const { pathname } = new URL(request.url);
  if (SKIP_PREFIXES.some((p) => pathname.startsWith(p)) || STATIC_EXT.test(pathname)) return response;
  if (response.status >= 400) return response;
  const headers = new Headers(response.headers);
  if (!headers.has("link")) {
    headers.set("link", AGENT_LINK_HEADER);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

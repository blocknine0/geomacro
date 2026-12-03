const SKIP_PREFIXES = ["/api/", "/.well-known/", "/assets/", "/_"];
const STATIC_EXT = /\.(?:json|js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|xml|txt|woff2?|map)$/iu;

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
  return input
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'");
}

export function htmlToMarkdown(html: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/iu.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]*>/gu, "").trim()) : "";

  let body = html;
  const mainMatch = /<main\b[^>]*>([\s\S]*?)<\/main>/iu.exec(html);
  if (mainMatch) body = mainMatch[1];

  body = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/giu, "")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/giu, "")
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/giu, "")
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/giu, "\n# $1\n\n")
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/giu, "\n## $1\n\n")
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/giu, "\n### $1\n\n")
    .replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/giu, "\n#### $1\n\n")
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/giu, (_m, href, text) => {
      const cleanText = text.replace(/<[^>]*>/gu, "").trim();
      return cleanText ? `[${cleanText}](${href})` : "";
    })
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/giu, "\n- $1")
    .replace(/<(?:br|hr)\b[^>]*\/?>/giu, "\n")
    .replace(/<\/(?:p|div|section|article|header|footer|tr|ul|ol|table)>/giu, "\n")
    .replace(/<t[dh]\b[^>]*>/giu, " | ")
    .replace(/<[^>]+>/gu, " ");

  const lines = decodeHtmlEntities(body)
    .split(/\r?\n/u)
    .map((line) => line.replace(/[ \t]{2,}/gu, " ").trim())
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""));

  let md = lines.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
  if (title && !md.startsWith(`# ${title}`)) {
    md = `# ${title}\n\n${md}`;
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

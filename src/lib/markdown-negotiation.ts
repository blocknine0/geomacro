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
  '</.well-known/agent-skills/index.json>; rel="agent-skills"',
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


export const AUTH_MD_CONTENT = [
  "# auth.md - GeoMacro Agent Registration & Authentication",
  "",
  "GeoMacro is an autonomous, agent-native pre-execution Risk Gate API.",
  "",
  "## Agent Registration",
  "",
  "- **Permissionless x402 Access (No Registration Required)**: AI agents can register identity optionally on-chain via ERC-8004 (Base Identity Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`, GeoMacro Agent ID `1233018`) or call endpoints immediately with zero account signup.",
  "- **No OAuth / CAPTCHA / Password Flow**: Agents do not need to create user accounts or complete browser forms to register or sign in.",
  "- **Enterprise / Monthly Pack Registration**: Organizations requesting pre-paid monthly packs (`$15`, `$30`, `$60`) can register via `https://geomacro.live/pricing` or `support@geomacro.live`.",
  "",
  "## Sign In & Credentials (x402 Payment Settlement)",
  "",
  "1. Send an unauthenticated request to `GET https://geomacro.live/api/v1/payments/usdc-risk-gate` (Base `eip155:8453`, Polygon `eip155:137`, Arc `eip155:5042`) or `GET https://geomacro.live/api/v1/payments/xlayer-risk-gate` (X Layer `eip155:196`).",
  "2. Receive `HTTP 402 Payment Required` with supported assets (`USDC`, `USDt0`) and exact price.",
  "3. Sign the x402 authorization credential and retry with `PAYMENT-SIGNATURE` / `X-PAYMENT` to receive the Ed25519-signed GeoMacro Risk Object (GRO).",
  "",
  "## Scopes & Pricing Tiers",
  "",
  "- `FOCUSED` (`$0.05` / `5` credits): Rapid country/category pulse and baseline signal check.",
  "- `STANDARD` (`$0.15` / `15` credits): Signed GeoMacro Risk Object (`GRO`) with `corroboration_verified` status.",
  "- `COMPLEX` (`$0.25` / `25` credits): Extended multi-corridor / complex risk assessment.",
  "- **Insufficient evidence**: `$0` (no charge when evidence is insufficient).",
  "",
  "## Discovery Endpoints",
  "",
  "- OpenAPI Spec: `https://geomacro.live/openapi-x402.json`",
  "- x402 Discovery: `https://geomacro.live/.well-known/x402`",
  "- MCP Server (`13` tools): `https://geomacro.live/api/mcp` and `https://geomacro.live/.well-known/mcp/server-card.json`",
  "- ERC-8004 Agent Registration: `https://geomacro.live/.well-known/agent-registration.json`",
  "",
].join("\n");

export function maybeServeAuthMd(request: Request): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname } = new URL(request.url);
  if (pathname !== "/auth.md") return null;
  return new Response(request.method === "HEAD" ? null : AUTH_MD_CONTENT, {
    status: 200,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "cache-control": "public, max-age=300",
      "link": AGENT_LINK_HEADER,
    },
  });
}


export const GEOMACRO_SKILL_MD = [
  "---",
  "name: geomacro-risk-gate",
  "description: Query signed geopolitical, macroeconomic/FX, and critical-minerals pre-execution risk gates via x402 pay-per-call USDC/USDt0 settlement.",
  "---",
  "# GeoMacro Risk Gate Skill",
  "",
  "Use GeoMacro before executing cross-border treasury, trade, or commodity actions across 100+ countries.",
  "",
  "## Endpoints",
  "- Base / Polygon / Arc (USDC): `GET https://geomacro.live/api/v1/payments/usdc-risk-gate`",
  "- X Layer (USDt0 / USDC): `GET https://geomacro.live/api/v1/payments/xlayer-risk-gate`",
  "- MCP Server (13 tools): `https://geomacro.live/api/mcp`",
  "- OpenAPI Spec: `https://geomacro.live/openapi-x402.json`",
  "",
  "## Pricing",
  "- FOCUSED: `$0.05` (5 credits)",
  "- STANDARD: `$0.15` (15 credits)",
  "- COMPLEX: `$0.25` (25 credits)",
  "- Insufficient evidence: `$0`",
  "- Monthly Packs: Starter `$15` (`$18` credit, +20%), Growth `$30` (`$40` credit, +33%, 25% renew rollover), Scale `$60` (`$90` credit, +50%, 25% renew rollover); unified credit pool, `resale_permitted: false`, `execution_authorized: false`, copyright Geomacro.",
  "",
].join("\n");

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function maybeServeAgentSkills(request: Request): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname } = new URL(request.url);
  if (pathname === "/.well-known/agent-skills/geomacro-risk-gate/SKILL.md") {
    return new Response(request.method === "HEAD" ? null : GEOMACRO_SKILL_MD, {
      status: 200,
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  }
  if (pathname === "/.well-known/agent-skills/index.json") {
    const digest = await sha256Hex(GEOMACRO_SKILL_MD);
    const body = JSON.stringify({
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: [
        {
          name: "geomacro-risk-gate",
          type: "skill-md",
          description: "Query signed geopolitical, macroeconomic/FX, and critical-minerals pre-execution risk gates via x402 pay-per-call USDC/USDt0 settlement.",
          url: "/.well-known/agent-skills/geomacro-risk-gate/SKILL.md",
          digest: `sha256:${digest}`,
        },
      ],
    }, null, 2) + "\n";
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  }
  return null;
}

export const CANONICAL_RISK_GATE_PRICING = Object.freeze({
  FOCUSED: "0.05",
  STANDARD: "0.15",
  COMPLEX: "0.25",
  insufficient_evidence: "0",
  monthly_packs: {
    starter: { price_usd: 15, credit_usd: 18, bonus_pct: 20 },
    growth: { price_usd: 30, credit_usd: 40, bonus_pct: 33, renew_rollover_pct: 25 },
    scale: { price_usd: 60, credit_usd: 90, bonus_pct: 50, renew_rollover_pct: 25 }
  }
});

const LISTING_PATHS = new Set([
  "/.well-known/agent.json",
  "/.well-known/x402",
  "/.well-known/x402.json",
  "/openapi-x402.json",
  "/openapi.json",
  "/llms.txt"
]);

export async function syncPublishedListingResponse(request: Request, response: Response): Promise<Response> {
  const url = new URL(request.url);
  const ct = (response.headers.get("content-type") ?? "").toLowerCase();
  const isHtml = ct.includes("text/html");
  if (request.method !== "GET" || response.status !== 200 || (!LISTING_PATHS.has(url.pathname) && !isHtml)) {
    return response;
  }
  const raw = await response.text();
  let updated = raw
    .replaceAll("$0.15-$0.30", "$0.05-$0.25")
    .replaceAll("$0.15 BASIC / $0.20 STANDARD / $0.30 COMPLEX", "$0.05 FOCUSED / $0.15 STANDARD / $0.25 COMPLEX")
    .replaceAll("$0.15 / $0.20 / $0.30", "$0.05 / $0.15 / $0.25")
    .replaceAll("BASIC $0.15, STANDARD $0.20, COMPLEX $0.30", "FOCUSED $0.05, STANDARD $0.15, COMPLEX $0.25")
    .replaceAll("$0.15 BASIC, $0.20 STANDARD, or $0.30 COMPLEX", "$0.05 FOCUSED, $0.15 STANDARD, or $0.25 COMPLEX")
    .replaceAll("Focused · BASIC · 0.15 USDC / 15 credits", "Focused · FOCUSED · 0.05 USDC / 5 credits")
    .replaceAll("Standard · 0.20 USDC / 20 credits", "Standard · 0.15 USDC / 15 credits")
    .replaceAll("Complex multi-source · 0.30 USDC / 30 credits", "Complex multi-source · 0.25 USDC / 25 credits")
    .replaceAll("Focused (BASIC) 15 credits ($0.15)", "Focused (FOCUSED) 5 credits ($0.05)")
    .replaceAll("Standard 20 credits ($0.20)", "Standard 15 credits ($0.15)")
    .replaceAll("Complex multi-source (COMPLEX) 30 credits ($0.30)", "Complex multi-source (COMPLEX) 25 credits ($0.25)")
    .replaceAll("1,500 credits", "1,800 credits (+20% bonus)")
    .replaceAll("3,000 credits", "4,000 credits (+33% bonus)")
    .replaceAll("6,000 credits", "9,000 credits (+50% bonus)")
    .replaceAll('"BASIC": "0.15"', '"FOCUSED": "0.05"')
    .replaceAll('"STANDARD": "0.20"', '"STANDARD": "0.15"')
    .replaceAll('"COMPLEX": "0.30"', '"COMPLEX": "0.25"')
    .replaceAll('"basic_focused": "0.15"', '"basic_focused": "0.05"')
    .replaceAll('"standard": "0.20"', '"standard": "0.15"')
    .replaceAll('"complex_full": "0.30"', '"complex_full": "0.25"')
    .replaceAll('"150000"', '"50000"')
    .replaceAll('"200000"', '"150000"')
    .replaceAll('"300000"', '"250000"');

  if (url.pathname === "/.well-known/agent.json") {
    try {
      const card = JSON.parse(updated);
      card.capabilities = card.capabilities && typeof card.capabilities === "object" ? card.capabilities : {};
      const exts = Array.isArray(card.capabilities.extensions) ? card.capabilities.extensions : [];
      if (!exts.some((e: { uri?: string }) => String(e?.uri ?? "").includes("ap2"))) {
        exts.push({
          uri: "https://github.com/google-agentic-commerce/ap2/tree/v0.1",
          description: "Supports Agent Payments Protocol (AP2) and permissionless x402 USDC settlement",
          required: false
        });
      }
      card.capabilities.extensions = exts;
      card.monthly_packs = CANONICAL_RISK_GATE_PRICING.monthly_packs;
      updated = JSON.stringify(card, null, 2);
    } catch {
      // keep text-synced response if JSON parse fails
    }
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(updated, { status: response.status, statusText: response.statusText, headers });
}

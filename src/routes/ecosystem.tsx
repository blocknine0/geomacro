import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, Clock, Layers, ShieldCheck } from "lucide-react";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Ecosystem & Verified Presence · GeoMacro Live";
const DESCRIPTION =
  "Verified live integrations, partner directories, MCP registries, and discovery specs for GeoMacro Live Risk Gate. Independent automated Risk Gate API, not affiliated with BCA Research.";
const URL = "https://geomacro.live/ecosystem";

const TRUST_METRICS = [
  { label: "OpenSSF Scorecard", value: "7.4 / 10", sub: "10/10 SAST, Fuzzing & Vulnerabilities" },
  { label: "Self-Assessed Cloud Trust", value: "CAIQ v4.1.0", sub: "CSA STAR Level 1 self-assessment listed · Dec 14, 2026" },
  { label: "Direct x402 v2 Networks", value: "5 Configured", sub: "Base, Polygon, Arc, X Layer & BNB Smart Chain · settlement gated" },
];

const FEATURED_SIGNALS = [
  {
    name: "OKX.AI A2MCP Marketplace (#16453)",
    tag: "Live",
    role: "Approved AI agent listing supporting X Layer $0.05 USDC x402 calls.",
    href: "https://www.okx.ai/agents",
  },
  {
    name: "Circle Agent Marketplace",
    tag: "Live",
    role: "x402 agent marketplace listing with free finds and $0.05 USDC Risk Gate.",
    href: "https://agents.circle.com/services/geomacro",
  },
  {
    name: "Circle Alliance Partner Directory",
    tag: "Member",
    role: "Listed in the Circle Alliance directory (membership only, non-endorsing).",
    href: "https://partners.circle.com/partner/geomacro",
  },
  {
    name: "Self-Assessed Cloud Trust (CAIQ v4.1.0)",
    tag: "Listed",
    role: "CSA STAR Level 1 CAIQ v4.1.0 self-assessment listing; this is not an independent certification.",
    href: "https://cloudsecurityalliance.org/star/registry",
  },
];

const LIVE_LISTINGS = [
  { name: "Agent-Tools.cloud", role: "Verified A2A Agent Directory Listing", href: "https://agent-tools.cloud" },
  { name: "AltHunt Comparison", role: "GeoMacro Live Risk Gate vs Tavily", href: "https://althunt.io/compare/geomacro-live-risk-gate-vs-tavily" },
  { name: "APIs.io OpenAPI Index", role: "Machine-Readable APIs.json & OpenAPI", href: "https://apis.io/providers/geomacro-live/" },
  { name: "Circle Agent Marketplace", role: "Live x402 Agent Marketplace · Free Finds + $0.05 USDC Risk Gate", href: "https://agents.circle.com/services/geomacro" },
  { name: "Circle Alliance Partner Directory", role: "Circle Alliance Member Directory Listing", href: "https://partners.circle.com/partner/geomacro" },
  { name: "Self-Assessed Cloud Trust (CAIQ v4.1.0)", role: "CSA STAR Level 1 self-assessment listed · Dec 14, 2026 · not an independent certification", href: "https://cloudsecurityalliance.org/star/registry" },
  { name: "DoraHacks BUIDL", role: "Verified Build #49179", href: "https://dorahacks.io/buidl/49179" },
  { name: "GitHub CodeQL & CI Audits", role: "Automated Security Scans & Open Audit Trail", href: "https://github.com/blocknine0/geomacro/actions" },
  { name: "GitHub Open Source", role: "Public Engine, Schemas & Audit Logs", href: "https://github.com/blocknine0/geomacro" },
  { name: "Glama MCP Directory", role: "Ownership Verified · 100% Uptime Probe", href: "https://glama.ai" },
  { name: "MCPCost Live Probe", role: "HTTP 200 · 13 Tools Verified", href: "https://geomacro.live/api/mcp" },
  { name: "MCPRush, Apify, RapidAPI & Open-402", role: "Live MCP, Actor, REST & x402 v2 Distribution", href: "https://geomacro.live/pricing" },
  { name: "MCPServers.org", role: "13-Tool MCP Server Listing", href: "https://mcpservers.org/servers/geomacro-live-risk-gate" },
  { name: "Moltbook Agent Network", role: "Verified Agent @geomacroriskgate", href: "https://www.moltbook.com/u/geomacroriskgate" },
  { name: "npm (geomacro-risk-gate-mcp@1.2.0)", role: "880+ Week-1 Installs · 3-Call Free Demo Fallback", href: "https://www.npmjs.com/package/geomacro-risk-gate-mcp" },
  { name: "OKX.AI A2MCP Marketplace (#16453)", role: "Live AI Agent Listing · X Layer $0.05 USDC", href: "https://www.okx.ai/agents" },
  { name: "OpenSSF Scorecard (7.4/10)", role: "10/10 SAST, Fuzzing, Vulnerabilities & Dangerous-Workflow", href: "https://scorecard.dev/viewer/?uri=github.com/blocknine0/geomacro" },
  { name: "Stork.AI MCP Directory", role: "Verified Liveness · 13 Tools · streamable-http", href: "https://geomacro.live/api/mcp" },
];

const IN_REVIEW = [
  { name: "Alchemy Dapp Store", status: "Submitted · Base & Polygon" },
  { name: "awesome-x402 Directory", status: "PR #1 Open" },
  { name: "Open-402 Verified Registry", status: "PR #96 Open · agent.json v1.4 Live" },
];

const MACHINE_SPECS = [
  { label: "/pricing", desc: "x402 & Pack Checkout" },
  { label: "/openapi-x402.json", desc: "OpenAPI 3.1 Spec" },
  { label: "/apis.json", desc: "APIs.io Discovery" },
  { label: "/llms.txt", desc: "LLM Agent Manifest" },
  { label: "/.well-known/agent.json", desc: "Open-402 v1.4 Tier 2 Manifest" },
];

function formatDisplayUrl(href: string) {
  return href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

export const Route = createFileRoute("/ecosystem")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: EcosystemPage,
});

function EcosystemPage() {
  return (
    <EditorialPage
      eyebrow="Verified Ecosystem & Presence"
      title="Where GeoMacro is verified."
      intro="Public registries, security posture, and live distribution across institutional and agent marketplaces for GeoMacro Live Risk Gate."
      items={[
        { title: "Store & API", text: "Compare FOCUSED ($0.05), STANDARD ($0.15), COMPLEX ($0.25), and one-time credit packs.", href: "/pricing", label: "Open Store & API" },
        { title: "Risk Gate Proof Snapshot & Blog", text: "Inspect live findings-feed observations and clearly labeled archived fallback snapshots.", href: "/blog", label: "View Proof Snapshot" },
        { title: "Documentation", text: "Read MCP tool contracts, x402 headers, and Ed25519 verification rules.", href: "/docs", label: "Read Docs" },
        { title: "Partnerships", text: "Discuss custom corridors, SLAs, or institutional distribution.", href: "/contact", label: "Contact Pallab Das" },
      ]}
      note="Circle Alliance listing reflects membership only. It does not mean Circle endorses Geomacro. GeoMacro Live (geomacro.live) is an independent automated Risk Gate and x402/MCP API operated by Pallab Das, not affiliated with BCA Research."
    >
      <div className="space-y-10">
        <section aria-label="Verification summary">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card/95 p-5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Verified Live</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">{LIVE_LISTINGS.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Directories, registries &amp; live audits</p>
            </div>
            {TRUST_METRICS.map((metric) => (
              <div key={metric.label} className="rounded-2xl border border-border bg-card/95 p-5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{metric.label}</p>
                <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">{metric.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{metric.sub}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
              <h2 className="text-lg font-semibold tracking-tight text-foreground">Key Institutional &amp; Marketplace Signals</h2>
            </div>
            <span className="font-mono text-xs text-muted-foreground">Independently verifiable</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {FEATURED_SIGNALS.map((item) => (
              <a
                key={item.name}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col justify-between gap-3 rounded-2xl border border-primary/25 bg-card p-5 transition-colors hover:border-primary/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                      {item.name}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-500">
                      <CheckCircle2 className="h-3 w-3" aria-hidden />
                      {item.tag}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.role}</p>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono text-muted-foreground group-hover:text-primary group-hover:underline">
                    {formatDisplayUrl(item.href)}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
                </div>
              </a>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">All Live Verified Directories</h2>
            <span className="font-mono text-xs text-muted-foreground">{LIVE_LISTINGS.length} listings · A-Z</span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-border/60">
            <ul className="grid gap-px md:grid-cols-2">
              {LIVE_LISTINGS.map((item) => (
                <li key={item.name} className="bg-card/95">
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex h-full flex-col justify-between gap-2.5 p-5 transition-colors hover:bg-card"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                          aria-hidden
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.role}</p>
                    </div>
                    <span className="truncate font-mono text-[11px] text-muted-foreground group-hover:text-primary group-hover:underline">
                      {formatDisplayUrl(item.href)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden />
              <h2 className="text-lg font-semibold tracking-tight text-foreground">Complementary Risk Gates</h2>
            </div>
            <span className="font-mono text-xs text-muted-foreground">Macro + micro coverage</span>
          </div>

          <div className="rounded-2xl border border-border bg-card/95 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href="https://xsi-ai.com/?ref=geomacro"
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-primary"
              >
                XSI-AI - EU supplier-payment screen
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/70 group-hover:text-primary" aria-hidden />
              </a>
              <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                Independent provider · Micro-level
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              XSI-AI - EU supplier-payment screen (https://xsi-ai.com/?ref=geomacro | POST https://api.xsi-ai.com/v1/supplier-payment-screen-eu): advisory micro-level allow/review/block check of EU supplier, IBAN, company and EU/OFAC/UK sanctions alignment, with Ed25519-signed proof, $0.009/call via x402 (USDC on Base), no account or API key. Limits: advisory only, not KYB or payment authorization; UN sanctions, IBAN holder name and UBOs remain unknown.
            </p>
          </div>
        </section>

        <section aria-labelledby="payment-availability-heading">
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 id="payment-availability-heading" className="text-lg font-semibold tracking-tight text-foreground">Payment availability</h2>
            <span className="font-mono text-xs text-muted-foreground">Cross-border USD · prelaunch</span>
          </div>
          <a href="/pricing" className="group flex flex-col justify-between gap-2 rounded-2xl border border-border bg-card/95 p-5 transition-colors hover:border-primary/50">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-foreground group-hover:text-primary">PayPal Business (Cross-Border International USD)</span>
              <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">Not yet enabled</span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">Cross-border USD only. India domestic payments are not supported by PayPal. Checkout remains unavailable until merchant onboarding and settlement controls are verified.</p>
            <span className="font-mono text-[11px] text-primary underline underline-offset-2">Review payment status on /pricing</span>
          </a>
        </section>
        <div className="grid gap-8 lg:grid-cols-2">
          <section>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">Submitted &amp; In Review</h2>
              <span className="font-mono text-xs text-muted-foreground">A-Z</span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-border bg-card/95">
              <ul className="divide-y divide-border/60">
                {IN_REVIEW.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-foreground">
                      <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{item.name}</span>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{item.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">Machine Discovery</h2>
              <span className="font-mono text-xs text-muted-foreground">Public specs</span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-border bg-border/60">
              <div className="grid gap-px sm:grid-cols-2">
                {MACHINE_SPECS.map((spec) => (
                  <a
                    key={spec.label}
                    href={spec.label}
                    className="group flex items-center justify-between bg-card/95 px-5 py-4 transition-colors hover:bg-card"
                  >
                    <div>
                      <p className="font-mono text-xs font-medium text-foreground transition-colors group-hover:text-primary">
                        {spec.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{spec.desc}</p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 group-hover:text-primary" aria-hidden />
                  </a>
                ))}
              </div>
              <div className="mt-px flex items-center justify-between bg-card/95 px-5 py-3">
                <span className="text-xs text-muted-foreground">Independent comparison</span>
                <a href="https://althunt.io/compare/geomacro-live-risk-gate-vs-tavily" target="_blank" rel="noopener">
                  <img
                    src="https://althunt.io/api/badge/geomacro-live-risk-gate-vs-tavily.svg?style=featured&theme=dark"
                    alt="Featured on AltHunt"
                    width={156}
                    height={34}
                  />
                </a>
              </div>
            </div>
          </section>
        </div>
      </div>
    </EditorialPage>
  );
}

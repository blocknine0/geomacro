import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, CheckCircle2, Clock } from "lucide-react";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Ecosystem & Verified Presence · GeoMacro Live";
const DESCRIPTION =
  "Verified live integrations, partner directories, MCP registries, and discovery specs for GeoMacro Live Risk Gate. Independent automated Risk Gate API, not affiliated with BCA Research.";
const URL = "https://geomacro.live/ecosystem";

const LIVE_LISTINGS = [
  { name: "Dodo Payments (Card / Apple Pay / UPI)", role: "Live Global Card, Apple Pay & UPI Checkout", href: "https://geomacro.live/pricing" },
  { name: "Circle Agent Marketplace", role: "Live x402 Agent Marketplace · Free Finds + $0.05 USDC Risk Gate", href: "https://agents.circle.com/services/geomacro" },
  { name: "Circle Alliance Partner Directory", role: "Circle Alliance Member Directory Listing", href: "https://partners.circle.com/partner/geomacro" },
  { name: "GitHub CodeQL & CI Audits", role: "Automated Security Scans & Open Audit Trail", href: "https://github.com/blocknine0/geomacro/actions" },
  { name: "APIs.io OpenAPI Index", role: "Machine-Readable APIs.json & OpenAPI", href: "https://apis.io/providers/geomacro-live/" },
  { name: "MCPServers.org", role: "13-Tool MCP Server Listing", href: "https://mcpservers.org/servers/geomacro-live-risk-gate" },
  { name: "Glama MCP Directory", role: "Ownership Verified · 100% Uptime Probe", href: "https://glama.ai" },
  { name: "MCPCost Live Probe", role: "HTTP 200 · 13 Tools Verified", href: "https://geomacro.live/api/mcp" },
  { name: "Stork.AI MCP Directory", role: "Verified Liveness · 13 Tools · streamable-http", href: "https://www.stork.ai/mcp/io-github-blocknine0-geomacro" },
  { name: "Agent-Tools.cloud", role: "Verified A2A Agent Directory Listing", href: "https://agent-tools.cloud/a2a/agents/geomacro-agent" },
  { name: "DoraHacks BUIDL", role: "Verified Build #49179", href: "https://dorahacks.io/build/49179" },
  { name: "Moltbook Agent Network", role: "Verified Agent @geomacroriskgate", href: "https://www.moltbook.com/u/geomacroriskgate" },
  { name: "GitHub Open Source", role: "Public Engine, Schemas & Audit Logs", href: "https://github.com/blocknine0/geomacro" },
  { name: "AltHunt Comparison", role: "GeoMacro Live Risk Gate vs Tavily", href: "https://althunt.io/compare/geomacro-live-risk-gate-vs-tavily" },
];

const IN_REVIEW = [
  { name: "OKX.AI A2MCP Marketplace (#16453)", status: "QA Review · X Layer $0.05" },
  { name: "Alchemy Dapp Store", status: "Submitted · Base & Polygon" },
  { name: "awesome-x402 Directory", status: "PR #1 Open" },
];

export const Route = createFileRoute("/ecosystem")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { property: "og:image", content: "https://geomacro.live/og-image-v2.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: EcosystemPage,
});

function EcosystemPage() {
  return (
    <EditorialPage
      eyebrow="Verified Ecosystem & Presence"
      title="Where GeoMacro Live is verified."
      intro="Every live directory, partner listing, and machine-discovery endpoint for GeoMacro Live Risk Gate. Pricing and pack checkout live on Store & API."
      items={[
        { title: "Store & API", text: "Compare FOCUSED ($0.05), STANDARD ($0.15), COMPLEX ($0.25), and monthly packs.", href: "/pricing", label: "Open Store & API" },
        { title: "Daily Proof & Blog", text: "Inspect timestamped Risk Gate snapshots against real daily market reactions.", href: "/blog", label: "View Daily Proof" },
        { title: "Documentation", text: "Read MCP tool contracts, x402 headers, and Ed25519 verification rules.", href: "/docs", label: "Read Docs" },
        { title: "Partnerships", text: "Discuss custom corridors, SLAs, or institutional distribution.", href: "/contact", label: "Contact Pallab Das" },
      ]}
      note="Circle Alliance listing reflects membership only; It does not mean Circle endorses Geomacro. GeoMacro Live (geomacro.live) is an independent automated Risk Gate and x402/MCP API operated by Pallab Das, not affiliated with BCA Research."
    >
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card/60 p-6">
          <h2 className="text-lg font-semibold">Live Verified Directories</h2>
          <ul className="mt-4 space-y-3">
            {LIVE_LISTINGS.map((item) => (
              <li key={item.name} className="flex items-start justify-between gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
                    <span>{item.name}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.role}</p>
                </div>
                <a href={item.href} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">
                  Verify <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card/60 p-6">
          <h2 className="text-lg font-semibold">Submitted & In Review</h2>
          <ul className="mt-4 space-y-3">
            {IN_REVIEW.map((item) => (
              <li key={item.name} className="flex items-start justify-between gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Clock className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <span>{item.name}</span>
                </div>
                <span className="shrink-0 rounded-full border border-border px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {item.status}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <a href="https://althunt.io/compare/geomacro-live-risk-gate-vs-tavily" target="_blank" rel="noopener">
              <img src="https://althunt.io/api/badge/geomacro-live-risk-gate-vs-tavily.svg?style=featured&theme=light" alt="Featured on AltHunt" width={168} height={36} />
            </a>
          </div>
          <div className="mt-5 rounded-xl border border-border/60 bg-background/60 p-4 text-xs text-muted-foreground">
            Machine specs live:{" "}
            <Link to="/pricing" className="text-primary hover:underline">/pricing</Link>{" · "}
            <a href="/openapi-x402.json" className="text-primary hover:underline">/openapi-x402.json</a>{" · "}
            <a href="/apis.json" className="text-primary hover:underline">/apis.json</a>{" · "}
            <a href="/llms.txt" className="text-primary hover:underline">/llms.txt</a>
          </div>
        </section>
      </div>
    </EditorialPage>
  );
}

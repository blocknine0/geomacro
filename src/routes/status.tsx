import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Live System Status & Uptime · Geomacro";
const DESCRIPTION =
  "Live health endpoint, Quicksilver Valid8 Top-10 benchmark (100 Healthy, 35ms), x402 multi-chain settlement, and machine discovery status for Geomacro.";
const URL = "https://geomacro.live/status";

export const Route = createFileRoute("/status")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      {
        name: "robots",
        content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
      },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { property: "og:image", content: "https://geomacro.live/og-image-v2.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: StatusPage,
});

function StatusPage() {
  return (
    <EditorialPage
      eyebrow="System Status"
      title="Production endpoints and external probes."
      intro="Real-time health checks, external agent-directory benchmarks, and multi-chain x402 settlement status."
      items={[
        {
          title: "Quicksilver Valid8: Rank #10",
          text: "Scored 100 Healthy with 100% uptime and 35 ms latency across 40,682 indexed agents on the Valid8 leaderboard.",
          href: "https://quicksilveralgo.com/valid8/leaderboard",
          label: "View Valid8 leaderboard",
        },
        {
          title: "Live API Health",
          text: "Inspect real-time service health and runtime availability directly from our production JSON endpoints.",
          href: "/api/health",
          label: "Check /api/health",
        },
        {
          title: "x402 & MCP Endpoints",
          text: "Keyless x402 v2 settlement on Base, Polygon, Arc, X Layer, and BNB Smart Chain alongside 13-tool streamable-http MCP and A2A.",
          href: "/.well-known/agent.json",
          label: "Inspect agent.json v1.4",
        },
        {
          title: "Support & Incident Reports",
          text: "Report latency, endpoint issues, or corridor coverage questions directly to engineering.",
          href: "/contact",
          label: "Contact engineering",
        },
      ]}
      note="Public status reflects live endpoint checks and external directory probes. For custom enterprise SLAs, contact pallab@geomacro.live."
    />
  );
}

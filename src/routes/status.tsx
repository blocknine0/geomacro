import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Live System Status & Uptime · Geomacro";
const DESCRIPTION =
  "Live health endpoint, 5-chain x402 v2 settlement, 13-tool MCP, and machine discovery status for Geomacro.";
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
      intro="Real-time health checks, multi-chain x402 v2 settlement, and machine discovery endpoints."
      items={[
        {
          title: "Live API Health",
          text: "Inspect real-time service health and runtime availability directly from our production JSON endpoints.",
          href: "/api/health",
          label: "Check /api/health",
        },
        {
          title: "x402 & MCP Endpoints",
          text: "Keyless x402 v2 settlement on Base, Polygon, Arc, X Layer, and BNB Smart Chain alongside 15-tool streamable-http MCP and A2A.",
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
      note="Public status reflects live endpoint checks and external directory probes. For custom enterprise SLAs, contact contact@geomacro.live."
    />
  );
}

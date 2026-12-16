import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Contact Geomacro · Pilots, OEM Partnerships, M&A & Support";
const DESCRIPTION =
  "Contact Geomacro for 14-day Risk Gate pilots, $0 upfront OEM and revenue-share partnerships, strategic M&A inquiries, and API/MCP integration support.";
const URL = "https://geomacro.live/contact";

export const Route = createFileRoute("/contact")({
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
  component: ContactPage,
});

function ContactPage() {
  return (
    <EditorialPage
      eyebrow={"Contact"}
      title={"Let’s talk about your workflow."}
      intro={"Sales, support and integration enquiries: contact@geomacro.live (14-day pilots, $0 upfront OEM, M&A & technical support)."}
      items={[
        {
          title: "Product & launch access",
          text: "Tell us which product, geography and delivery format you need. Request a 14-Day Treasury Pilot (5,000 unified credits, Ed25519 receipts).",
          href: "mailto:contact@geomacro.live?subject=GeoMacro%2014-Day%20Pilot",
          label: "Request pilot or launch access",
        },
        {
          title: "OEM & Revenue-Share Partnerships",
          text: "$0 upfront integration for compliance, AML, stablecoin and supply-chain platforms.",
          href: "mailto:contact@geomacro.live?subject=GeoMacro%20OEM%20Partnership",
          label: "Discuss OEM partnership",
        },
        {
          title: "Strategic & M&A Inquiries",
          text: "Direct founder conversation regarding strategic acquisition or full IP licensing.",
          href: "mailto:contact@geomacro.live?subject=GeoMacro%20Strategic%20Inquiry",
          label: "Email founder",
        },
        {
          title: "Support",
          text: "Include the page, time and issue you saw so we can investigate. Covers REST, geomacro-risk-gate-mcp and x402 v2.",
          href: "mailto:contact@geomacro.live?subject=GeoMacro%20Integration%20Support",
          label: "Email support",
        },
      ]}
      note={
        "Do not send private keys, seed phrases or production secrets. Find us on GitHub: github.com/blocknine0/geomacro and X: @GeomacroLive."
      }
    />
  );
}

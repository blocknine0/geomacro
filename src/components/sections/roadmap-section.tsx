import { EditorialPage } from "@/components/editorial-page";

export function RoadmapSection() {
  return (
    <EditorialPage
      eyebrow="Roadmap"
      title="Live in production. Built to scale."
      intro="5-chain x402 v2 Risk Gates (Base, Polygon, Arc, X Layer, BNB Smart Chain), 3-call/day free Risk Gate demo, geomacro-risk-gate-mcp@1.2.0, and 14-day Treasury Pilots are live."
      items={[
        {
          title: "Shipped · 5-Chain Risk Gate & Free Demo",
          text: "Run 3 free checks daily at /risk-gate or integrate geomacro-risk-gate-mcp@1.2.0 with Ed25519 receipts.",
          href: "/risk-gate",
          label: "Try Risk Gate",
        },
        {
          title: "Shipped · 14-Day Treasury Pilot & Packs",
          text: "One-time credit packs that never expire plus a 5,000-credit 14-day cross-border pilot.",
          href: "/pricing",
          label: "Browse Store & Pilot",
        },
        {
          title: "Store & API access",
          text: "Machine-readable product tiers, signed Risk Gates and x402 v2 settlement across 5 EVM chains.",
          href: "/pricing",
          label: "Explore API & Agents",
        },
        {
          title: "Verified Ecosystem & Listings · Live",
          text: "Circle Alliance Partner, npm, Glama, MCPRush, Apify, OpenSSF 7.4/10, and CSA STAR Level 1.",
          href: "/ecosystem",
          label: "View Ecosystem",
        },
      ]}
      note="Each commercial request requires its own eligible evidence result and payment quote. Insufficient evidence returns $0."
    />
  );
}

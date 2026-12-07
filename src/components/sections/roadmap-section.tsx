import { EditorialPage } from "@/components/editorial-page";
export function RoadmapSection() {
  return (
    <EditorialPage
      eyebrow="Roadmap"
      title="Live today. Expanding coverage daily."
      intro="Public intelligence, 4-chain x402 Risk Gates, and verified directory listings are live."
      items={[
        {
          title: "Explore today",
          text: "Read GeoMacro Finds, inspect live observations, and ask a public research question.",
          href: "/intelligence",
          label: "Open intelligence",
        },
        {
          title: "Store catalog",
          text: "Compare structured intelligence products, signed Risk Gates and exact published prices.",
          href: "/pricing",
          label: "Browse Store",
        },
        {
          title: "Store & API access",
          text: "Explore machine-readable product tiers, signed Risk Gates and AI-agent JSON.",
          href: "/pricing",
          label: "Explore API & Agents",
        },
        {
          title: "Verified Ecosystem & Listings · Live",
          text: "Inspect live partner directories, MCP registries, and pending marketplace reviews.",
          href: "/ecosystem",
          label: "View Ecosystem",
        },
      ]}
      note="Each commercial request requires its own eligible evidence result and payment quote. Insufficient evidence returns $0."
    />
  );
}

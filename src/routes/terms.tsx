import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Terms & Conditions | Geomacro";
const DESCRIPTION =
  "Terms and Conditions for GeoMacro Global Risk Gate API, MCP, and one-time credit packs, operated by Pallab Das.";
const URL = "https://geomacro.live/terms";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <EditorialPage
      eyebrow={"Legal · Terms & Conditions"}
      title={"Terms of Service"}
      intro={
        "Geomacro (https://geomacro.live) is owned and operated by Pallab Das (sole proprietor, West Bengal, India). Contact: contact@geomacro.live."
      }
      items={[
        {
          title: "1. Service & Advisory Scope",
          text: "Geomacro provides machine-readable Pre-Execution Risk Gate verdicts and derived risk telemetry across 100+ countries (Geopolitics, Macro / FX, Critical Minerals). All outputs are strictly advisory (execution_authorized: false) and do not constitute financial, investment, or legal advice.",
        },
        {
          title: "2. Pricing, Credits & Checkout",
          text: "Published x402 v2 pilot rates are $0.05 (FOCUSED), $0.15 (STANDARD), and $0.25 (COMPLEX), with INSUFFICIENT_EVIDENCE non-chargeable. The one-time credit-pack catalog is $15 for 1,800 credits, $30 for 4,000 credits, and $60 for 9,000 credits at 1 credit = $0.01 USD; unused credits never expire. Payment methods are subject to the activation status displayed on /pricing. Production real-money checkout remains gated until explicitly authorized.",
        },
        {
          title: "3. Intellectual Property & Restrictions",
          text: "All derived Risk Gate outputs carry copyright_owner: Geomacro. Automated resale, redistribution as a competing raw data feed, or bypassing rate/access controls is prohibited without a separate commercial agreement.",
        },
        {
          title: "4. Contact & Governing Law",
          text: "For billing, compliance, or legal notices, email contact@geomacro.live. Operated by Pallab Das, West Bengal, India.",
          href: "mailto:contact@geomacro.live?subject=Geomacro%20Terms%20Inquiry",
          label: "Contact operator (contact@geomacro.live)",
        },
      ]}
      note={"Last updated: December 26, 2026. Operator: Pallab Das (Geomacro)."}
    />
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Privacy Policy | Geomacro";
const DESCRIPTION =
  "Privacy Policy for GeoMacro Global Risk Gate API, website, and commercial accounts, operated by Pallab Das.";
const URL = "https://geomacro.live/privacy";

export const Route = createFileRoute("/privacy")({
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
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <EditorialPage
      eyebrow={"Legal · Privacy Policy"}
      title={"Privacy Policy"}
      intro={
        "Geomacro is operated by Pallab Das (contact@geomacro.live). We collect only the minimum operational data needed to deliver Risk Gate verdicts and verify payments."
      }
      items={[
        {
          title: "1. Data We Process",
          text: "For account and One-time Credit Pack purchases, we store your email address, API key hash, credit balance, and order references. For keyless x402 calls, we log only payment transaction hashes, network identifiers, payer wallet addresses, and request timestamps.",
        },
        {
          title: "2. Payment Security",
          text: "International USD fiat transactions are handled by PayPal Business (cross-border only; India domestic payments excluded), and crypto payments settle directly on-chain in USDC/USDT or on-chain USDC settlement. Geomacro never receives or stores full credit card numbers or private wallet keys.",
        },
        {
          title: "3. Zero Raw Source Redistribution",
          text: "Geomacro operates a Signal-Only Risk Gate and does not store or republish third-party copyrighted article bodies.",
        },
        {
          title: "4. Your Rights & Deletion Requests",
          text: "You may request access, correction, or deletion of your account email and API key records at any time by emailing contact@geomacro.live.",
          href: "mailto:contact@geomacro.live?subject=Geomacro%20Privacy%20Request",
          label: "Email privacy support",
        },
      ]}
      note={"Last updated: December 5, 2026. Data controller: Pallab Das (Geomacro)."}
    />
  );
}

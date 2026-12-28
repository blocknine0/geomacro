import { createFileRoute } from "@tanstack/react-router";
import { EditorialPage } from "@/components/editorial-page";

const TITLE = "Refund Policy | Geomacro";
const DESCRIPTION =
  "Refund and cancellation policy for GeoMacro One-Time Credit Packs and Risk Gate API calls.";
const URL = "https://geomacro.live/refund";

export const Route = createFileRoute("/refund")({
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
  component: RefundPage,
});

function RefundPage() {
  return (
    <EditorialPage
      eyebrow={"Legal · Refund Policy"}
      title={"Refund Policy"}
      intro={
        "Transparent refund terms for One-Time Credit Packs and pay-per-call Risk Gate deliveries, operated by Pallab Das (contact@geomacro.live)."
      }
      items={[
        {
          title: "1. One-Time Credit Packs (14-Day Refund Window)",
          text: "If you purchase a One-Time Credit Pack ($15, $30, or $60) and have not consumed any credits, you may request a full refund within 14 calendar days of purchase. Duplicate charges or verified billing errors are always refunded in full.",
        },
        {
          title: "2. Pay-Per-Call (x402 USDC / USDt0)",
          text: "Requests that return INSUFFICIENT_EVIDENCE are never billed ($0). Verified, delivered on-chain x402 API responses are final once the Ed25519-signed Risk Gate verdict has been delivered.",
        },
        {
          title: "3. How to Request a Refund",
          text: "Email contact@geomacro.live with your order ID, account email, or transaction hash, or email contact@geomacro.live with your PayPal transaction ID or on-chain transaction hash. Approved refunds are processed within 5 to 7 business days.",
          href: "mailto:contact@geomacro.live?subject=Geomacro%20Refund%20Request",
          label: "Request a refund",
        },
      ]}
      note={"Last updated: December 5, 2026. Operator: Pallab Das (Geomacro)."}
    />
  );
}

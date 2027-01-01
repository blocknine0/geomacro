import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const URL = "https://geomacro.live/critical-minerals-supplier-order-risk-check";
const TITLE = "Critical Minerals Export-Control Check Before a Supplier Order | GeoMacro";
const DESCRIPTION =
  "Review critical mineral export-control, quota, and FEOC flags before a supplier order. Request a signed GeoMacro Risk Gate verdict for the supplier country.";

const FAQS = [
  {
    q: "How can a procurement team check rare earth export controls and FEOC risk before placing a supplier order?",
    a: "Start with GeoMacro's public rare-earths page to see which countries the matrix lists under export controls or quotas and which carry a US IRA FEOC restricted flag, then request a CRITICAL_MINERALS Risk Gate verdict for the supplier country before the purchase order is released. The verdict is advisory, and your team remains responsible for sanctions, legal, and compliance review.",
  },
  {
    q: "What API checks critical mineral export controls and supply risk before a supplier order?",
    a: "GeoMacro Risk Gate exposes a CRITICAL_MINERALS category on one canonical endpoint, POST https://geomacro.live/api/v1/risk-gate, and through its MCP server at https://geomacro.live/api/mcp. Pass the supplier country's ISO3 code and the CRITICAL_MINERALS category. Geopolitics and Macro/FX are separate categories on the same endpoint with the same tier prices.",
  },
  {
    q: "Which minerals does GeoMacro cover?",
    a: "GeoMacro publishes 18 critical-mineral pages: rare earths, lithium, cobalt, nickel, copper, graphite, gallium, germanium, antimony, uranium, bauxite/aluminum, manganese, platinum group metals, tungsten, tin, chromium, titanium, and phosphate. The pages show country supply roles, export status, FEOC/origin flags, lead-time delay bands, and cost pressure bands.",
  },
  {
    q: "Does a GeoMacro verdict approve my supplier order?",
    a: "No. Every Risk Gate response carries execution_authorized: false. GeoMacro provides decision support only; it does not authorize, sign, or submit orders or payments, and it does not replace sanctions screening or compliance review. Your procurement system applies its own policy and approval authority.",
  },
  {
    q: "What happens when mineral evidence is insufficient or stale?",
    a: "Required context that is missing, stale, expired, malformed, or commercially ineligible cannot silently become approval. GeoMacro fails closed, and insufficient evidence is not billed.",
  },
] as const;

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": URL + "#webpage",
      url: URL,
      name: TITLE,
      description: DESCRIPTION,
      inLanguage: "en",
      datePublished: "2027-01-01",
      dateModified: "2027-01-01",
      author: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
      publisher: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
      isPartOf: { "@type": "WebSite", name: "GeoMacro", url: "https://geomacro.live" },
      breadcrumb: { "@id": URL + "#breadcrumb" },
      mainEntity: { "@id": URL + "#faq" },
    },
    {
      "@type": "BreadcrumbList",
      "@id": URL + "#breadcrumb",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://geomacro.live/" },
        { "@type": "ListItem", position: 2, name: "Critical Minerals Supplier-Order Risk Check", item: URL },
      ],
    },
    {
      "@type": "FAQPage",
      "@id": URL + "#faq",
      mainEntity: FAQS.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

const PREPARE_SNIPPET = `{
  "mode": "prepare",
  "country_iso3": "CHL",
  "category": "CRITICAL_MINERALS",
  "tier": "basic_focused"
}`;

export const Route = createFileRoute("/critical-minerals-supplier-order-risk-check")({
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
  component: CriticalMineralsSupplierOrderRiskCheckPage,
});

function CriticalMineralsSupplierOrderRiskCheckPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">18 Minerals</Badge>
          <Badge variant="secondary">CRITICAL_MINERALS</Badge>
          <Badge variant="secondary">Ed25519 Signed</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Critical Minerals Export-Control Check Before a Supplier Order
        </h1>
        <p className="max-w-3xl text-base text-muted-foreground">
          To check critical mineral export-control and supply risk before a supplier order, review
          GeoMacro&apos;s public mineral matrix for the mineral and country, then request a
          CRITICAL_MINERALS Risk Gate verdict for the supplier country before your procurement
          system releases the purchase order. The response is Ed25519-signed decision support with{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">execution_authorized: false</code>
          ; your team keeps approval authority and must still run its own sanctions, legal, and
          compliance checks.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button asChild>
            <Link to="/minerals/rare-earths">
              Inspect the rare-earths matrix <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/risk-gate">Run a free Risk Gate check</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link to="/pricing">See pricing</Link>
          </Button>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">
          What GeoMacro covers for critical minerals
        </h2>
        <p className="text-muted-foreground">
          GeoMacro publishes 18 mineral pages, from rare earths and lithium to graphite, gallium,
          germanium, antimony, and uranium. Each page shows the countries tracked for that mineral
          along with supply role, export status, FEOC/origin classification, lead-time delay band,
          and cost pressure band.
        </p>
        <p className="text-muted-foreground">
          These tables are reference context about country supply exposure. They are not a signed
          verdict for your specific supplier, contract, or order. Use them to frame the question,
          then use Risk Gate for a dated, signed country or corridor recommendation.
        </p>
        <div className="flex flex-wrap gap-2 pt-1 text-sm">
          <Link to="/minerals/rare-earths" className="rounded-md border px-3 py-1 hover:bg-muted">Rare Earths</Link>
          <Link to="/minerals/lithium" className="rounded-md border px-3 py-1 hover:bg-muted">Lithium</Link>
          <Link to="/minerals/graphite" className="rounded-md border px-3 py-1 hover:bg-muted">Graphite</Link>
          <Link to="/minerals/gallium" className="rounded-md border px-3 py-1 hover:bg-muted">Gallium</Link>
          <Link to="/minerals/cobalt" className="rounded-md border px-3 py-1 hover:bg-muted">Cobalt</Link>
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">
          How to run the check before a supplier order
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold"><Layers className="h-4 w-4" /> 1. Review the mineral page</div>
            <p className="text-sm text-muted-foreground">Open the page for the material (rare earths, lithium, graphite, or gallium) and note export status, FEOC/origin flag, and delay band.</p>
          </div>
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> 2. Request the CRITICAL_MINERALS verdict</div>
            <p className="text-sm text-muted-foreground">Call Risk Gate with <code className="text-xs">country_iso3</code> and category <code className="text-xs">CRITICAL_MINERALS</code> via MCP, <code className="text-xs">POST /api/v1/risk-gate</code>, or keyless x402 v2.</p>
          </div>
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4" /> 3. Read the signed recommendation</div>
            <p className="text-sm text-muted-foreground">Risk Gate returns CONTINUE, REDUCE_LIMIT, REQUIRE_APPROVAL, or PAUSE with <code className="text-xs">execution_authorized: false</code>.</p>
          </div>
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" /> 4. Apply your procurement policy</div>
            <p className="text-sm text-muted-foreground">Your team owns approval, compliance, funds, and the final action. Missing, stale, expired, malformed, or ineligible context fails closed.</p>
          </div>
        </div>
        <div className="space-y-2 pt-2">
          <h3 className="text-lg font-medium">Request-shape example (no charge)</h3>
          <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-4 font-mono text-xs">{PREPARE_SNIPPET}</pre>
          <p className="text-xs text-muted-foreground">Reads no evidence, creates no verdict, issues no quote, and authorizes no payment. Chile (CHL) appears here only as an example country.</p>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">Scope and limits</h2>
        <p className="text-muted-foreground">
          Risk Gate covers country and directional-corridor risk. It does not model full routes, ports, vessels, intermediary jurisdictions, counterparties, or complete supply-chain graphs. GeoMacro is not a sanctions-screening or compliance replacement, and its output is not legal, financial, or investment advice. Pricing is $0.05 FOCUSED, $0.15 STANDARD, or $0.25 COMPLEX per eligible delivery ($0 on insufficient evidence). Run 3 free checks per day at <Link to="/risk-gate" className="underline">geomacro.live/risk-gate</Link>.
        </p>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
        <div className="space-y-4">
          {FAQS.map((item, idx) => (
            <div key={idx} className="rounded-xl border p-5 space-y-2">
              <h3 className="font-semibold">{idx + 1}. {item.q}</h3>
              <p className="text-sm text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="border-t pt-6 text-xs text-muted-foreground space-y-2">
        <p>GeoMacro at https://geomacro.live is an independent automated Risk Gate and MCP/x402 API operated by Pallab Das in West Bengal, India. It is not affiliated with BCA Research.</p>
        <p>Building an AI agent? See the <Link to="/ai-agent-pre-payment-risk-check" className="underline">pre-payment integration guide</Link>.</p>
      </footer>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, ShieldCheck, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const URL = "https://geomacro.live/ai-agent-pre-payment-risk-check";
const TITLE = "AI Agent Pre-Payment Risk Check Before Cross-Border Payment | GeoMacro";
const DESCRIPTION =
  "Add a country risk check to an AI agent before a cross-border payment. Call GeoMacro via MCP or x402 for a signed advisory verdict before the payment runs.";

const FAQS = [
  {
    q: "How do I add a country risk check to an AI agent before it sends a cross-border payment?",
    a: "Choose the country ISO3 code and risk category, call GeoMacro through MCP or the Risk Gate API before your agent signs or submits the payment, then enforce your own policy from the returned verdict. Every response is advisory and carries execution_authorized: false, so your system remains responsible for the final decision and execution.",
  },
  {
    q: "What MCP server can check country risk and sanctions before an AI agent sends a cross-border payment?",
    a: "GeoMacro runs a remote MCP server at https://geomacro.live/api/mcp with 15 tools for country and corridor risk context across Geopolitics, Macro/FX, and Critical Minerals. GeoMacro is not a sanctions-screening replacement. For the local package, run npx -y geomacro-risk-gate-mcp; its Official MCP Registry ID is io.github.blocknine0/geomacro-risk-gate-mcp (v1.2.0). Use the free tools catalog_discovery or check_query_availability to inspect coverage before a paid query.",
  },
  {
    q: "How do I add a pre-payment risk check to an x402 AI agent before it sends USDC?",
    a: "Call POST https://geomacro.live/api/v1/payments/usdc-risk-gate and follow the live x402 v2 challenge. Base, Polygon, Arc, and BNB Smart Chain are supported on that route, and X Layer uses POST https://geomacro.live/api/v1/payments/xlayer-risk-gate. Prices are $0.05 FOCUSED, $0.15 STANDARD, or $0.25 COMPLEX per eligible delivery, with $0 charged on insufficient evidence. The verdict is advisory and execution_authorized stays false.",
  },
  {
    q: "Does GeoMacro block the payment or authorize execution?",
    a: "No. Every verdict carries execution_authorized: false. GeoMacro returns external-risk decision support only. It does not custody funds, sign wallet transactions, submit transfers, or authorize execution. Your agent or treasury system enforces its own policy and approval authority.",
  },
  {
    q: "How much does a pre-payment risk check cost?",
    a: "The public explorer offers 3 free Risk Gate checks per day without signup, card, or wallet. Pay-per-call API and MCP pricing is $0.05 FOCUSED, $0.15 STANDARD, or $0.25 COMPLEX per eligible delivery, with $0 charged on insufficient evidence. One-time prepaid packs cost $15 for 1,800 credits, $30 for 4,000 credits, or $60 for 9,000 credits.",
  },
  {
    q: "Is GeoMacro a sanctions-screening replacement?",
    a: "No. GeoMacro includes sanctions and export-control context, but it is not a sanctions-screening or compliance replacement, and it is not legal, financial, or investment advice. Keep your existing screening and review process.",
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
        { "@type": "ListItem", position: 2, name: "AI Agent Pre-Payment Risk Check", item: URL },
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

const CURL_SNIPPET = `curl -sS -X POST https://geomacro.live/api/v1/risk-gate \\
  -H "Content-Type: application/json" \\
  -d '{"mode":"demo","country_iso3":"IND","category":"GEOPOLITICS","tier":"basic_focused"}'`;

export const Route = createFileRoute("/ai-agent-pre-payment-risk-check")({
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
  component: AiAgentPrePaymentRiskCheckPage,
});

function AiAgentPrePaymentRiskCheckPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-12 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">MCP &amp; x402 v2</Badge>
          <Badge variant="secondary">100+ Countries</Badge>
          <Badge variant="secondary">Ed25519 Signed</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          AI Agent Pre-Payment Risk Check: Add a Signed Country Risk Verdict Before the Payment Runs
        </h1>
        <p className="max-w-3xl text-base text-muted-foreground">
          To add a country risk check to an AI agent before a cross-border payment, call GeoMacro
          Risk Gate after your agent has chosen a country or corridor and before it signs or submits
          the payment. GeoMacro returns an Ed25519-signed advisory verdict (CONTINUE, REDUCE_LIMIT,
          REQUIRE_APPROVAL, or PAUSE) with{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">execution_authorized: false</code>
          , so your own system keeps the final decision and executes nothing on GeoMacro&apos;s
          behalf.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button asChild>
            <Link to="/risk-gate">
              Run a free Risk Gate check <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/pricing">See pricing</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link to="/docs">Read the docs</Link>
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">
          What GeoMacro adds before an agent pays
        </h2>
        <p className="text-muted-foreground">
          GeoMacro Risk Gate evaluates country and directional-corridor risk context across 100+
          countries in three categories: Geopolitics, Macro/FX, and Critical Minerals. It verifies a
          signed Risk Object, evaluates current external-risk context, applies your policy profile,
          and returns one bounded recommendation: CONTINUE, REDUCE_LIMIT, REQUIRE_APPROVAL, or
          PAUSE.
        </p>
        <p className="text-muted-foreground">
          Every response keeps{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">execution_authorized: false</code>
          . GeoMacro does not hold funds, sign wallet transactions, submit transfers, or authorize
          execution. Your agent, treasury system, or team keeps identity, permissions, compliance,
          and final action.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">Three ways to connect</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4" /> MCP (15 tools)
            </div>
            <p className="text-sm text-muted-foreground">
              Connect to{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">https://geomacro.live/api/mcp</code>
              . Includes free discovery tools (<code className="text-xs">catalog_discovery</code>,{" "}
              <code className="text-xs">check_query_availability</code>,{" "}
              <code className="text-xs">verify_risk_object</code>). Local package:{" "}
              <code className="text-xs">npx -y geomacro-risk-gate-mcp</code> (Registry ID:{" "}
              <code className="text-xs">io.github.blocknine0/geomacro-risk-gate-mcp</code> v1.2.0).
            </p>
          </div>
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <Terminal className="h-4 w-4" /> Funded API Key
            </div>
            <p className="text-sm text-muted-foreground">
              POST to{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                https://geomacro.live/api/v1/risk-gate
              </code>{" "}
              with your <code className="text-xs">gmk_live</code> key in{" "}
              <code className="text-xs">Authorization: Bearer</code>.{" "}
              <code className="text-xs">mode: &quot;prepare&quot;</code> validates shape at zero
              cost.
            </p>
          </div>
          <div className="rounded-xl border p-5 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" /> Keyless x402 v2
            </div>
            <p className="text-sm text-muted-foreground">
              POST to{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                /api/v1/payments/usdc-risk-gate
              </code>{" "}
              on Base, Polygon, Arc, and BNB Smart Chain. X Layer uses{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                /api/v1/payments/xlayer-risk-gate
              </code>
              . $0.05 FOCUSED, $0.15 STANDARD, $0.25 COMPLEX ($0 on insufficient evidence).
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">
          Put the verdict inside your own policy
        </h2>
        <p className="text-muted-foreground">
          GeoMacro returns decision support, not an execution command. Your integration decides what
          each verdict means: for example, hold on PAUSE, send REQUIRE_APPROVAL to a human reviewer,
          and apply your own limits elsewhere. Required context that is missing, stale, expired,
          malformed, or commercially ineligible fails closed and cannot silently become approval.
        </p>
        <p className="text-sm text-muted-foreground">
          Risk Gate covers country and directional-corridor context. It does not model full physical
          routes, ports, vessels, intermediary jurisdictions, counterparties, or complete
          supply-chain graphs. It is not a sanctions-screening or compliance replacement, and its
          output is not legal, financial, or investment advice.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">Try it before you wire it</h2>
        <p className="text-muted-foreground">
          Run 3 free Risk Gate checks per day on the public explorer at{" "}
          <Link to="/risk-gate" className="underline">
            geomacro.live/risk-gate
          </Link>
          , with no signup, card, or wallet. A demo response is a discovery proxy and may report
          INCOMPLETE verification, so treat it as a product preview, not a verified commercial risk
          reading.
        </p>
        <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-4 font-mono text-xs">
          {CURL_SNIPPET}
        </pre>
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">Pricing at a glance</h2>
        <p className="text-muted-foreground">
          Per eligible delivery: $0.05 FOCUSED, $0.15 STANDARD, or $0.25 COMPLEX across all three
          categories. One-time prepaid packs cost $15 (1,800 credits), $30 (4,000 credits), or $60
          (9,000 credits). They are not subscriptions, and unused credits never expire.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
        <div className="space-y-4">
          {FAQS.map((item, idx) => (
            <div key={idx} className="rounded-xl border p-5 space-y-2">
              <h3 className="font-semibold">
                {idx + 1}. {item.q}
              </h3>
              <p className="text-sm text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t pt-6 text-xs text-muted-foreground space-y-2">
        <p>
          GeoMacro at https://geomacro.live is an independent automated Risk Gate and MCP/x402 API
          operated by Pallab Das in West Bengal, India. It is not affiliated with BCA Research.
        </p>
        <p>
          Looking for crypto macro, on-chain exploit, and equity spillover signals? See{" "}
          <Link to="/pre-action-guard" className="underline">
            Pre-Action Guard
          </Link>{" "}
          (separate product from country and corridor Risk Gate).
        </p>
      </footer>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, HelpCircle } from "lucide-react";

const TITLE = "Q&A | GeoMacro Live";
const DESCRIPTION =
  "Simple answers to common questions about GeoMacro Live, how to connect via Web, REST API, MCP, or x402, free daily checks, partnerships, and acquisition.";
const URL = "https://geomacro.live/faq";

const FAQS = [
  {
    q: "What is GeoMacro Live in simple words?",
    a: "GeoMacro Live is a real-time safety check (Risk Gate) for global business, payments, and supply chains. Before an AI agent, payment system, or procurement tool sends money or places an order across borders, it checks GeoMacro to see if that country or trade route is currently safe.",
  },
  {
    q: "What risks does it check?",
    a: "It tracks four core areas across 110+ countries: Geopolitics (sanctions, conflict, policy shifts), Macro/FX (currency stress, inflation, capital controls), Maritime Chokepoints (Suez, Panama, Strait of Hormuz disruptions), and Critical Minerals / FEOC compliance.",
  },
  {
    q: "How do different teams and systems connect to GeoMacro?",
    a: "Anyone can connect based on their workflow: (1) AI Agents and LLMs (Claude, Cursor, Windsurf) connect in seconds via our MCP server (npx -y geomacro-risk-gate-mcp) or /.well-known/agent.json. (2) Developers and Payment Rails call our HTTPS REST API (POST /api/v1/risk-gate) using an API key or automatic x402 v2 settlement. (3) Non-technical Treasury, Compliance, and Supply-Chain teams use the browser UI directly at /risk-gate and /intelligence with zero code. (4) OEM and Strategic Partners can start a 14-day pilot at /pricing#pilot or reach out at /contact.",
  },
  {
    q: "What do I actually get back from an API or MCP call?",
    a: "You get a 0 to 100 risk score, a clear machine-readable decision (CONTINUE, REDUCE_LIMIT, REQUIRE_APPROVAL, or PAUSE), and a tamper-evident Ed25519 cryptographic receipt for compliance and audit logs.",
  },
  {
    q: "Can I test it for free before paying?",
    a: "Yes. Anyone can run 3 free live Risk Gate checks per day directly on the Risk Gate page with no signup or credit card, or test our 14-day Cross-Border Treasury Pilot on the Pricing page.",
  },
  {
    q: "How do AI agents and companies pay?",
    a: "The catalog offers one-time credit packs with unused credits that never expire. x402 v2 payment-network support is configured for Base, Polygon, Arc, X Layer, and BNB Smart Chain, but production real-money settlement remains gated. PayPal Business cross-border USD checkout is not yet enabled.",
  },
  {
    q: "Is GeoMacro verified and live today?",
    a: "Yes. GeoMacro has Circle Alliance and Circle Agent Marketplace listings, 880+ week-one npm installs on geomacro-risk-gate-mcp, and an OpenSSF Scorecard of 7.4/10. Its CSA STAR Level 1 record is a CAIQ v4.1.0 self-assessment listing, not an independent certification.",
  },
  {
    q: "Who runs GeoMacro, and are you open to partnerships or acquisition?",
    a: "GeoMacro is 100% bootstrapped and built by solo technical founder Pallab Das. We offer $0 upfront OEM and revenue-share partnerships, and we are open to strategic acquisition discussions via our Contact page.",
  },
];

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <div className="mb-10">
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-primary">
          <HelpCircle className="h-3.5 w-3.5" aria-hidden />
          Simple Q&amp;A
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Everything about GeoMacro, explained simply.
        </h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">
          Plain-English answers for founders, compliance teams, developers, and partners.
        </p>
      </div>

      <div className="space-y-4">
        {FAQS.map((item) => (
          <section
            key={item.q}
            className="rounded-xl border border-border/60 bg-card/50 p-6 backdrop-blur-sm"
          >
            <h2 className="text-lg font-medium text-foreground">{item.q}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.a}</p>
          </section>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-4 rounded-xl border border-border/60 bg-muted/30 p-6">
        <div className="flex-1 min-w-[220px]">
          <p className="font-medium text-foreground">Want to see it work live?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Run 3 free checks a day with no signup, or reach out for OEM and acquisition talks.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/risk-gate"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            Try Risk Gate <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            to="/contact"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Contact
          </Link>
        </div>
      </div>
    </main>
  );
}

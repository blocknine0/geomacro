import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  Globe2,
  KeyRound,
  Landmark,
  Layers3,
  Lock,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const TITLE = "Institutional Risk Intelligence | Geomacro";
const DESCRIPTION =
  "Commercial geopolitical, macroeconomic and critical-minerals risk intelligence for treasury, strategy, supply-chain and research teams.";

export const Route = createFileRoute("/institutional")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://geomacro.live/institutional" },
      { property: "og:image", content: "https://geomacro.live/og-signal-card-v2.png" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://geomacro.live/institutional" }],
  }),
  component: InstitutionalPage,
});

const TEAM_WORKFLOWS = [
  {
    step: "01",
    title: "Risk & strategy",
    text: "Review OFAC/BIS sanctions, conflict advisories, and maritime chokepoint disruptions with bilateral corridor context.",
    href: "/corridors",
    label: "Inspect corridors",
    icon: Globe2,
  },
  {
    step: "02",
    title: "Treasury",
    text: "Monitor IMF sovereign debt ratios, central bank shifts, FX repatriation pressure, and live stablecoin peg bps.",
    href: "/pre-action-guard",
    label: "Open Pre-Action Guard",
    icon: Landmark,
  },
  {
    step: "03",
    title: "Supply chain",
    text: "Track lithium, cobalt, copper, and rare-earth export controls, machine-readable HS codes, and FEOC flags.",
    href: "/minerals/rare-earths",
    label: "View mineral risk",
    icon: Layers3,
  },
  {
    step: "04",
    title: "Applications & agents",
    text: "Integrate structured JSON digests, 15 MCP tools, and Ed25519-signed Risk Gate checks into automated workflows.",
    href: "/pricing",
    label: "API & Agents",
    icon: Terminal,
  },
] as const;

const DOMAIN_SPECS = [
  {
    domain: "Geopolitics",
    coverage: "110+ countries & bilateral corridors",
    outputs: [
      "OFAC sanctions, BIS export-control tiers, and Federal Register notices",
      "FATF AML status and US State Dept Level 1 to 4 advisories",
      "Red Sea, Hormuz, Malacca, Panama, and Black Sea delay days and war-risk bps",
    ],
  },
  {
    domain: "Macro / FX",
    coverage: "Sovereign, FX & stablecoin stress",
    outputs: [
      "World Bank WDI CPI inflation, GDP growth, and import cover months",
      "IMF WEO debt and current account % GDP plus US Treasury yields",
      "ECB daily FX rates, central bank authorities, and USDC/USDT peg bps",
    ],
  },
  {
    domain: "Critical Minerals",
    coverage: "Upstream to refiner dependencies",
    outputs: [
      "Producer vs. refiner role mapping for lithium, cobalt, nickel, copper, and rare earths",
      "HS codes (2846, 2836, 2603, 7501) and export quota/control flags",
      "US IRA FEOC classification and procurement lead-time delay bands",
    ],
  },
] as const;

const PROCUREMENT_TIERS = [
  {
    title: "Pay-Per-Call API & MCP",
    price: "$0.05 to $0.25",
    unit: "per verified check",
    fit: "Engineering teams, trading desks, and autonomous AI agents",
    details: [
      "FOCUSED $0.05, STANDARD $0.15, COMPLEX $0.25",
      "$0 charged on insufficient evidence",
      "Keyless x402 USDC/USDT settlement across 5 EVM chains",
      "15 live MCP tools at geomacro.live/api/mcp",
    ],
    cta: "View API details",
    href: "/pricing",
    icon: Terminal,
  },
  {
    title: "Prepaid Team Packs",
    price: "$15 / $30 / $60",
    unit: "non-expiring credit packs",
    fit: "Small risk, compliance, and treasury teams running regular checks",
    details: [
      "1,800 to 9,000 credits with metered gmk_live API keys",
      "Pay with PayPal USD or USDC across 5 EVM chains",
      "No monthly lock-in and no per-seat fee",
      "Same Ed25519-signed receipt format as pay-per-call",
    ],
    cta: "Buy a credit pack",
    href: "/pricing",
    icon: KeyRound,
  },
  {
    title: "Custom Institutional Scope",
    price: "Agreed volume",
    unit: "bespoke SLA & delivery terms",
    fit: "Enterprises needing dedicated corridors, higher throughput, or billing terms",
    details: [
      "Defined country, corridor, or mineral monitoring scope",
      "Dedicated delivery cadence and commercial volume pricing",
      "Written service terms agreed prior to activation",
      "Direct founder engineering onboarding",
    ],
    cta: "Request pilot scope",
    href: "mailto:contact@geomacro.live?subject=Institutional%20Risk%20Intelligence%20Scope",
    icon: Building2,
  },
] as const;

const TRUST_CONTROLS = [
  {
    title: "Non-authorizing advisory posture",
    detail: "Every response enforces execution_authorized: false. Your internal policy engine and operators retain full execution control.",
    icon: ShieldCheck,
  },
  {
    title: "Cryptographic audit receipts",
    detail: "Ed25519 signatures bind each verdict to timestamped evidence so compliance and audit teams can verify outputs later.",
    icon: FileCheck2,
  },
  {
    title: "Zero custody & clean data posture",
    detail: "No wallet custody, no customer trade data retention required, and no third-party ad tracking on commercial API traffic.",
    icon: Lock,
  },
] as const;

const SNAPSHOT_STATS = [
  { label: "Coverage", value: "110+ countries" },
  { label: "Domains", value: "3 unified schemas" },
  { label: "MCP Tools", value: "15 live tools" },
  { label: "Settlement", value: "PayPal USD & 5 EVM chains" },
  { label: "Receipt format", value: "Ed25519 signed JSON" },
  { label: "Control posture", value: "execution_authorized: false" },
] as const;

function InstitutionalPage() {
  return (
    <div className="bg-background text-foreground">
      <section className="gm-hero border-b border-border">
        <div className="gm-container grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <p className="gm-eyebrow">For teams</p>
            <h1 className="mt-3 text-[clamp(2.1rem,4vw,3.35rem)] font-semibold leading-[1.06] tracking-[-0.04em]">
              Institutional risk intelligence built for auditable decisions.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              Follow the external changes that affect your countries, operations, treasury flows, and suppliers. One consistent schema across geopolitics, macro / FX, and critical minerals with Ed25519-signed advisory receipts.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <a href="mailto:contact@geomacro.live?subject=Institutional%20Risk%20Intelligence%20Scope">
                  Request pilot scope <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/pricing">View API &amp; Pricing</Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link to="/risk-gate">Try Risk Gate</Link>
              </Button>
            </div>
            <p className="mt-6 font-mono text-[11px] text-muted-foreground tabular-nums">
              Circle Alliance Partner · OpenSSF 7.4/10 · CSA STAR L1 · Direct support: contact@geomacro.live
            </p>
          </div>

          <aside
            aria-label="Institutional delivery summary"
            className="min-w-0 rounded-2xl border border-border bg-card/80 p-5 shadow-sm sm:p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between border-b border-border/70 pb-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Production Specification
              </span>
              <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                MAINNET LIVE
              </span>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              {SNAPSHOT_STATS.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4 border-b border-border/50 pb-2 last:border-b-0 last:pb-0">
                  <dt className="text-muted-foreground">{item.label}</dt>
                  <dd className="text-right font-mono text-xs font-medium text-foreground tabular-nums">{item.value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      </section>

      <section className="gm-container border-b border-border py-12 sm:py-14" aria-labelledby="workflows-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">Workflows</p>
            <h2 id="workflows-heading" className="mt-2 text-2xl font-semibold tracking-tight">
              A clearer view before the next decision.
            </h2>
          </div>
          <Link to="/intelligence" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Explore live intelligence <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {TEAM_WORKFLOWS.map(({ step, title, text, href, label, icon: Icon }) => (
            <div key={step} className="flex flex-col justify-between rounded-xl border border-border bg-card/50 p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{step}</span>
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                </div>
                <h3 className="mt-3 text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
              </div>
              <a href={href} className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                {label} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section className="gm-container border-b border-border py-12 sm:py-14" aria-labelledby="deliverables-heading">
        <p className="gm-eyebrow">Structured outputs</p>
        <h2 id="deliverables-heading" className="mt-2 text-2xl font-semibold tracking-tight">
          What every team receives in one schema
        </h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {DOMAIN_SPECS.map((spec) => (
            <div key={spec.domain} className="rounded-xl border border-border bg-card/40 p-5">
              <div className="flex items-baseline justify-between gap-2 border-b border-border/70 pb-3">
                <h3 className="text-base font-semibold">{spec.domain}</h3>
                <span className="font-mono text-[11px] text-muted-foreground">{spec.coverage}</span>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm leading-6 text-muted-foreground">
                {spec.outputs.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">
          All three domains support bilateral corridor checks via <code className="font-mono text-foreground">destination_country_iso3</code>, deterministic counterfactual escalation thresholds, and Ed25519-signed receipts.
        </p>
      </section>

      <section className="gm-container border-b border-border py-12 sm:py-14" aria-labelledby="procurement-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">Procurement &amp; deployment</p>
            <h2 id="procurement-heading" className="mt-2 text-2xl font-semibold tracking-tight">
              Start self-serve or agree custom volume
            </h2>
          </div>
          <Link to="/docs" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Read quickstart docs <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {PROCUREMENT_TIERS.map(({ title, price, unit, fit, details, cta, href, icon: Icon }) => {
            const isExternal = href.startsWith("mailto:");
            return (
              <div key={title} className="flex flex-col justify-between rounded-xl border border-border bg-card/50 p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">{title}</h3>
                    <Icon className="h-4 w-4 text-primary" aria-hidden />
                  </div>
                  <p className="mt-3 font-mono text-2xl font-semibold tracking-tight tabular-nums">{price}</p>
                  <p className="font-mono text-xs text-muted-foreground">{unit}</p>
                  <p className="mt-3 text-xs leading-5 text-foreground/85">{fit}</p>
                  <ul className="mt-4 space-y-2 border-t border-border/60 pt-4 text-xs leading-5 text-muted-foreground">
                    {details.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {isExternal ? (
                  <a href={href} className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    {cta} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ) : (
                  <Link to="/pricing" className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    {cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="gm-container border-b border-border py-12 sm:py-14" aria-labelledby="governance-heading">
        <p className="gm-eyebrow">Governance &amp; verification</p>
        <h2 id="governance-heading" className="mt-2 text-2xl font-semibold tracking-tight">
          Built for compliance review before production traffic
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TRUST_CONTROLS.map(({ title, detail, icon: Icon }) => (
            <div key={title} className="rounded-xl border border-border bg-card/40 p-5">
              <Icon className="h-5 w-5 text-primary" aria-hidden />
              <h3 className="mt-3 text-sm font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium">
          <Link to="/security" className="text-foreground/85 hover:text-primary hover:underline">
            Security &amp; clean IP
          </Link>
          <Link to="/status" className="text-foreground/85 hover:text-primary hover:underline">
            Live endpoint status
          </Link>
          <Link to="/ecosystem" className="text-foreground/85 hover:text-primary hover:underline">
            Verified ecosystem
          </Link>
          <Link to="/blog" className="text-primary hover:underline">
            Daily timestamped proof
          </Link>
        </div>
      </section>

      <section className="gm-container py-12 sm:py-14">
        <div className="rounded-2xl border border-border bg-card/60 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="gm-eyebrow">Pilot delivery scope</p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight">
                Agree workflow, volume, and delivery terms before activation.
              </h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                Signed Risk Objects and Risk Gate direct x402 pay-per-call access are live on mainnet (Base, Polygon, Arc, and X Layer). BNB Smart Chain (USDT/USDC) is also live on mainnet. Broader institutional volume, custom SLAs, and dedicated feeds are available separately. Scope, service terms and access are agreed before commercial delivery.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                Commercial scope, volume and delivery terms are agreed before activation. Contact{" "}
                <a href="mailto:contact@geomacro.live" className="font-medium text-primary hover:underline">
                  contact@geomacro.live
                </a>{" "}
                with your workflow.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <a href="mailto:contact@geomacro.live?subject=Institutional%20Risk%20Intelligence%20Scope">
                  Contact sales <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </a>
              </Button>
              <Button asChild variant="outline">
                <Link to="/contact">Contact page</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

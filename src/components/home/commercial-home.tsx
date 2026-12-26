import { Link } from "@tanstack/react-router";
import { ArrowRight, Bot, BookOpen, Globe2, Landmark, Layers3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DailyPulsePill } from "@/components/home/daily-pulse-pill";
import { trackEvent } from "@/lib/analytics";

const DOMAINS = [
  {
    category: "geopolitics",
    title: "Geopolitics",
    text: "Conflict, sanctions and policy shifts.",
    icon: Globe2,
  },
  {
    category: "macro",
    title: "Macro / FX",
    text: "Rates, inflation and currency pressure.",
    icon: Landmark,
  },
  {
    category: "rare_earth",
    title: "Critical Minerals",
    text: "Supply, export controls and rare earths.",
    icon: Layers3,
  },
] as const;

export function CommercialHome() {
  return (
    <>
      <section className="gm-hero border-b border-border">
        <div className="gm-container grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2 lg:gap-14">
          <div>
            <p className="gm-eyebrow">Global risk intelligence · For people & AI agents</p>
            <DailyPulsePill />
            <h1 className="mt-6 text-[clamp(2.5rem,4.5vw,4rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
              Don't let one headline
              <br />
              <span className="text-primary">wreck your trade or payout.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
              <strong className="font-medium text-foreground">Sanctions, war shocks, and sudden FX moves break automated trades and payouts before dashboards update.</strong>{" "}
              Call one API or MCP endpoint and get <code className="font-mono text-sm">CONTINUE</code>, <code className="font-mono text-sm">REDUCE_LIMIT</code>, <code className="font-mono text-sm">REQUIRE_APPROVAL</code>, or <code className="font-mono text-sm">PAUSE</code> across 110+ countries in 35 ms, backed by live geopolitical, macro, and supply-chain signals plus a signed receipt.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/risk-gate" onClick={() => trackEvent("cta_risk_gate_click", { location: "hero" })}>
                  Try Free Risk Gate (3/day) <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/intelligence" onClick={() => trackEvent("cta_intelligence_click", { location: "hero" })}>Explore intelligence</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/pricing" onClick={() => trackEvent("cta_pricing_click", { location: "hero" })}>View products &amp; prices</Link>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <Link to="/faq">Q&amp;A</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs font-medium text-foreground/90">
              Start free (3 checks/day). Five-chain x402 v2 network support is configured; production real-money settlement remains gated. PayPal Business USD checkout is not yet enabled.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Circle Alliance Partner · 1,195+ npm downloads · OpenSSF 7.4/10 · Self-Assessed Cloud Trust (CAIQ v4.1.0) · 5 x402 v2 networks configured
            </p>
            <div className="mt-3 flex flex-wrap gap-4 text-xs">
              <Link to="/blog" className="font-medium text-primary hover:underline">Risk Gate Proof Snapshot &amp; Comparison →</Link>
              <Link to="/ecosystem" className="font-medium text-primary hover:underline">Verified Ecosystem →</Link>
            </div>
          </div>
          <aside aria-labelledby="home-use-title" className="min-w-0 rounded-2xl border border-border bg-card/60 p-6 sm:p-8">
            <p className="gm-eyebrow">Find your starting point</p>
            <h2 id="home-use-title" className="mt-3 text-2xl font-semibold tracking-tight">One platform. Two ways to use it.</h2>
            <div className="mt-6 space-y-4">
              <div className="rounded-xl border border-border bg-background/60 p-5">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden />
                <h3 className="mt-3 text-lg font-semibold"><Link to="/ask-geomacro" className="gm-heading-link">For people <ArrowRight className="h-4 w-4 text-primary" aria-hidden /></Link></h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Read clear findings, explore country risks and ask questions in plain language.</p>
                <Link to="/ask-geomacro" className="gm-text-link mt-3">Ask Geomacro <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-5">
                <Bot className="h-5 w-5 text-primary" aria-hidden />
                <h3 className="mt-3 text-lg font-semibold"><Link to="/pricing" className="gm-heading-link">For applications &amp; agents <ArrowRight className="h-4 w-4 text-primary" aria-hidden /></Link></h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Country and corridor digests, profiles and answers delivered as structured JSON.</p>
                <Link to="/data-api" className="gm-text-link mt-3">See products and prices <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                <p className="mt-2 text-xs text-muted-foreground">Explore signed Risk Gates and structured AI-agent JSON in Store &amp; API.</p>
              </div>
            </div>
          </aside>
        </div>
      </section>
      <section className="gm-container border-b border-border py-10 sm:py-12" aria-label="Why use GeoMacro">
        <div className="mb-6">
          <p className="gm-eyebrow">Why teams &amp; builders use GeoMacro</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">What you get, in plain terms.</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-base font-semibold">Avoid costly mistakes</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Stop bots and payouts from executing straight into sanctions, war shocks, or currency stress.</p>
          </div>
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-base font-semibold">One answer, no news overload</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Skip parsing 100 articles. Get a single decision your app can act on in 35 ms.</p>
          </div>
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-base font-semibold">Proof for every decision</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Every response carries a signed Ed25519 receipt so you can audit why a payment moved or paused.</p>
          </div>
          <div className="rounded-xl border border-border bg-card/50 p-5">
            <h3 className="text-base font-semibold">Pay only when you check</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Published per-call pricing starts at $0.05. Five x402 v2 payment networks are configured, but production real-money activation remains gated. 3 free checks a day.</p>
          </div>
        </div>
      </section>
      <section className="gm-container py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="gm-eyebrow">Follow what matters to you</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              Follow the risks that affect your work.
            </h2>
          </div>
        </div>
        <div className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3">
          {DOMAINS.map(({ category, title, text, icon: Icon }, i) => (
            <Link
              key={category}
              to="/intelligence"
              search={{ category }}
              className="group min-w-0 bg-background p-7 transition hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-8"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-6 w-6 text-primary" />
                <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
              </div>
              <h3 className="mt-8 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
              <span className="mt-6 inline-flex items-center gap-2 text-sm text-primary">
                Browse findings{" "}
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="gm-container py-12 sm:py-16" aria-label="Risk Gate features catalogue">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">Risk Gate Catalogue · 110+ Countries</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">What you get in every Risk Gate category.</h2>
          </div>
          <Link to="/pricing" hash="payment-checkout" className="gm-text-link">
            View $0.05–$0.25 tiers &amp; packs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          <article className="rounded-2xl border border-border bg-card/50 p-6 transition-colors hover:border-primary/40">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">01 · Geopolitics</p>
            <h3 className="mt-2 text-lg font-semibold">Sanctions, Chokepoints &amp; Security</h3>
            <ul className="mt-4 list-disc space-y-2 pl-4 text-sm text-muted-foreground">
              <li>OFAC Sanctions &amp; BIS Export-Control tiers plus live US Federal Register notices</li>
              <li>FATF AML status &amp; US State Dept 195-country Security Advisories (Level 1-4)</li>
              <li>Maritime chokepoints (Red Sea, Hormuz, Malacca, Panama, Black Sea), transit delay days &amp; war-risk bps</li>
              <li>Continental RSS news catalyst velocity &amp; live-adjusted risk surcharge bps</li>
            </ul>
          </article>
          <article className="rounded-2xl border border-border bg-card/50 p-6 transition-colors hover:border-primary/40">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">02 · Macro Economics &amp; FX</p>
            <h3 className="mt-2 text-lg font-semibold">Liquidity, Reserves &amp; Crypto Peg</h3>
            <ul className="mt-4 list-disc space-y-2 pl-4 text-sm text-muted-foreground">
              <li>Live World Bank WDI (CPI inflation %, GDP growth %, Import Cover months)</li>
              <li>Live IMF WEO (Govt Debt &amp; Current Account % GDP 2025/2026) &amp; US Treasury yields</li>
              <li>ECB daily FX rates, Central Bank authorities &amp; FX repatriation delay windows</li>
              <li>Live BTC/ETH/SOL volatility, USDC/USDT peg bps &amp; 25/25 <Link to="/pre-action-guard" className="underline underline-offset-2 hover:text-foreground">Pre-Action Guard</Link> (<code className="font-mono">guard.geomacro.live</code>)</li>
            </ul>
          </article>
          <article className="rounded-2xl border border-border bg-card/50 p-6 transition-colors hover:border-primary/40">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">03 · Critical Minerals</p>
            <h3 className="mt-2 text-lg font-semibold">Supply Roles, HS Codes &amp; FEOC</h3>
            <ul className="mt-4 list-disc space-y-2 pl-4 text-sm text-muted-foreground">
              <li>Upstream producer vs. refiner role mapping across Lithium, Cobalt, Nickel, Copper &amp; Rare Earths</li>
              <li>Machine-readable HS codes (2846, 2836, 2603, 7501) &amp; export quota/control flags</li>
              <li>US IRA FEOC compliance classification &amp; supply lead-time delay bands</li>
              <li>Supply cost pressure bps, BIS export notices &amp; procurement checklists</li>
            </ul>
          </article>
        </div>
        <div className="mt-5 rounded-xl border border-border/80 bg-muted/30 px-5 py-4 text-xs leading-6 text-muted-foreground">
          <strong className="text-foreground">Included across all 3 categories:</strong> Bilateral Corridor Mode (<code className="font-mono">destination_country_iso3</code>), 26 continental &amp; maritime RSS wires, tier-specific playbooks (<code className="font-mono">$0.05 FOCUSED</code> · <code className="font-mono">$0.15 STANDARD</code> · <code className="font-mono">$0.25 COMPLEX</code>), counterfactual escalation thresholds, and Ed25519 cryptographic signatures (decision support only).
        </div>
      </section>
      <section className="border-y border-border bg-card/30">
        <div className="gm-container py-12 sm:py-16">
          <p className="gm-eyebrow">Your next step</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">Choose what you need.</h2>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              { to: "/intelligence", title: "Understand a development", text: "Read what happened, why it matters and the original publication date.", action: "Read findings" },
              { to: "/risk-gate", title: "Explore decision context", text: "Learn how evidence-backed Risk Gate decisions remain advisory.", action: "Explore Risk Gate" },
              { to: "/institutional", title: "Plan a team workflow", text: "Discuss research, treasury and supply-chain intelligence needs.", action: "For teams" },
            ].map(({ to, title, text, action }) => (
              <Link key={to} to={to} className="group rounded-xl border border-border bg-background p-6 transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-primary">{action}<ArrowRight className="h-4 w-4" aria-hidden /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="gm-container flex flex-wrap items-center justify-between gap-6 py-12">
        <div>
          <p className="gm-eyebrow">For applications & agents</p>
          <h2 className="mt-3 text-2xl font-semibold">
            <Link to="/pricing" className="gm-heading-link">The same intelligence. Structured for your workflow.</Link>
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            One-time pack payment support is configured for native USDC on Base, Polygon, and Arc. Direct x402 v2 network support also includes X Layer and BNB Smart Chain. Pack funding and production real-money x402 settlement remain gated.
          </p>
        </div>
        <Link to="/pricing" className="gm-text-link">
          Visit the Store <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </>
  );
}

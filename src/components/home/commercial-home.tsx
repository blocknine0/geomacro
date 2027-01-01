import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Globe2,
  KeyRound,
  Landmark,
  Layers3,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DailyPulsePill } from "@/components/home/daily-pulse-pill";
import { LiveGlobalPulseMap } from "@/components/home/live-global-pulse-map";
import { trackEvent } from "@/lib/analytics";

const DOMAINS = [
  {
    title: "Geopolitics",
    summary: "OFAC/BIS sanctions, conflict advisories, and maritime chokepoint delays.",
    to: "/corridors",
    cta: "Inspect corridors",
    icon: Globe2,
  },
  {
    title: "Macro / FX",
    summary: "IMF sovereign debt, central bank shifts, FX stress, and stablecoin peg bps.",
    to: "/pre-action-guard",
    cta: "Open Pre-Action Guard",
    icon: Landmark,
  },
  {
    title: "Critical Minerals",
    summary: "Lithium, cobalt, copper, and rare-earth supply controls, HS codes, and FEOC flags.",
    to: "/minerals/rare-earths",
    cta: "View mineral risk",
    icon: Layers3,
  },
] as const;

const ACCESS_PATHS = [
  {
    step: "01",
    title: "Free Web Check",
    price: "$0",
    detail: "3 live checks per day across 100+ countries. No card or wallet required.",
    cta: "Try Risk Gate",
    to: "/risk-gate",
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: "Pay-Per-Call API & MCP",
    price: "$0.05 to $0.25",
    detail: "FOCUSED $0.05, STANDARD $0.15, COMPLEX $0.25. $0 charged on insufficient evidence. 5-chain USDC/USDT + 15 MCP tools.",
    cta: "View API details",
    to: "/pricing",
    icon: Terminal,
  },
  {
    step: "03",
    title: "Prepaid Team Packs",
    price: "$15 / $30 / $60",
    detail: "1,800 to 9,000 credits that never expire. Pay with PayPal USD or USDC across Base, Polygon, Arc, X Layer, and BSC.",
    cta: "Buy a pack",
    to: "/pricing",
    icon: KeyRound,
  },
] as const;

const SITE_PAGES = [
  { label: "Daily Proof", to: "/blog", note: "Timestamped outputs" },
  { label: "Ecosystem", to: "/ecosystem", note: "15 MCP tools verified" },
  { label: "Security", to: "/security", note: "Ed25519 & clean IP" },
  { label: "Status", to: "/status", note: "Live endpoint probes" },
  { label: "Docs", to: "/docs", note: "10-second quickstart" },
  { label: "Institutional", to: "/institutional", note: "Team workflows" },
  { label: "Ask GeoMacro", to: "/ask-geomacro", note: "Plain-language Q&A" },
  { label: "Contact", to: "/contact", note: "Custom monthly packs" },
] as const;

export function CommercialHome() {
  return (
    <>
      <section className="gm-hero border-b border-border">
        <div className="gm-container grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <p className="gm-eyebrow">Global Risk Intelligence · People & AI Agents</p>
            <DailyPulsePill />
            <h1 className="mt-5 text-[clamp(2.25rem,4.3vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.045em]">
              Signed country risk checks
              <br />
              <span className="text-primary">before your agent pays or ships.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
              Call one API or MCP endpoint before executing. Get a single Ed25519-signed advisory verdict (<code className="font-mono text-sm text-foreground">CONTINUE</code>, <code className="font-mono text-sm text-foreground">REDUCE_LIMIT</code>, <code className="font-mono text-sm text-foreground">REQUIRE_APPROVAL</code>, or <code className="font-mono text-sm text-foreground">PAUSE</code>) across 100+ countries.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/risk-gate" onClick={() => trackEvent("cta_risk_gate_click", { location: "hero" })}>
                  Try Free Risk Gate (3/day) <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/pricing" onClick={() => trackEvent("cta_pricing_click", { location: "hero" })}>
                  View Pricing &amp; API
                </Link>
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium">
              <Link
                to="/intelligence"
                onClick={() => trackEvent("cta_intelligence_click", { location: "hero" })}
                className="text-foreground/85 hover:text-primary hover:underline"
              >
                Live Intelligence Feed
              </Link>
              <Link to="/blog" className="text-primary hover:underline">
                Daily Proof
              </Link>
              <Link to="/ecosystem" className="text-foreground/85 hover:text-primary hover:underline">
                Verified Ecosystem
              </Link>
              <Link to="/docs" className="text-foreground/85 hover:text-primary hover:underline">
                Docs
              </Link>
              <Link to="/ai-agent-pre-payment-risk-check" className="text-foreground/85 hover:text-primary hover:underline">
                AI Agent Pre-Payment Guide
              </Link>
              <Link to="/critical-minerals-supplier-order-risk-check" className="text-foreground/85 hover:text-primary hover:underline">
                Critical Minerals Order Check
              </Link>
            </div>
            <p className="mt-5 font-mono text-[11px] text-muted-foreground tabular-nums">
              Circle Alliance Partner · OpenSSF 7.4/10 · CSA STAR L1 · 15 MCP Tools · 5 EVM Chains
            </p>
          </div>

          <aside
            aria-label="Sample signed Risk Gate response"
            className="min-w-0 rounded-2xl border border-border bg-card/80 p-5 shadow-sm sm:p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Exact API Response
              </span>
              <span className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                ED25519 SIGNED
              </span>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-border/70 bg-background/90 p-3.5 font-mono text-[11px] leading-relaxed text-foreground/90 tabular-nums">
{`POST /api/v1/payments/usdc-risk-gate
{
  "country_iso3": "UKR",
  "category": "GEOPOLITICS",
  "verdict": "REQUIRE_APPROVAL",
  "execution_authorized": false,
  "charge_on_insufficient_evidence": "$0",
  "receipt": "ed25519:verified"
}`}
            </pre>
            <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                Advisory only: your app or team keeps execution control.
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                PayPal USD packs or keyless x402 USDC on 5 chains.
              </li>
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 font-mono text-[11px]">
              <span className="text-muted-foreground">MCP: geomacro.live/api/mcp</span>
              <Link to="/risk-gate" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                Run live <ArrowUpRight className="h-3 w-3" aria-hidden />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      <LiveGlobalPulseMap variant="compact" />

      <section className="gm-container border-b border-border py-10 sm:py-12" aria-labelledby="what-you-get-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">What you get</p>
            <h2 id="what-you-get-title" className="mt-2 text-2xl font-semibold tracking-tight">
              Three risk domains. One schema.
            </h2>
          </div>
          <Link to="/intelligence" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Browse live feed <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {DOMAINS.map(({ title, summary, to, cta, icon: Icon }) => (
            <div key={title} className="flex flex-col justify-between rounded-xl border border-border bg-card/50 p-5">
              <div>
                <Icon className="h-5 w-5 text-primary" aria-hidden />
                <h3 className="mt-3 text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{summary}</p>
              </div>
              <a href={to} className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                {cta} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section className="gm-container border-b border-border py-10 sm:py-12" aria-labelledby="how-you-get-it-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">How you get it</p>
            <h2 id="how-you-get-it-title" className="mt-2 text-2xl font-semibold tracking-tight">
              <Link to="/pricing" className="gm-heading-link">
                Start free. Pay only when you check. <ArrowRight className="h-4 w-4 text-primary" aria-hidden />
              </Link>
            </h2>
          </div>
          <Link to="/pricing" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            Full pricing &amp; checkout <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {ACCESS_PATHS.map(({ step, title, price, detail, cta, to, icon: Icon }) => (
            <div key={step} className="flex flex-col justify-between rounded-xl border border-border bg-card/50 p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{step}</span>
                  <Icon className="h-4 w-4 text-primary" aria-hidden />
                </div>
                <h3 className="mt-3 text-base font-semibold">{title}</h3>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">{price}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{detail}</p>
              </div>
              <Link to={to} className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                {cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="gm-container py-10 sm:py-12" aria-labelledby="explore-pages-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="gm-eyebrow">Verify &amp; integrate</p>
            <h2 id="explore-pages-title" className="mt-2 text-xl font-semibold tracking-tight">
              Every page built for a specific decision
            </h2>
          </div>
          <h3 className="text-sm font-semibold">
            <Link to="/ask-geomacro" className="gm-heading-link">
              Ask GeoMacro in plain language <ArrowRight className="h-3.5 w-3.5 text-primary" aria-hidden />
            </Link>
          </h3>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SITE_PAGES.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center justify-between rounded-lg border border-border bg-card/40 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-muted/50"
            >
              <div>
                <p className="text-sm font-medium text-foreground group-hover:text-primary">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.note}</p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

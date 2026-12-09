import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  Lock,
  Route as RouteIcon,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const TITLE = "Risk Gate · GeoMacro";
const DESCRIPTION =
  "GeoMacro Risk Gate is a live decision-context layer for country and directional-corridor risk checks before treasury, payment and agent actions.";
const QUICK_TOPICS = ["China", "Indonesia", "Congo", "India", "Macro", "Rare Earth"] as const;

type LiveFindCard = {
  id: string;
  domain: string;
  headline: string;
  what_changed: string;
};

type LiveIndexItem = {
  key: string;
  eventCount?: number | null;
};

export const Route = createFileRoute("/risk-gate")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://geomacro.live/risk-gate" },
      { property: "og:image", content: "https://geomacro.live/og-signal-card-v2.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://geomacro.live/risk-gate" }],
  }),
  component: RiskGatePage,
});

function RiskGatePage() {
  const [query, setQuery] = useState("China");
  const [cards, setCards] = useState<LiveFindCard[]>([]);
  const [indices, setIndices] = useState<LiveIndexItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/v1/finds").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/public/risk-indices").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([findsRes, idxRes]) => {
        if (!active) return;
        if (Array.isArray(findsRes?.cards)) setCards(findsRes.cards);
        const idxList = idxRes?.data?.indices;
        if (Array.isArray(idxList)) setIndices(idxList.slice(0, 3));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    const terms = q.split(/\s+/).filter(Boolean);
    return cards.filter((c) => {
      const hay = `${c.domain} ${c.headline} ${c.what_changed}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }, [cards, query]);

  const teasers = (matched.length > 0 ? matched : cards).slice(0, 2);

  return (
    <main>
      <section className="relative overflow-hidden border-b border-border/55">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_82%_18%,color-mix(in_oklab,var(--primary)_13%,transparent),transparent_30%)]" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-18 lg:grid-cols-[1.04fr_.96fr] lg:items-center lg:py-22">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="border-emerald-400/40 bg-emerald-400/5 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300">MAINNET USDC LIVE</Badge>
              <span className="self-center text-xs text-muted-foreground">Mainnet USDC access is live (Base, Polygon, Arc & X Layer USDt0)</span>
            </div>
            <h1 className="mt-5 text-[clamp(2.8rem,6vw,5.6rem)] font-semibold leading-[0.96] tracking-[-0.05em]">
              Put a risk check between context and action.
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Risk Gate verifies a signed country or corridor Risk Object, evaluates the current external-risk context and returns a bounded pre-decision recommendation before the customer&apos;s own system acts.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild size="lg" className="h-12 gap-2 px-6"><Link to="/pricing" hash="payment-checkout">Run Risk Gate or Buy Pack <ArrowRight className="h-4 w-4" /></Link></Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6"><Link to="/intelligence">See live intelligence</Link></Button>
            </div>
            <p className="mt-5 max-w-3xl text-xs leading-5 text-muted-foreground">
              Pay-per-call USDC/USDt0 (Base, Polygon, Arc, and X Layer) and prepaid USDC packs ($15/mo for 1,800 checks) are available on <Link to="/pricing" hash="payment-checkout" className="underline underline-offset-2">Pricing &amp; Checkout</Link>. API endpoints: <code className="font-mono">POST /api/v1/payments/usdc-risk-gate</code> and <code className="font-mono">POST /api/v1/payments/xlayer-risk-gate</code>. Decision support only; execution_authorized: false.
            </p>
          </div>

          <div className="rounded-[1.65rem] border border-border/65 bg-card/65 p-5 shadow-2xl shadow-black/20 backdrop-blur sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.17em] text-primary">Check Live Signal Coverage</p>
              <span className="font-mono text-[10px] text-emerald-400">
                {loading ? "SCANNING..." : `${matched.length} ACTIVE SIGNALS`}
              </span>
            </div>
            <div className="mt-3 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Check country or sector (e.g. China, Indonesia, FX)"
                className="w-full rounded-xl border border-border/70 bg-background/60 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary"
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setQuery(topic)}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition ${
                    query.toLowerCase() === topic.toLowerCase()
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>

            {indices.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {indices.map((idx) => (
                  <div key={idx.key} className="rounded-lg border border-border/60 bg-background/40 px-2.5 py-2">
                    <p className="truncate font-mono text-[9px] uppercase text-muted-foreground">{idx.key.replace("_", " ")}</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-primary">{idx.eventCount ?? 0} live events</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 space-y-2">
              {teasers.map((card) => (
                <div key={card.id} className="rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-primary">
                    <span>{card.domain.toUpperCase()}</span>
                    <span className="text-muted-foreground">SIGNAL DETECTED</span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium">{card.headline}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-primary">
                <Lock className="h-3.5 w-3.5" />
                <span>PAID RISK GATE OUTPUT LOCKED</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[10px] text-muted-foreground">
                <div>Decision Posture: [LOCKED]</div>
                <div>Multiplier: [LOCKED]</div>
                <div>Playbook &amp; Drivers: [LOCKED]</div>
                <div>Watch Triggers: [LOCKED]</div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
                <span className="text-xs text-muted-foreground">$0.05/call (x402) or $15/mo (1,800 checks)</span>
                <Button asChild size="sm" className="h-8 gap-1.5 px-3 text-xs">
                  <Link to="/pricing" hash="payment-checkout">Unlock Output <ArrowRight className="h-3.5 w-3.5" /></Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-3xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">How it works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Four bounded steps. No hidden execution authority.</h2>
        </div>
        <div className="mt-9 grid overflow-hidden rounded-2xl border border-border/65 bg-border/60 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["01", "Verify", "Validate object signature, integrity and freshness."],
            ["02", "Evaluate", "Read current risk, change, confidence and relevant drivers."],
            ["03", "Apply policy", "Evaluate the caller-supplied policy profile against the bounded context."],
            ["04", "Return", "Return one controlled recommendation with an auditable decision record."],
          ].map(([step, title, body]) => (
            <article key={step} className="bg-background/88 p-5 sm:p-6">
              <p className="font-mono text-[10px] tracking-[0.16em] text-primary">{step}</p>
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border/55 bg-card/15">
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[.82fr_1.18fr] lg:items-start">
          <div>
            <RouteIcon className="h-5 w-5 text-primary" />
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Coverage scope</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Country and directional-corridor context only.</h2>
          </div>
          <div className="space-y-4">
            <div className="rounded-2xl border border-border/60 bg-background/30 p-5 sm:p-6">
              <p className="text-sm leading-7 text-muted-foreground">
                Current Risk Gate scope is country and directional corridor risk. Geomacro supports directional corridors composed from endpoints plus eligible bilateral evidence.
              </p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/30 p-5 sm:p-6">
              <p className="text-sm leading-7 text-muted-foreground">
                Full physical-route and counterparty modelling are not claimed. Event-specific Risk Objects remain a broader product direction rather than part of the current contract.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-3xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Trust model</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">A gate should fail safely when context is weak.</h2>
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          <TrustCard icon={Fingerprint} title="Verifiable object" text="Signed, versioned Risk Objects preserve integrity, freshness and methodology context." />
          <TrustCard icon={ShieldCheck} title="Fail-closed" text="Missing, stale, malformed or commercially ineligible required context cannot silently become approval." />
          <TrustCard icon={CheckCircle2} title="Auditable response" text="The recommendation is designed to be correlated with the exact risk context used by the caller." />
        </div>
      </section>

      <section className="border-y border-border/55 bg-card/15">
        <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Machine boundary</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em]">Built to sit inside a customer-controlled workflow.</h2>
              <p className="mt-4 text-sm leading-7 text-muted-foreground">Geomacro evaluates external-risk context. The customer still owns the identity, permissions, compliance, funds and final action.</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/30 p-5 font-mono text-xs leading-7 text-muted-foreground sm:p-6">
              <div>subject + action context</div>
              <div className="text-primary">↓</div>
              <div>verified Risk Object</div>
              <div className="text-primary">↓</div>
              <div>risk + delta + confidence + drivers</div>
              <div className="text-primary">↓</div>
              <div>CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE</div>
              <div className="text-primary">↓</div>
              <div>customer-controlled action</div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="overflow-hidden rounded-[1.75rem] border border-primary/20 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_58%)] p-6 sm:p-9 lg:flex lg:items-center lg:justify-between lg:gap-10">
          <div className="max-w-3xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Design partners</p>
            <h2 className="mt-3 text-2xl font-semibold sm:text-3xl">Have a workflow that should stop, slow down or require review when external risk changes?</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">Bring the action, subject, required freshness and policy boundary. We will map it to the current Risk Gate scope before any production integration.</p>
          </div>
          <Button asChild size="lg" className="mt-7 shrink-0 gap-2 lg:mt-0"><Link to="/contact">Discuss enterprise access <ArrowRight className="h-4 w-4" /></Link></Button>
        </div>
      </section>
    </main>
  );
}

function TrustCard({ icon: Icon, title, text }: { icon: typeof ShieldCheck; title: string; text: string }) {
  return (
    <article className="rounded-2xl border border-border/60 bg-card/35 p-5 sm:p-6">
      <Icon className="h-5 w-5 text-primary" />
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}

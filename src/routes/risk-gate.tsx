import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  Play,
  Route as RouteIcon,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const TITLE = "Risk Gate · GeoMacro";
const DESCRIPTION =
  "GeoMacro Risk Gate is a live decision-context layer for country and directional-corridor risk checks before treasury, payment and agent actions.";
const OUTPUTS = ["CONTINUE", "REDUCE_LIMIT", "REQUIRE_APPROVAL", "PAUSE"] as const;
const DEMO_COUNTRIES = [
  { iso3: "IND", label: "IND - India" },
  { iso3: "DEU", label: "DEU - Germany" },
  { iso3: "CHN", label: "CHN - China" },
  { iso3: "USA", label: "USA - United States" },
  { iso3: "SGP", label: "SGP - Singapore" },
  { iso3: "ARE", label: "ARE - UAE" },
  { iso3: "GBR", label: "GBR - United Kingdom" },
] as const;

const DEMO_CATEGORIES = [
  { value: "GEOPOLITICS", label: "Geopolitics & Sanctions" },
  { value: "MACRO_FX", label: "Macro & FX" },
  { value: "CRITICAL_MINERALS", label: "Critical Minerals" },
] as const;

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
  const [countryIso3, setCountryIso3] = useState<string>("IND");
  const [category, setCategory] = useState<string>("GEOPOLITICS");
  const [loading, setLoading] = useState(false);
  const [demoResult, setDemoResult] = useState<Record<string, unknown> | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  async function runFreeDemo() {
    setLoading(true);
    setDemoError(null);
    try {
      const res = await fetch("/api/v1/risk-gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "demo",
          country_iso3: countryIso3,
          category,
          tier: "basic_focused",
        }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        setDemoError(String(data.error || `HTTP ${res.status}`));
        setDemoResult(null);
      } else {
        setDemoResult(data);
      }
    } catch {
      setDemoError("Network error calling /api/v1/risk-gate");
      setDemoResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <section className="relative overflow-hidden border-b border-border/55">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_82%_18%,color-mix(in_oklab,var(--primary)_13%,transparent),transparent_30%)]" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-18 lg:grid-cols-[1.04fr_.96fr] lg:items-center lg:py-22">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="border-emerald-400/40 bg-emerald-400/5 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300">5-CHAIN X402 V2 SUPPORT</Badge>
              <span className="self-center text-xs text-muted-foreground">x402 v2 network support is configured for Base, Polygon, Arc, X Layer and BNB Smart Chain; production real-money settlement remains gated.</span>
            </div>
            <h1 className="mt-5 text-[clamp(2.8rem,6vw,5.6rem)] font-semibold leading-[0.96] tracking-[-0.05em]">
              Put a risk check between context and action.
            </h1>
            <p className="mt-6 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Risk Gate verifies a signed country or corridor Risk Object, evaluates the current external-risk context and returns a bounded pre-decision recommendation before the customer&apos;s own system acts.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild size="lg" className="h-12 gap-2 px-6"><Link to="/pricing" hash="payment-checkout">Explore Risk Gate &amp; Pack Options <ArrowRight className="h-4 w-4" /></Link></Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6"><Link to="/intelligence">See live intelligence</Link></Button>
            </div>
            <p className="mt-5 max-w-3xl text-xs leading-5 text-muted-foreground">
              Direct x402 v2 payment-network support is configured for Base (8453), Polygon (137), Arc (5042), X Layer (196), and BNB Smart Chain (56); production real-money activation remains gated. One-time pack USDC network support is Base, Polygon, and Arc (pack funding also remains gated). Review terms on <Link to="/pricing" hash="payment-checkout" className="underline underline-offset-2">Pricing &amp; Checkout</Link>. API endpoints: <code className="font-mono">POST /api/v1/payments/usdc-risk-gate</code> and <code className="font-mono">POST /api/v1/risk-gate</code>. Decision support only; execution_authorized: false.
            </p>
          </div>

          <div className="rounded-[1.65rem] border border-border/65 bg-card/65 p-5 shadow-2xl shadow-black/20 backdrop-blur sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.17em] text-primary">Try Live Risk Gate (3 free calls/day)</p>
              <Badge variant="outline" className="font-mono text-[10px]">Ed25519 Signed</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs text-muted-foreground">
                Country (ISO3)
                <select
                  value={countryIso3}
                  onChange={(e) => setCountryIso3(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border/70 bg-background/80 px-3 py-2 font-mono text-xs text-foreground"
                >
                  {DEMO_COUNTRIES.map((c) => (
                    <option key={c.iso3} value={c.iso3}>{c.label}</option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-muted-foreground">
                Domain
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border/70 bg-background/80 px-3 py-2 font-mono text-xs text-foreground"
                >
                  {DEMO_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <Button
              type="button"
              onClick={runFreeDemo}
              disabled={loading}
              className="mt-4 h-10 w-full gap-2 font-mono text-xs"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? "Evaluating live Risk Object..." : `Run Free Risk Gate (${countryIso3})`}
            </Button>

            {demoError && (
              <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
                {demoError}
              </div>
            )}

            {demoResult ? (
              <div className="mt-4 space-y-2 rounded-xl border border-emerald-400/30 bg-background/60 p-4 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">verdict</span>
                  <span className="font-semibold text-emerald-300">{String(demoResult.recommended_action ?? demoResult.verdict ?? demoResult.entry_status ?? "DELIVERED")}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">signature</span>
                  <span>{String(demoResult.decision_signature_scheme ?? "Ed25519")}</span>
                </div>
                <div className="truncate text-[11px] text-muted-foreground">
                  sha256: {String(demoResult.decision_payload_sha256 ?? "verified")}
                </div>
                <div className="pt-2 text-[11px] text-primary">
                  <Link to="/pricing" hash="payment-checkout" className="underline underline-offset-2">
                    Upgrade to 500-credit pack ($15 one-time) or $0.05/call x402
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {OUTPUTS.map((output, index) => (
                  <div key={output} className="rounded-xl border border-border/60 bg-background/30 p-3">
                    <p className="font-mono text-[10px] text-primary">0{index + 1}</p>
                    <p className="mt-1 font-mono text-xs font-semibold">{output}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3">
              <p className="font-mono text-xs text-primary">execution_authorized = false</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">The customer keeps identity, permissions, policy enforcement and final execution.</p>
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

      <section className="mx-auto w-full max-w-7xl px-4 pb-6 pt-14 sm:px-6 sm:pt-18">
        <div className="rounded-[1.75rem] border border-primary/25 bg-card/50 p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Start self-serve in 30 seconds</p>
              <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Ship the Risk Gate before your next automated execution.</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Pay per call via x402 USDC ($0.05 FOCUSED, $0.15 STANDARD, $0.25 COMPLEX on Base, Polygon, Arc, X Layer, and BNB Smart Chain) or buy prepaid credit packs ($15 / $30 for 4,000 credits / $60). $0 charged on insufficient evidence.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-border/60 bg-background/80 p-3 font-mono text-xs text-foreground">{`curl -sS -X POST https://geomacro.live/api/v1/risk-gate -H "Content-Type: application/json" -d '{"mode":"demo","country_iso3":"IND","category":"GEOPOLITICS","tier":"basic_focused"}'`}</pre>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col">
              <Button asChild size="lg" className="gap-2"><Link to="/pricing">Buy Credit Pack ($15 / $30 / $60) <ArrowRight className="h-4 w-4" /></Link></Button>
              <Button asChild variant="outline" size="lg"><a href="/.well-known/x402.json">x402 & MCP Discovery</a></Button>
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
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}

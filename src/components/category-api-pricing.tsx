import {
  GEOMACRO_CAPABILITY_PRICING_VERSION,
} from "@/lib/capability-pricing-catalog";
import { GEOMACRO_OFFICIAL_API_CATALOG } from "@/lib/geomacro-official-api-branding";

const CATEGORY_API_LABELS = [
  { id: "geopolitics", name: "GEOMACRO Geopolitics API", category: "geopolitics" },
  { id: "macro_fx", name: "GEOMACRO Macro/FX API", category: "macro-fx" },
  { id: "critical_minerals", name: "GEOMACRO Critical Minerals API", category: "critical-minerals" },
] as const;

const VARIANTS = [
  { id: "existing_proof_preflight", label: "Focused (FOCUSED)", tier: "basic_focused", priceUsdc: "0.05", credits: 5 },
  { id: "standard", label: "Standard (STANDARD)", tier: "standard", priceUsdc: "0.15", credits: 15 },
  { id: "complex_multi_source", label: "Complex multi-source (COMPLEX)", tier: "complex_full", priceUsdc: "0.25", credits: 25 },
] as const;

const RISK_GATE_API_PATH: string = GEOMACRO_OFFICIAL_API_CATALOG.find(
  (candidate) => candidate.id === "risk_gate",
)?.path ?? (() => { throw new Error("Missing canonical Geomacro Risk Gate API"); })();

/** Public price display only. Category aliases share the canonical query engine and payment resource. */
export function CategoryApiPricing({showPrices=false}:{showPrices?:boolean}={}) {
  return (
    <section
      aria-labelledby="category-api-pricing-title"
      data-pricing-version={GEOMACRO_CAPABILITY_PRICING_VERSION}
      className="rounded-2xl border border-border p-5 sm:p-6"
    >
      <p className="gm-eyebrow">Three category APIs</p>
      <h2 id="category-api-pricing-title" className="mt-2 text-2xl font-semibold tracking-tight">
        Three category APIs. One intelligence engine.
      </h2>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
        One canonical Risk Gate endpoint serves all three categories. Select the evidence tier and pass
        <code className="mx-1">category</code> and <code>country_iso3</code> in the request. The credit equivalents use
        the published conversion of 1 credit = $0.01 USD. x402 v2 and prepaid USDC pack payment support is configured, but production real-money settlement remains gated.
      </p>
      <div className="mt-5 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[300px] text-left text-sm">
          <caption className="sr-only">
            Official GeoMacro commercial Risk Gate pricing by category and evidence tier
          </caption>
          <thead className="bg-muted/40">
            <tr>
              <th scope="col" className="p-4">Category API</th>
              {showPrices && VARIANTS.map((variant) => (
                <th key={variant.id} scope="col" className="p-4">
                  {variant.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CATEGORY_API_LABELS.map((api) => (
              <tr key={api.id} data-api-id={api.id} data-risk-gate-category={api.category} className="border-t border-border align-top">
                <th scope="row" className="p-4 font-medium">
                  <span className="block text-sm font-semibold">{api.name}</span>
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    Official commercial Risk Gate · category: {api.category}
                  </span>
                  <code className="mt-2 block break-all text-xs font-medium text-primary">
                    geomacro.live {RISK_GATE_API_PATH}
                  </code>
                </th>
                {showPrices && VARIANTS.map((variant) => (
                  <td
                    key={variant.id}
                    data-capability="risk_gate_bundle"
                    data-variant={variant.id}
                    data-price-usdc={variant.priceUsdc}
                    data-credit-equivalent={variant.credits}
                    className="p-4 font-mono font-medium"
                  >
                    <span className="block">{variant.priceUsdc} <span className="font-sans text-xs text-muted-foreground">USDC</span></span>
                    <span className="mt-1 block font-sans text-xs text-muted-foreground">{variant.credits} credits</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showPrices && (
        <p className="mt-4 text-sm font-medium" data-prepaid-credit-costs="5,15,25">
          Tier-weighted credit equivalents: Focused (FOCUSED) 5 credits ($0.05), Standard 15 credits ($0.15),
          Complex multi-source (COMPLEX) 25 credits ($0.25). 1 credit = $0.01 USD.
        </p>
      )}
      <div className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
        <p>
          All categories use one canonical endpoint: <code>geomacro.live/api/v1/risk-gate</code>.
          Pass <code>category: geopolitics | macro-fx | critical-minerals</code> and <code>country_iso3</code>
          in the JSON request, alongside the selected tier.
        </p>
        <p>
          Direct API and AI-agent consumers receive derived intelligence with Ed25519-signed GRO provenance
          and verified commercial redistribution rights. Every delivery remains subject to evidence, rights,
          signature and entitlement checks, with x402 v2 payment-network support configured on Base, Polygon, Arc, X Layer, and BNB Smart Chain; production real-money settlement remains gated.
        </p>
        <p>There is no category surcharge. The same tier price applies across all three categories.</p>
      </div>
            <div className="mt-8 border-t border-border pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="gm-eyebrow">Specialized Gate &amp; Screening APIs</p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight">
              Corridors, Sanctions, Airspace &amp; Watchlists: all starting at 0.05 USDC
            </h3>
          </div>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 font-mono text-xs font-medium text-primary">
            From 0.05 USDC / 5 credits
          </span>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[
            {
              name: "Corridor Risk Gate API",
              path: "/api/v1/corridors/gate",
              price: "0.05",
              credits: 5,
              desc: "Bilateral maritime chokepoint, war-risk bps, transit delay, and export-control gate.",
              sample: '{"origin_iso3":"CHN","destination_iso3":"DEU"}',
            },
            {
              name: "Sanctions & Entity Screen API",
              path: "/api/v1/sanctions/screen",
              price: "0.05",
              credits: 5,
              desc: "Country & entity screening against OFAC tiers, FATF AML status, and Federal Register notices.",
              sample: '{"country_iso3":"RUS","entity_name":"Example Logistics"}',
            },
            {
              name: "Airspace & FIR Notice API",
              path: "/api/v1/corridors/airspace",
              price: "0.05",
              credits: 5,
              desc: "Overflight restriction check, active FIR advisories, and reroute risk score.",
              sample: '{"country_iso3":"ISR"}',
            },
            {
              name: "Watchlist Portfolio Evaluator",
              path: "/api/v1/watchlists/evaluate",
              price: "0.05",
              credits: 5,
              desc: "Batch-evaluate up to 25 ISO3 countries for sanctions, chokepoints, and mineral controls.",
              sample: '{"countries":["CHN","TWN","ARE"]}',
            },
            {
              name: "Pre-Action Guard API",
              host: "guard.geomacro.live",
              path: "/api/v1/pre-action-guard",
              price: "0.05",
              credits: 5,
              desc: "25/25 live signals across Crypto Macro (13), On-Chain Exploits (7), and Equities Hidden Signals (5) with Ed25519 verdict.",
              sample: '{"tier":"standard","ticker":"NVDA"}',
              fullWidth: true,
            },
          ].map((endpoint) => (
            <article
              key={endpoint.path}
              data-store-endpoint={endpoint.path}
              className={`flex flex-col justify-between rounded-xl border border-border bg-card/50 p-4 transition-colors hover:border-primary/40 ${"fullWidth" in endpoint && endpoint.fullWidth ? "md:col-span-2" : ""}`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-sm font-semibold text-foreground">{endpoint.name}</h4>
                  <span className="shrink-0 rounded-md bg-primary/15 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                    {endpoint.price} USDC
                  </span>
                </div>
                <code className="mt-1.5 block break-all text-xs text-primary">
                  POST {("host" in endpoint && endpoint.host) ? endpoint.host : "geomacro.live"}{endpoint.path}
                </code>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{endpoint.desc}</p>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-border/60 bg-background/70 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                {endpoint.sample}
              </pre>
            </article>
          ))}
        </div>
      </div>

      <aside className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:p-5" aria-label="Official GeoMacro commercial Risk Gate">
        <p className="text-sm font-semibold">Official GEOMACRO Commercial Risk Gate</p>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Cryptographically signed, derived Risk Gate intelligence with Ed25519 GRO provenance and verified
          commercial redistribution and AI-agent usage rights. Built for direct API consumers, AI agents,
          and enterprise partner access. Pay-per-call x402 v2 USDC ($0.05-$0.25) has five configured networks (Base, Polygon, Arc, X Layer, and BNB Smart Chain); production real-money settlement remains gated. The endpoint is
          /api/v1/payments/usdc-risk-gate, or email contact@geomacro.live for custom one-time credit packs.
        </p>
      </aside>
    </section>
  );
}

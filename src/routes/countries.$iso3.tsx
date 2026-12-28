import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, CheckCircle2, Copy, Globe2, Lock, ShieldCheck, Ship, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { country195ByIso3 } from "@/lib/canonical-country-registry-195";
import { CHOKEPOINTS } from "@/lib/paid-risk-gate-geopolitics-matrix";

export const HOT_100_SEO_COUNTRIES = ["USA", "CHN", "IND", "DEU", "GBR", "JPN", "FRA", "KOR", "SGP", "ARE", "SAU", "BRA", "MEX", "CAN", "AUS", "IDN", "VNM", "THA", "MYS", "PHL", "NLD", "CHE", "ITA", "ESP", "POL", "TUR", "RUS", "UKR", "ISR", "IRN", "EGY", "ZAF", "NGA", "KEN", "ARG", "CHL", "COL", "PER", "COD", "ZMB", "KAZ", "UZB", "PAK", "BGD", "LKA", "MMR", "KHM", "NOR", "SWE", "FIN", "DNK", "BEL", "AUT", "IRL", "PRT", "GRC", "CZE", "ROU", "HUN", "QAT", "KWT", "OMN", "BHR", "JOR", "IRQ", "LBN", "SYR", "YEM", "ETH", "MAR", "DZA", "TUN", "GHA", "TZA", "AGO", "MOZ", "NAM", "BWA", "VEN", "ECU", "BOL", "PRY", "URY", "PAN", "CRI", "DOM", "CUB", "NZL", "BLR", "GEO", "ARM", "AZE", "MNG", "LAO", "NPL", "SDN", "LBY", "TCD", "MLI", "NER"] as const;

export const Route = createFileRoute("/countries/$iso3")({
  head: ({ params }) => {
    const code = (params.iso3 || "").toUpperCase();
    const country = country195ByIso3(code);
    const name = country?.name ?? code;
    const canonical = `https://geomacro.live/countries/${code}`;
    const title = `${name} (${code}) Geopolitical, FX & Sanctions Risk Gate API | GeoMacro`;
    const description = `Pre-execution geopolitical, macro/FX, critical minerals, sanctions, and trade corridor risk gate for ${name} (${code}). Ed25519-signed JSON, $0 on insufficient evidence.`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Dataset",
          name: `${name} (${code}) Country Risk Gate & Sanctions Intelligence`,
          description,
          url: canonical,
          creator: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
          isAccessibleForFree: true,
          license: "https://geomacro.live/terms",
          variableMeasured: [
            { "@type": "PropertyValue", name: "Country ISO3", value: code },
            { "@type": "PropertyValue", name: "Verification Standard", value: "Ed25519-Signed JSON" },
            { "@type": "PropertyValue", name: "Gate States", value: "CONTINUE, REDUCE_LIMIT, REQUIRE_APPROVAL, PAUSE" },
          ],
        },
        {
          "@type": "TechArticle",
          headline: `${name} (${code}) Geopolitical, FX & Sanctions Risk Gate API`,
          author: { "@type": "Organization", name: "GeoMacro Intelligence" },
          publisher: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
          mainEntityOfPage: canonical,
        },
      ],
    };
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonical },
      ],
      links: [{ rel: "canonical", href: canonical }],
      scripts: [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }],
    };
  },
  component: CountryRiskSeoPage,
});

function CountryRiskSeoPage() {
  const { iso3 } = Route.useParams();
  const [devTab, setDevTab] = useState<"curl" | "mcp">("curl");
  const [copied, setCopied] = useState(false);
  const code = (iso3 || "").toUpperCase();
  const country = country195ByIso3(code);

  if (!country) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Country not found: {code}</h1>
        <p className="text-muted-foreground">Browse supported countries or test the live Risk Gate API.</p>
        <div className="flex justify-center gap-3">
          <Link to="/risk-gate"><Button>Open Risk Gate</Button></Link>
          <Link to="/pricing"><Button variant="outline">View Pricing</Button></Link>
        </div>
      </div>
    );
  }

  const exposedCorridors = CHOKEPOINTS.filter((cp) => cp.countries.includes(country.iso3));
  const curlCmd = `curl -X POST https://geomacro.live/api/v1/risk-gate \\
  -H "Authorization: Bearer YOUR_GEOMACRO_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"request_id":"req_${code.toLowerCase()}_001","category":"geopolitics","country_iso3":"${code}","tier":"basic_focused"}'`;
  const mcpCmd = "npx -y geomacro-risk-gate-mcp";
  const activeSnippet = devTab === "curl" ? curlCmd : mcpCmd;

  const copySnippet = () => {
    navigator.clipboard?.writeText(activeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-8">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Circle Alliance Partner</span>
        <span>·</span>
        <span>Ed25519-Signed Objects</span>
        <span>·</span>
        <span className="font-semibold text-foreground">Insufficient evidence = $0</span>
        <span>·</span>
        <span>5-Chain x402 &amp; Prepaid API</span>
      </div>

      <section className="rounded-xl border bg-card p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary"><Globe2 className="mr-1 h-3.5 w-3.5" /> {country.iso3} / {country.iso2}</Badge>
          <Badge variant="outline">Ed25519-Signed JSON</Badge>
          <Badge variant="outline">Fail-Closed Gate</Badge>
          <Badge variant="outline">$0 on Insufficient Evidence</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {country.name} ({country.iso3}) Risk Gate &amp; Sanctions API
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          <strong className="text-foreground">Risk Summary:</strong> Screen cross-border payouts, supplier POs, treasury FX transfers, and trade corridors involving <strong className="text-foreground">{country.name} ({country.iso3})</strong> before execution. Every response returns a deterministic gate posture (<strong className="text-foreground">CONTINUE</strong>, <strong className="text-foreground">REDUCE_LIMIT</strong>, <strong className="text-foreground">REQUIRE_APPROVAL</strong>, or <strong className="text-foreground">PAUSE</strong>) signed with Ed25519, or fails closed at $0 when evidence is weak.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> Geopolitics &amp; Sanctions</div>
          <p className="mt-1 text-sm text-muted-foreground">OFAC, BIS, FATF, maritime chokepoints, and official security advisories.</p>
        </div>
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" /> Macro &amp; FX Stress</div>
          <p className="mt-1 text-sm text-muted-foreground">ECB/IMF macro signals, funding stress, and cross-border repatriation pressure.</p>
        </div>
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><Globe2 className="h-4 w-4" /> Corridors &amp; Minerals</div>
          <p className="mt-1 text-sm text-muted-foreground">Bilateral corridor gates, airspace FIR notices, and critical mineral / FEOC exposure.</p>
        </div>
      </div>

      {exposedCorridors.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Ship className="h-4 w-4" /> Exposed Maritime Chokepoints for {country.name}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {exposedCorridors.map((cp) => {
              const status = cp.warRiskBps >= 70 ? "REDUCE_LIMIT" : cp.warRiskBps >= 40 ? "REQUIRE_APPROVAL" : "CONTINUE";
              return (
                <Link
                  key={cp.id}
                  to="/corridors/$slug"
                  params={{ slug: cp.id }}
                  className="flex items-center justify-between rounded-lg border bg-card p-4 transition hover:border-foreground/40"
                >
                  <div>
                    <div className="font-medium text-sm">{cp.corridor}</div>
                    <div className="text-xs text-muted-foreground">{cp.region} · {cp.delayDays}d delay · +{cp.warRiskBps} bps</div>
                  </div>
                  <Badge variant={status === "CONTINUE" ? "outline" : "destructive"}>{status}</Badge>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="rounded-xl border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
            <Lock className="h-3.5 w-3.5" /> Signed Risk Gate Output Preview · {country.iso3}
          </div>
          <span className="font-mono text-xs text-muted-foreground">Ed25519 · Fail-closed</span>
        </div>
        <pre className="overflow-x-auto rounded-lg border bg-muted/60 p-4 text-xs leading-relaxed">
{`{
  "country_iso3": "${country.iso3}",
  "category": "geopolitics | macro | rare_earth",
  "ed25519_signed": true,
  "risk_score_0_100": `}<span className="select-none blur-[3px]">64</span>{`,
  "gate_posture": "`}<span className="select-none blur-[3px]">REQUIRE_APPROVAL</span>{`",
  "evidence_hash": "`}<span className="select-none blur-[3px]">sha256:9f4c...a81e</span>{`"
}`}
        </pre>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Keyless pay-per-call via 5-chain x402 ($0.05 USDC) or prepaid API keys from $15 one-time.</p>
          <Link to="/risk-gate">
            <Button size="sm">Unlock Full Risk Gate ($0.05) <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Terminal className="h-4 w-4" /> Quickstart for {country.name} ({country.iso3})
          </h2>
          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDevTab("curl")}
              className={`rounded px-3 py-1 font-medium transition ${devTab === "curl" ? "bg-foreground text-background" : "text-muted-foreground"}`}
            >
              cURL
            </button>
            <button
              type="button"
              onClick={() => setDevTab("mcp")}
              className={`rounded px-3 py-1 font-medium transition ${devTab === "mcp" ? "bg-foreground text-background" : "text-muted-foreground"}`}
            >
              MCP
            </button>
          </div>
        </div>
        <div className="relative">
          <pre className="overflow-x-auto rounded-lg border bg-muted p-4 pr-20 text-xs">{activeSnippet}</pre>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copySnippet}
            className="absolute right-2 top-2 h-7 px-2.5 text-xs"
          >
            {copied ? <><Check className="mr-1 h-3 w-3" /> Copied</> : <><Copy className="mr-1 h-3 w-3" /> Copy</>}
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link to="/pricing">
          <Button>Get Prepaid API Key (From $15) <ArrowRight className="ml-1.5 h-4 w-4" /></Button>
        </Link>
        <Link to="/risk-gate">
          <Button variant="outline">Explore Live Risk Gate</Button>
        </Link>
        <Link to="/docs">
          <Button variant="ghost">API &amp; MCP Docs</Button>
        </Link>
      </div>
    </div>
  );
}

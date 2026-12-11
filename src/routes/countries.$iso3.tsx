import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Globe2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { country195ByIso3 } from "@/lib/canonical-country-registry-195";

export const HOT_100_SEO_COUNTRIES = ["USA", "CHN", "IND", "DEU", "GBR", "JPN", "FRA", "KOR", "SGP", "ARE", "SAU", "BRA", "MEX", "CAN", "AUS", "IDN", "VNM", "THA", "MYS", "PHL", "NLD", "CHE", "ITA", "ESP", "POL", "TUR", "RUS", "UKR", "ISR", "IRN", "EGY", "ZAF", "NGA", "KEN", "ARG", "CHL", "COL", "PER", "COD", "ZMB", "KAZ", "UZB", "PAK", "BGD", "LKA", "MMR", "KHM", "NOR", "SWE", "FIN", "DNK", "BEL", "AUT", "IRL", "PRT", "GRC", "CZE", "ROU", "HUN", "QAT", "KWT", "OMN", "BHR", "JOR", "IRQ", "LBN", "SYR", "YEM", "ETH", "MAR", "DZA", "TUN", "GHA", "TZA", "AGO", "MOZ", "NAM", "BWA", "VEN", "ECU", "BOL", "PRY", "URY", "PAN", "CRI", "DOM", "CUB", "NZL", "BLR", "GEO", "ARM", "AZE", "MNG", "LAO", "NPL", "SDN", "LBY", "TCD", "MLI", "NER"] as const;

export const Route = createFileRoute("/countries/$iso3")({
  head: ({ params }) => {
    const code = (params.iso3 || "").toUpperCase();
    const country = country195ByIso3.get(code);
    const name = country?.name ?? code;
    const title = `${name} (${code}) Geopolitical, FX & Sanctions Risk Gate API | GeoMacro`;
    const description = `Pre-execution geopolitical, macro/FX, critical minerals, sanctions, and trade corridor risk gate for ${name} (${code}). Ed25519-signed JSON, $0 on insufficient evidence.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `https://geomacro.live/countries/${code}` },
      ],
    };
  },
  component: CountryRiskSeoPage,
});

function CountryRiskSeoPage() {
  const { iso3 } = Route.useParams();
  const code = (iso3 || "").toUpperCase();
  const country = country195ByIso3.get(code);

  if (!country) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Country not found: {code}</h1>
        <p className="mt-2 text-muted-foreground">Browse supported countries or test the live Risk Gate API.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/risk-gate"><Button>Open Risk Gate</Button></Link>
          <Link to="/pricing"><Button variant="outline">View Pricing</Button></Link>
        </div>
      </div>
    );
  }

  const curlCmd = `curl -X POST https://geomacro.live/api/v1/risk-gate \
  -H "Authorization: Bearer YOUR_GEOMACRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"request_id":"req_${code.toLowerCase()}_001","category":"geopolitics","country_iso3":"${code}","tier":"basic_focused"}'`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary"><Globe2 className="mr-1 h-3.5 w-3.5" /> {country.iso3} / {country.iso2}</Badge>
          <Badge variant="outline">Ed25519-Signed JSON</Badge>
          <Badge variant="outline">$0 on Insufficient Evidence</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {country.name} ({country.iso3}) Risk Gate &amp; Sanctions API
        </h1>
        <p className="text-muted-foreground text-base">
          Screen cross-border payouts, supplier POs, treasury FX transfers, and trade corridors involving{" "}
          <strong>{country.name}</strong> before execution. Returns deterministic gate states (CONTINUE, REDUCE_LIMIT, REQUIRE_APPROVAL, PAUSE) with cryptographic verification.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> Geopolitics &amp; Sanctions</div>
          <p className="mt-1 text-sm text-muted-foreground">OFAC, BIS, FATF, maritime chokepoints, and US State Dept advisories.</p>
        </div>
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" /> Macro &amp; FX Stress</div>
          <p className="mt-1 text-sm text-muted-foreground">Repatriation delays, ECB/IMF macro signals, and stablecoin peg stress.</p>
        </div>
        <div className="rounded-lg border p-4">
          <div className="font-semibold flex items-center gap-1.5"><Globe2 className="h-4 w-4" /> Corridors &amp; Minerals</div>
          <p className="mt-1 text-sm text-muted-foreground">Bilateral corridor gates, airspace FIR notices, and critical mineral / FEOC exposure.</p>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Quickstart API Call for {country.name} ({country.iso3})</h2>
        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-xs">{curlCmd}</pre>
      </div>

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

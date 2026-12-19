import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, Gem, Globe2, Lock, ShieldAlert, ShieldCheck, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { country195ByIso3 } from "@/lib/canonical-country-registry-195";
import { listCriticalMineralProfiles } from "@/lib/paid-risk-gate-minerals-matrix";

type MineralSeoSpec = {
  slug: string;
  label: string;
  match: readonly string[];
  summary: string;
};

export const SEO_MINERALS: readonly MineralSeoSpec[] = [
  { slug: "lithium", label: "Lithium", match: ["lithium"], summary: "Battery-grade lithium carbonate, hydroxide, and spodumene supply risk, export quotas, and FEOC origin exposure." },
  { slug: "rare-earths", label: "Rare Earths", match: ["rare earth"], summary: "Light and heavy rare earth elements (NdPr, Dy, monazite) refining concentration, export licensing, and magnet supply risk." },
  { slug: "cobalt", label: "Cobalt", match: ["cobalt"], summary: "EV battery cobalt mining, DRC royalty risk, refining concentration, and US IRA FEOC compliance screening." },
  { slug: "nickel", label: "Nickel", match: ["nickel"], summary: "Class 1 and laterite nickel supply risk, Indonesian export/smelter controls, and battery-grade origin traceability." },
  { slug: "copper", label: "Copper", match: ["copper"], summary: "Grid, EV, and industrial copper concentrate risk, mining royalties, and port/corridor disruption exposure." },
  { slug: "graphite", label: "Graphite", match: ["graphite"], summary: "Natural and synthetic anode graphite export controls, processing concentration, and alternative sourcing exposure." },
  { slug: "gallium", label: "Gallium", match: ["gallium"], summary: "Semiconductor and defense-grade gallium export licensing risk and supply-chain bottleneck monitoring." },
  { slug: "germanium", label: "Germanium", match: ["germanium"], summary: "Fiber-optic, infrared, and semiconductor germanium export controls and allied refining capacity." },
  { slug: "antimony", label: "Antimony", match: ["antimony"], summary: "Flame-retardant and defense antimony trioxide export restrictions and upstream origin diversification." },
  { slug: "uranium", label: "Uranium", match: ["uranium"], summary: "Nuclear fuel uranium mining, conversion, and sanctions/geopolitical supply risk across key producers." },
  { slug: "bauxite", label: "Bauxite & Aluminum", match: ["bauxite", "aluminum"], summary: "Bauxite ore and primary aluminum supply risk, Guinea/Indonesia export policies, and energy-cost sensitivity." },
  { slug: "manganese", label: "Manganese", match: ["manganese"], summary: "Battery and steel-grade manganese ore supply risk and shipping corridor exposure." },
  { slug: "platinum-group-metals", label: "Platinum Group Metals (PGMs)", match: ["platinum", "palladium"], summary: "Platinum, palladium, and rhodium supply concentration, South Africa/Russia risk, and sanctions screening." },
  { slug: "tungsten", label: "Tungsten", match: ["tungsten"], summary: "Defense and tooling tungsten concentrate risk, export licensing, and non-FEOC sourcing." },
  { slug: "tin", label: "Tin", match: ["tin"], summary: "Electronics solder tin supply risk, Myanmar/Indonesia export disruptions, and smelting concentration." },
  { slug: "chromium", label: "Chromium", match: ["chromium", "chromite"], summary: "Stainless steel and alloy chromium/chromite supply risk and producer export-policy tracking." },
  { slug: "titanium", label: "Titanium", match: ["titanium"], summary: "Aerospace and industrial titanium sponge supply risk, sanctions exposure, and allied alternatives." },
  { slug: "phosphate", label: "Phosphate", match: ["phosphate"], summary: "LFP battery and fertilizer phosphate rock export exposure and regional trade concentration." },
] as const;

function findMineralSpec(slug: string) {
  return SEO_MINERALS.find((m) => m.slug === slug.toLowerCase());
}

function prettyEnum(val: string) {
  return val.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function mineralProfilesFor(spec: MineralSeoSpec) {
  return listCriticalMineralProfiles().filter((p) =>
    p.key_minerals.some((km) => spec.match.some((m) => km.toLowerCase().includes(m))),
  );
}

export const Route = createFileRoute("/minerals/$slug")({
  head: ({ params }) => {
    const spec = findMineralSpec(params.slug || "");
    const label = spec?.label ?? params.slug;
    const profiles = spec ? mineralProfilesFor(spec) : [];
    const restricted = profiles.filter((p) => p.export_restriction_tier === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE").length;
    const gateStatus = restricted >= 2 ? "REDUCE_LIMIT" : restricted === 1 ? "REQUIRE_APPROVAL" : "CONTINUE";
    const title = `${label} Export & Supply Risk (${gateStatus}) | GeoMacro`;
    const description = spec
      ? `${label} risk across ${profiles.length} countries (${restricted} export-controlled). Status: ${gateStatus}. Inspect verified tables or pull Ed25519-signed JSON via x402 API.`
      : `Live country-level ${label} supply risk, HS codes, export restrictions, and FEOC compliance signals.`;
    const canonical = `https://geomacro.live/minerals/${params.slug}`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Dataset",
          name: `${label} Supply Chain & Export Control Risk Intelligence`,
          description,
          url: canonical,
          creator: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
          isAccessibleForFree: true,
          license: "https://geomacro.live/terms",
          variableMeasured: [
            { "@type": "PropertyValue", name: "Exposed Countries", value: String(profiles.length) },
            { "@type": "PropertyValue", name: "Active Export Controls", value: String(restricted) },
            { "@type": "PropertyValue", name: "Gate Status", value: gateStatus },
          ],
        },
        {
          "@type": "TechArticle",
          headline: `${label} Supply Chain & Export Control Risk Status`,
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
      scripts: [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }],
    };
  },
  component: MineralRiskSeoPage,
});

function MineralRiskSeoPage() {
  const { slug } = Route.useParams();
  const [devTab, setDevTab] = useState<"curl" | "mcp">("curl");
  const [copied, setCopied] = useState(false);
  const spec = findMineralSpec(slug);

  if (!spec) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Mineral not found: {slug}</h1>
        <p className="text-muted-foreground">Browse our live critical minerals matrix and trade corridors.</p>
        <div className="flex justify-center gap-3">
          <Link to="/corridors"><Button>Open Corridors &amp; Minerals</Button></Link>
          <Link to="/risk-gate"><Button variant="outline">Open Risk Gate</Button></Link>
        </div>
      </div>
    );
  }

  const profiles = mineralProfilesFor(spec);
  const restrictedCount = profiles.filter((p) => p.export_restriction_tier === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE").length;
  const feocCount = profiles.filter((p) => p.feoc_compliance_flag === "US_IRA_FEOC_RESTRICTED").length;
  const gateStatus = restrictedCount >= 2 ? "REDUCE_LIMIT" : restrictedCount === 1 ? "REQUIRE_APPROVAL" : "CONTINUE";
  const primaryIso = profiles[0]?.country_iso3 ?? "CHN";

  const curlCmd = `curl -X POST https://geomacro.live/api/v1/risk-gate \
  -H "Authorization: Bearer YOUR_GEOMACRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"request_id":"req_${spec.slug.replaceAll("-", "_")}_001","category":"critical_minerals","country_iso3":"${primaryIso}","tier":"standard"}'`;
  const mcpCmd = "npx -y geomacro-risk-gate-mcp";
  const activeSnippet = devTab === "curl" ? curlCmd : mcpCmd;

  const copySnippet = () => {
    navigator.clipboard?.writeText(activeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Circle Alliance Partner</span>
        <span>·</span>
        <span>Ed25519-Signed Objects</span>
        <span>·</span>
        <span className="font-semibold text-foreground">Insufficient evidence = $0</span>
        <span>·</span>
        <span>1,195+ npm downloads</span>
      </div>

      <section className="rounded-xl border bg-card p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary"><Gem className="mr-1 h-3.5 w-3.5" /> Critical Mineral Monitor</Badge>
          <Badge variant={gateStatus === "CONTINUE" ? "outline" : "destructive"}>Status: {gateStatus}</Badge>
          <Badge variant="outline">{profiles.length} Key Countries</Badge>
          <Badge variant="outline">{restrictedCount} Active Export Controls</Badge>
          {feocCount > 0 && <Badge variant="outline">{feocCount} FEOC Restricted</Badge>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {spec.label} Supply Chain &amp; Export Control Risk
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground max-w-3xl">
          <strong className="text-foreground">Risk Summary:</strong> {spec.summary} GeoMacro tracks {profiles.length} key {spec.label.toLowerCase()} countries, with {restrictedCount} under active export controls or quotas and {feocCount} flagged as US IRA FEOC restricted. Current recommended baseline posture: <strong className="text-foreground">{gateStatus}</strong>.
        </p>
      </section>

      <div className="rounded-lg border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Country</th>
              <th className="px-4 py-3 font-medium">Supply Role</th>
              <th className="px-4 py-3 font-medium">Export Status</th>
              <th className="px-4 py-3 font-medium">FEOC / Origin</th>
              <th className="px-4 py-3 font-medium">Lead-Time Delay</th>
              <th className="px-4 py-3 font-medium">Cost Pressure</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {profiles.map((p) => {
              const name = country195ByIso3(p.country_iso3)?.name ?? p.country_iso3;
              const isRestricted = p.export_restriction_tier === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE";
              return (
                <tr key={p.country_iso3} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      to="/countries/$iso3"
                      params={{ iso3: p.country_iso3 }}
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      <Globe2 className="h-3.5 w-3.5 text-muted-foreground" />
                      {name} ({p.country_iso3})
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{prettyEnum(p.mineral_supply_role)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={isRestricted ? "destructive" : "outline"} className="text-xs">
                      {isRestricted ? <ShieldAlert className="mr-1 h-3 w-3" /> : <ShieldCheck className="mr-1 h-3 w-3" />}
                      {prettyEnum(p.export_restriction_tier)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{prettyEnum(p.feoc_compliance_flag)}</td>
                  <td className="px-4 py-3">{p.supply_lead_time_delay_days} days</td>
                  <td className="px-4 py-3">+{p.supply_cost_pressure_bps} bps</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="relative overflow-hidden rounded-xl border p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="h-4 w-4 text-primary" />
          Need the signed audit trail behind this {spec.label} exposure?
        </div>
        <div className="select-none blur-[3px] opacity-60 text-xs font-mono space-y-1 pointer-events-none" aria-hidden="true">
          <div>{`{ "decision": "${gateStatus}", "mineral": "${spec.slug}", "country_iso3": "${primaryIso}",`}</div>
          <div>{`  "exposure_multiplier": ${restrictedCount > 0 ? "0.5" : "1.0"}, "procurement_checklist": ["Verify export license", "Screen FEOC origin"],`}</div>
          <div>{`  "ed25519_signature": "SIGNED_AT_EXECUTION_BASE64..." }`}</div>
        </div>
        <p className="text-sm text-muted-foreground">
          Unlock second-order FEOC/supply-chain impact, HS-code checklists, and a cryptographically signed Ed25519 receipt. Zero charge if evidence is insufficient.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/risk-gate"><Button>Run Live Risk Gate (3 Free Checks/Day) <ArrowRight className="ml-1.5 h-4 w-4" /></Button></Link>
          <Link to="/pricing"><Button variant="outline">Pay-per-call via x402 USDC ($0.05)</Button></Link>
        </div>
      </section>

      <section className="rounded-xl border p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Terminal className="h-4 w-4" /> Plug {spec.label} risk into your app or AI agent
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant={devTab === "curl" ? "default" : "outline"} onClick={() => setDevTab("curl")}>cURL / REST</Button>
            <Button size="sm" variant={devTab === "mcp" ? "default" : "outline"} onClick={() => setDevTab("mcp")}>MCP Server</Button>
          </div>
        </div>
        <div className="relative">
          <pre className="overflow-x-auto rounded-lg border bg-muted p-4 pr-20 text-xs">{activeSnippet}</pre>
          <Button size="sm" variant="secondary" className="absolute right-2 top-2" onClick={copySnippet}>
            {copied ? <><Check className="mr-1 h-3.5 w-3.5" /> Copied</> : <><Copy className="mr-1 h-3.5 w-3.5" /> Copy</>}
          </Button>
        </div>
      </section>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Explore Other Critical Minerals</h2>
        <div className="flex flex-wrap gap-2">
          {SEO_MINERALS.filter((m) => m.slug !== spec.slug).map((m) => (
            <Link key={m.slug} to="/minerals/$slug" params={{ slug: m.slug }}>
              <Badge variant="outline" className="cursor-pointer hover:bg-muted">{m.label}</Badge>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

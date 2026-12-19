import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, Globe2, Lock, ShieldAlert, Ship, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { country195ByIso3 } from "@/lib/canonical-country-registry-195";
import { CHOKEPOINTS } from "@/lib/paid-risk-gate-geopolitics-matrix";
import { getLiveChokepoints } from "@/lib/live-chokepoints.server";

function findChokepoint(slug: string) {
  return CHOKEPOINTS.find((c) => c.id === slug.toLowerCase());
}

export const Route = createFileRoute("/corridors_/$slug")({
  loader: async ({ params }) => {
    try {
      const live = await getLiveChokepoints();
      const record = live.chokepoints.find((c) => c.id === (params.slug || "").toLowerCase()) ?? null;
      return { record, generatedAt: live.generated_at };
    } catch {
      return { record: null, generatedAt: new Date().toISOString() };
    }
  },
  head: ({ params }) => {
    const cp = findChokepoint(params.slug || "");
    const label = cp?.corridor ?? params.slug;
    const status = cp && cp.warRiskBps >= 70 ? "REDUCE_LIMIT" : cp && cp.warRiskBps >= 40 ? "REQUIRE_APPROVAL" : "CONTINUE";
    const title = `${label} Chokepoint Risk (${cp ? `${cp.delayDays}d delay` : status}) | GeoMacro`;
    const description = cp
      ? `${cp.corridor} (${cp.region}) transit delays (${cp.delayDays} days), war-risk surcharge (+${cp.warRiskBps} bps), and ${cp.countries.length} exposed countries. Status: ${status}.`
      : `Live maritime chokepoint risk intelligence for ${label}.`;
    const canonical = `https://geomacro.live/corridors/${params.slug}`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Dataset",
          name: `${label} Maritime Chokepoint Risk & Transit Delay`,
          description,
          url: canonical,
          creator: { "@type": "Organization", name: "GeoMacro", url: "https://geomacro.live" },
          isAccessibleForFree: true,
          license: "https://geomacro.live/terms",
          variableMeasured: cp
            ? [
                { "@type": "PropertyValue", name: "Estimated Delay Days", value: cp.delayDays },
                { "@type": "PropertyValue", name: "War Risk Insurance Bps", value: String(cp.warRiskBps) },
                { "@type": "PropertyValue", name: "Gate Status", value: status },
              ]
            : [],
        },
        {
          "@type": "TechArticle",
          headline: `${label} Maritime Chokepoint Status & Delay Impact`,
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
  component: CorridorSeoPage,
});

function CorridorSeoPage() {
  const { slug } = Route.useParams();
  const { record, generatedAt } = Route.useLoaderData();
  const [devTab, setDevTab] = useState<"curl" | "mcp">("curl");
  const [copied, setCopied] = useState(false);
  const cp = findChokepoint(slug);

  if (!cp) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold">Corridor not found: {slug}</h1>
        <p className="text-muted-foreground">Browse all monitored global maritime chokepoints.</p>
        <div className="flex justify-center gap-3">
          <Link to="/corridors"><Button>Open Corridors Monitor</Button></Link>
          <Link to="/risk-gate"><Button variant="outline">Open Risk Gate</Button></Link>
        </div>
      </div>
    );
  }

  const gateStatus = cp.warRiskBps >= 70 ? "REDUCE_LIMIT" : cp.warRiskBps >= 40 ? "REQUIRE_APPROVAL" : "CONTINUE";
  const curlCmd = `curl -s https://geomacro.live/api/v1/corridors/chokepoints`;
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
        <span>IMF PortWatch Live Feed</span>
      </div>

      <section className="rounded-xl border bg-card p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary"><Ship className="mr-1 h-3.5 w-3.5" /> Maritime Chokepoint</Badge>
          <Badge variant={gateStatus === "CONTINUE" ? "outline" : "destructive"}>Status: {gateStatus}</Badge>
          <Badge variant="outline">{cp.region}</Badge>
          {record?.data_freshness === "LIVE_IMF_PORTWATCH" && <Badge variant="outline">Live PortWatch Reading</Badge>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {cp.corridor} Risk &amp; Transit Delay Monitor
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          <strong className="text-foreground">Risk Summary:</strong> {cp.corridor} ({cp.region}) currently carries an estimated transit delay of <strong className="text-foreground">{cp.delayDays} days</strong> and <strong className="text-foreground">+{cp.warRiskBps} bps</strong> war-risk insurance pressure across {cp.countries.length} exposed economies. Current baseline gate posture: <strong className="text-foreground">{gateStatus}</strong>. Updated {generatedAt.slice(0, 10)}.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Estimated Delay</div>
          <div className="mt-1 text-2xl font-bold">{cp.delayDays} days</div>
        </div>
        <div className="rounded-lg border p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">War-Risk Insurance</div>
          <div className="mt-1 text-2xl font-bold">+{cp.warRiskBps} bps</div>
        </div>
        <div className="rounded-lg border p-4">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Exposed Countries</div>
          <div className="mt-1 text-2xl font-bold">{cp.countries.length}</div>
        </div>
      </div>

      {record?.live_transit && (
        <div className="rounded-lg border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Observed Date</th>
                <th className="px-4 py-3 font-medium">Total Vessels</th>
                <th className="px-4 py-3 font-medium">Cargo</th>
                <th className="px-4 py-3 font-medium">Tankers</th>
                <th className="px-4 py-3 font-medium">Capacity (MT)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-4 py-3">{record.live_transit.observed_date}</td>
                <td className="px-4 py-3 font-semibold">{record.live_transit.vessels_total ?? "-"}</td>
                <td className="px-4 py-3">{record.live_transit.vessels_cargo ?? "-"}</td>
                <td className="px-4 py-3">{record.live_transit.vessels_tanker ?? "-"}</td>
                <td className="px-4 py-3">{record.live_transit.capacity_mt != null ? Math.round(record.live_transit.capacity_mt).toLocaleString() : "-"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <ShieldAlert className="h-5 w-5" /> Exposed Countries &amp; Risk Gates
        </h2>
        <div className="flex flex-wrap gap-2">
          {cp.countries.map((iso) => {
            const name = country195ByIso3(iso)?.name ?? iso;
            return (
              <Link key={iso} to="/countries/$iso3" params={{ iso3: iso }}>
                <Badge variant="outline" className="cursor-pointer hover:bg-muted inline-flex items-center gap-1">
                  <Globe2 className="h-3 w-3" /> {name} ({iso})
                </Badge>
              </Link>
            );
          })}
        </div>
      </div>

      <section className="relative overflow-hidden rounded-xl border p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Lock className="h-4 w-4 text-primary" />
          Need the signed bilateral corridor gate for your shipment?
        </div>
        <div className="select-none blur-[3px] opacity-60 text-xs font-mono space-y-1 pointer-events-none" aria-hidden="true">
          <div>{`{ "corridor": "${cp.id}", "decision": "${gateStatus}", "war_risk_bps": ${cp.warRiskBps},`}</div>
          <div>{`  "reroute_delay_days": "${cp.delayDays}", "ed25519_signature": "SIGNED_AT_EXECUTION_BASE64..." }`}</div>
        </div>
        <p className="text-sm text-muted-foreground">
          Combine origin, destination, chokepoint risk, and sanctions into one fail-closed Ed25519-signed receipt. Zero charge if evidence is insufficient.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/risk-gate"><Button>Run Live Risk Gate (3 Free Checks/Day) <ArrowRight className="ml-1.5 h-4 w-4" /></Button></Link>
          <Link to="/pricing"><Button variant="outline">Pay-per-call via x402 USDC ($0.05)</Button></Link>
        </div>
      </section>

      <section className="rounded-xl border p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Terminal className="h-4 w-4" /> Plug {cp.corridor} risk into your app or AI agent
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
        <h2 className="text-lg font-semibold">Other Maritime Chokepoints</h2>
        <div className="flex flex-wrap gap-2">
          {CHOKEPOINTS.filter((c) => c.id !== cp.id).map((c) => (
            <Link key={c.id} to="/corridors/$slug" params={{ slug: c.id }}>
              <Badge variant="outline" className="cursor-pointer hover:bg-muted">{c.corridor}</Badge>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

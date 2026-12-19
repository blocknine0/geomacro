import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Globe2, ShieldAlert, Ship } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { country195ByIso3 } from "@/lib/canonical-country-registry-195";
import { CHOKEPOINTS } from "@/lib/paid-risk-gate-geopolitics-matrix";

function findChokepoint(slug: string) {
  return CHOKEPOINTS.find((c) => c.id === slug.toLowerCase());
}

export const Route = createFileRoute("/corridors_/$slug")({
  head: ({ params }) => {
    const cp = findChokepoint(params.slug || "");
    const label = cp?.corridor ?? params.slug;
    const title = `${label} Maritime Chokepoint Risk & Delay API | GeoMacro`;
    const description = cp
      ? `Monitor ${cp.corridor} (${cp.region}) transit delays (${cp.delayDays} days), war-risk insurance (${cp.warRiskBps} bps), and affected country risk gates.`
      : `Live maritime chokepoint risk intelligence for ${label}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `https://geomacro.live/corridors/${params.slug}` },
      ],
    };
  },
  component: CorridorSeoPage,
});

function CorridorSeoPage() {
  const { slug } = Route.useParams();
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

  const curlCmd = `curl -s https://geomacro.live/api/v1/corridors/chokepoints`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary"><Ship className="mr-1 h-3.5 w-3.5" /> Maritime Chokepoint</Badge>
          <Badge variant="outline">{cp.region}</Badge>
          <Badge variant="outline">IMF PortWatch Integrated</Badge>
        </div>
        <h1 className="text-3xl font-bold tracking-tight">
          {cp.corridor} Risk &amp; Transit Delay Monitor
        </h1>
        <p className="text-muted-foreground text-base">
          Track geopolitical disruption, war-risk insurance surcharge pressure, and shipping delays across{" "}
          <strong>{cp.corridor}</strong> for freight, procurement, and cross-border treasury teams.
        </p>
      </div>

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

      <div className="space-y-2">
        <h2 className="text-xl font-semibold">Live Chokepoints API</h2>
        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 text-xs">{curlCmd}</pre>
      </div>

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

      <div className="flex flex-wrap gap-3 pt-2">
        <Link to="/corridors"><Button>Live Chokepoint Monitor <ArrowRight className="ml-1.5 h-4 w-4" /></Button></Link>
        <Link to="/risk-gate"><Button variant="outline">Open Risk Gate</Button></Link>
        <Link to="/pricing"><Button variant="outline">View Pricing</Button></Link>
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Calendar, Download, Search, Ship, Gem } from "lucide-react";
import { Input } from "@/components/ui/input";
import { getLiveChokepoints } from "@/lib/live-chokepoints.server";
import { listCriticalMineralProfiles } from "@/lib/paid-risk-gate-minerals-matrix";
import { listForwardCatalysts, type CatalystCategory } from "@/lib/forward-catalysts";

const TITLE = "Corridors, Critical Minerals & Forward Catalysts · GeoMacro Live";
const DESCRIPTION =
  "Live maritime chokepoint monitor (IMF PortWatch), 34-country critical minerals export-control matrix, and official 30/60/90-day forward catalyst calendar.";
const URL = "https://geomacro.live/corridors";

function daysUntil(startDate: string) {
  const diff = Math.ceil((Date.parse(startDate + "T00:00:00Z") - Date.now()) / 86400000);
  if (diff <= 0) return "Active / Today";
  if (diff === 1) return "In 1 day";
  return `In ${diff} days`;
}

function prettyRole(role: string) {
  return role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function prettyRestriction(tier: string) {
  const map: Record<string, { label: string; cls: string }> = {
    EXPORT_CONTROLS_OR_QUOTA_ACTIVE: {
      label: "Export Quota Active",
      cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    },
    ROYALTY_OR_BENEFICIATION_WATCH: {
      label: "Royalty Watch",
      cls: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    },
    NONE_OBSERVED: {
      label: "Open / Standard",
      cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    },
  };
  return map[tier] ?? { label: prettyRole(tier), cls: "border-border bg-background/60 text-muted-foreground" };
}

function prettyFeoc(flag: string) {
  const map: Record<string, { label: string; cls: string }> = {
    US_IRA_FEOC_RESTRICTED: {
      label: "FEOC Restricted",
      cls: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    },
    ALLIED_MSP_OR_FTA_ELIGIBLE: {
      label: "Allied / FTA Eligible",
      cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    },
    NEUTRAL_OR_UNCLASSIFIED: {
      label: "Unclassified",
      cls: "border-border bg-background/60 text-muted-foreground",
    },
  };
  return map[flag] ?? { label: prettyRole(flag), cls: "border-border bg-background/60 text-muted-foreground" };
}

export const Route = createFileRoute("/corridors")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  loader: async () => {
    const [chokepoints, minerals, catalysts] = await Promise.all([
      getLiveChokepoints(),
      Promise.resolve(listCriticalMineralProfiles()),
      Promise.resolve(listForwardCatalysts({ days: 90 })),
    ]);
    return { chokepoints, minerals, catalysts };
  },
  component: CorridorsPage,
});

function CorridorsPage() {
  const { chokepoints, minerals, catalysts } = Route.useLoaderData();
  const [mineralQuery, setMineralQuery] = useState("");
  const [restrictionFilter, setRestrictionFilter] = useState<string>("ALL");
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30);
  const [catalystCat, setCatalystCat] = useState<CatalystCategory | "all">("all");

  const filteredMinerals = useMemo(() => {
    const q = mineralQuery.trim().toLowerCase();
    return minerals.filter((m) => {
      if (restrictionFilter !== "ALL" && m.export_restriction_tier !== restrictionFilter) return false;
      if (!q) return true;
      return (
        m.country_iso3.toLowerCase().includes(q) ||
        m.key_minerals.some((k) => k.toLowerCase().includes(q)) ||
        m.affected_hs_codes.some((h) => h.includes(q))
      );
    });
  }, [minerals, mineralQuery, restrictionFilter]);

  const filteredCatalysts = useMemo(() => {
    const endMs = Date.now() + horizonDays * 86400000;
    const endIso = new Date(endMs).toISOString().slice(0, 10);
    return catalysts.filter((c) => {
      if (c.start_date > endIso) return false;
      if (catalystCat !== "all" && c.category !== catalystCat) return false;
      return true;
    });
  }, [catalysts, horizonDays, catalystCat]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 space-y-12">
      <header className="grid gap-8 rounded-2xl border border-border/70 bg-card/40 p-6 backdrop-blur-md sm:p-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.8fr)] lg:items-center">
        <div className="space-y-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Corridors · Critical Minerals · Catalysts
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Supply Corridors &amp; Forward Risk Desk
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Live maritime chokepoint telemetry from IMF PortWatch, 34-country critical minerals export-control mapping,
            and official 30/60/90-day macro and geopolitical catalyst schedules.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Public JSON:</span>
            <a href="/api/v1/corridors/chokepoints" target="_blank" rel="noreferrer" className="rounded-md border border-border bg-background/60 px-2.5 py-1 font-mono text-primary hover:border-primary/50">
              chokepoints
            </a>
            <a href="/api/v1/corridors/minerals" target="_blank" rel="noreferrer" className="rounded-md border border-border bg-background/60 px-2.5 py-1 font-mono text-primary hover:border-primary/50">
              minerals
            </a>
            <a href="/api/v1/catalysts?days=30" target="_blank" rel="noreferrer" className="rounded-md border border-border bg-background/60 px-2.5 py-1 font-mono text-primary hover:border-primary/50">
              catalysts
            </a>
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-background/60 p-5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-primary">Live Desk Snapshot</p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg border border-border/60 bg-card/60 p-3">
              <p className="font-mono text-xl font-semibold text-foreground">{chokepoints.chokepoints.length}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Chokepoints</p>
            </div>
            <div className="rounded-lg border border-border/60 bg-card/60 p-3">
              <p className="font-mono text-xl font-semibold text-foreground">{minerals.length}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Minerals</p>
            </div>
            <div className="rounded-lg border border-border/60 bg-card/60 p-3">
              <p className="font-mono text-xl font-semibold text-foreground">{catalysts.length}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Catalysts</p>
            </div>
          </div>
          <Link to="/pricing" className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90">
            Gate these corridors via API ($0.05) <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ship className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-lg font-semibold tracking-tight text-foreground">8 Maritime Chokepoints</h2>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {chokepoints.live_feed_status === "LIVE"
              ? `IMF PortWatch Live (${chokepoints.live_matched_count}/8 matched)`
              : "GeoMacro Verified Baseline"}
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-border/60">
          <div className="grid gap-px md:grid-cols-2">
            {chokepoints.chokepoints.map((cp) => (
              <div key={cp.id} className="flex flex-col justify-between gap-3 bg-card/95 p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-medium text-foreground">{cp.corridor}</h3>
                      <p className="text-xs text-muted-foreground">{cp.region}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-background/70 px-2.5 py-0.5 font-mono text-[11px] text-foreground">
                      +{cp.war_risk_insurance_bps} bps
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground">
                    <span>Delay: {cp.estimated_transit_delay_days}d</span>
                    {cp.live_transit ? (
                      <span className="text-primary">
                        Transits ({cp.live_transit.observed_date}): {cp.live_transit.vessels_total ?? "-"} vessels
                      </span>
                    ) : (
                      <span>Baseline verified</span>
                    )}
                  </div>
                </div>

                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  Corridor ISO3: {cp.countries.slice(0, 8).join(", ")}
                  {cp.countries.length > 8 ? ` +${cp.countries.length - 8}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gem className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Critical Minerals &amp; Export Controls ({filteredMinerals.length} countries)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={mineralQuery}
                onChange={(e) => setMineralQuery(e.target.value)}
                placeholder="Search ISO3, lithium, 2846..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            {(
              [
                ["ALL", "All"],
                ["EXPORT_CONTROLS_OR_QUOTA_ACTIVE", "Export Controls"],
                ["ROYALTY_OR_BENEFICIATION_WATCH", "Royalty Watch"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRestrictionFilter(val)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  restrictionFilter === val
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-card/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-border bg-card/95">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border/70 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">ISO3</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Key Minerals</th>
                <th className="px-4 py-3">HS Codes</th>
                <th className="px-4 py-3">Export Tier</th>
                <th className="px-4 py-3">FEOC</th>
                <th className="px-4 py-3 text-right">Delay / Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredMinerals.slice(0, 16).map((m) => (
                <tr key={m.country_iso3} className="hover:bg-background/40">
                  <td className="px-4 py-3 font-mono font-semibold text-foreground">{m.country_iso3}</td>
                  <td className="px-4 py-3 text-muted-foreground">{prettyRole(m.mineral_supply_role)}</td>
                  <td className="px-4 py-3 text-foreground">{m.key_minerals.slice(0, 3).join(", ")}</td>
                  <td className="px-4 py-3 font-mono text-muted-foreground">{m.affected_hs_codes.join(", ")}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${prettyRestriction(m.export_restriction_tier).cls}`}>
                      {prettyRestriction(m.export_restriction_tier).label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${prettyFeoc(m.feoc_compliance_flag).cls}`}>
                      {prettyFeoc(m.feoc_compliance_flag).label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                    {m.supply_lead_time_delay_days}d · +{m.supply_cost_pressure_bps}bps
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-lg font-semibold tracking-tight text-foreground">Forward Catalyst Calendar</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Horizon</span>
            {([30, 60, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizonDays(d)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors ${
                  horizonDays === d
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-card/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                {d}d
              </button>
            ))}
            <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" aria-hidden />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Topic</span>
            {(["all", "geopolitics", "macro", "rare_earth"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatalystCat(cat)}
                className={`rounded-lg border px-2.5 py-1 text-xs capitalize transition-colors ${
                  catalystCat === cat
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-card/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat === "rare_earth" ? "Minerals" : cat}
              </button>
            ))}
            <a
              href={`/api/v1/catalysts?days=${horizonDays}&category=${catalystCat}&format=csv`}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary/50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              CSV
            </a>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card/95">
          <ul className="divide-y divide-border/60">
            {filteredCatalysts.map((c) => (
              <li key={c.id} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                    <span className="text-foreground">{c.start_date}</span>
                    <span>· {daysUntil(c.start_date)}</span>
                    <span>· {c.type}</span>
                    <span>· {c.region}</span>
                  </div>
                  <p className="text-sm font-medium text-foreground">{c.title}</p>
                  <p className="text-xs text-muted-foreground">{c.summary}</p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <div className="text-right">
                    <p className="font-mono text-sm font-semibold text-primary">{c.attention_index}</p>
                    <p className="font-mono text-[10px] uppercase text-muted-foreground">Index</p>
                  </div>
                  <a
                    href={c.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/50 hover:text-primary"
                  >
                    {c.source_name} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-6 text-xs text-muted-foreground">
        <span>Need programmatic Risk Gate gating for these corridors?</span>
        <div className="flex gap-4 font-medium">
          <Link to="/pricing" className="text-primary hover:underline">Open Store &amp; API →</Link>
          <Link to="/intelligence" className="text-primary hover:underline">Live Intelligence →</Link>
        </div>
      </footer>
    </main>
  );
}

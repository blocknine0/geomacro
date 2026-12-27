import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Radio } from "lucide-react";

type ActionPosture = "PAUSE" | "REQUIRE_APPROVAL" | "REDUCE_LIMIT" | "CONTINUE" | "OBSERVED";

interface FindCard {
  id: string;
  domain: string;
  published_at: string;
  headline: string;
  why_it_matters?: string;
  subjects?: {
    countries?: string[];
  };
}

interface PulseData {
  status: "GREEN" | "YELLOW" | "RED" | "UNKNOWN";
  active_signal_count: number;
  domain_counts?: Record<string, number>;
  generated_at?: string;
}

interface PlottedSignal {
  id: string;
  iso3: string;
  lon: number;
  lat: number;
  x: number;
  y: number;
  domain: string;
  posture: ActionPosture;
  headline: string;
  publishedAt: string;
  ageLabel: string;
}

const ISO3_COORDS: Record<string, [number, number]> = {
  USA: [-98.5, 39.8], CAN: [-106.3, 56.1], MEX: [-102.5, 23.6], BRA: [-51.9, -14.2],
  ARG: [-63.6, -38.4], CHL: [-71.5, -35.6], COL: [-74.3, 4.6], PER: [-75.0, -9.2],
  VEN: [-66.6, 6.4], PAN: [-80.8, 8.5], BOL: [-63.6, -16.3], URY: [-55.8, -32.5],
  GBR: [-2.5, 54.0], IRL: [-8.2, 53.4], FRA: [2.2, 46.2], DEU: [10.4, 51.2],
  ITA: [12.6, 41.9], ESP: [-3.7, 40.5], PRT: [-8.2, 39.4], NLD: [5.3, 52.1],
  BEL: [4.5, 50.5], CHE: [8.2, 46.8], AUT: [14.5, 47.5], POL: [19.1, 51.9],
  CZE: [15.5, 49.8], ROU: [25.0, 45.9], HUN: [19.5, 47.2], GRC: [21.8, 39.1],
  NOR: [8.5, 60.5], SWE: [18.6, 60.1], FIN: [25.7, 61.9], DNK: [9.5, 56.3],
  UKR: [31.2, 48.4], BLR: [27.9, 53.7], RUS: [95.0, 61.5], TUR: [35.2, 39.0],
  GEO: [43.4, 42.3], ARM: [45.0, 40.1], AZE: [47.6, 40.1],
  ISR: [34.8, 31.0], LBN: [35.9, 33.9], SYR: [38.9, 34.8], JOR: [36.2, 30.6],
  IRQ: [43.7, 33.2], IRN: [53.7, 32.4], SAU: [45.1, 23.9], ARE: [53.8, 23.4],
  QAT: [51.2, 25.3], KWT: [47.5, 29.3], OMN: [55.9, 21.5], YEM: [48.5, 15.6],
  EGY: [30.8, 26.8], LBY: [17.2, 26.3], DZA: [1.7, 28.0], MAR: [-7.1, 31.8],
  TUN: [9.5, 33.9], SDN: [30.2, 12.9], ETH: [40.5, 9.1], KEN: [37.9, -0.0],
  NGA: [8.7, 9.1], GHA: [-1.0, 7.9], ZAF: [22.9, -30.6], COD: [21.8, -4.0],
  ZMB: [27.8, -13.1], ZWE: [29.2, -19.0], AGO: [17.9, -11.2], MOZ: [35.5, -18.7],
  NAM: [18.5, -22.9], BWA: [24.7, -22.3], TZA: [34.9, -6.4],
  KAZ: [66.9, 48.0], UZB: [64.6, 41.4], PAK: [69.3, 30.4], IND: [78.9, 20.6],
  BGD: [90.4, 23.7], LKA: [80.7, 7.9], NPL: [84.1, 28.4], MMR: [96.0, 21.9],
  THA: [100.9, 15.9], VNM: [108.3, 14.1], MYS: [101.9, 4.2], SGP: [103.8, 1.35],
  IDN: [113.9, -0.8], PHL: [121.8, 12.9], CHN: [104.2, 35.9], MNG: [103.8, 46.9],
  KOR: [127.8, 35.9], JPN: [138.2, 36.2], TWN: [121.0, 23.7], AUS: [133.8, -25.3],
  NZL: [174.9, -40.9],
};

// Simplified clean world continent silhouettes (equirectangular 1000x500)
const LAND_PATHS = [
  // North America
  "M58,85 L125,62 L210,58 L272,88 L268,128 L238,142 L222,168 L195,188 L178,214 L152,202 L128,175 L100,154 L76,126 Z",
  // Greenland
  "M308,42 L370,32 L392,62 L364,104 L322,94 Z",
  // Central America
  "M178,214 L198,218 L215,244 L208,256 L186,238 Z",
  // South America
  "M218,248 L270,256 L305,296 L312,334 L286,386 L252,438 L232,442 L226,384 L208,334 L202,282 Z",
  // Europe
  "M454,96 L516,74 L568,86 L588,122 L566,148 L528,158 L496,162 L462,152 L448,128 Z",
  // UK/Ireland
  "M442,102 L456,100 L458,124 L444,126 Z",
  // Africa
  "M456,174 L536,172 L584,204 L608,244 L588,308 L556,374 L520,384 L496,338 L478,278 L446,246 L444,204 Z",
  // Madagascar
  "M604,316 L618,318 L612,356 L598,350 Z",
  // Middle East & Asia
  "M568,86 L660,72 L772,78 L846,108 L856,154 L818,184 L794,218 L758,238 L724,228 L698,248 L674,214 L636,204 L594,206 L566,174 L566,148 Z",
  // India peninsula
  "M690,210 L728,214 L736,262 L714,282 L692,248 Z",
  // Southeast Asia & Indonesia islands
  "M758,238 L792,244 L802,274 L774,274 Z",
  "M776,294 L832,292 L846,306 L788,308 Z",
  // Japan
  "M852,154 L868,144 L874,174 L858,186 Z",
  // Australia
  "M798,334 L882,328 L912,366 L898,408 L844,414 L802,386 Z",
  // New Zealand
  "M928,402 L942,396 L938,428 L924,424 Z",
];

function project(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * 1000;
  const y = ((90 - lat) / 180) * 500;
  return [x, y];
}

function parsePosture(text?: string): ActionPosture {
  if (!text) return "OBSERVED";
  const match = text.match(/Action Posture:\s*(PAUSE|REQUIRE_APPROVAL|REDUCE_LIMIT|CONTINUE)/i);
  if (!match) return "OBSERVED";
  return match[1].toUpperCase() as ActionPosture;
}

function postureMeta(posture: ActionPosture) {
  switch (posture) {
    case "PAUSE":
    case "REQUIRE_APPROVAL":
      return {
        label: posture === "PAUSE" ? "PAUSE" : "REQUIRE APPROVAL",
        dot: "#dc2626",
        ring: "rgba(220,38,38,0.45)",
        badge: "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300",
      };
    case "REDUCE_LIMIT":
      return {
        label: "REDUCE LIMIT",
        dot: "#d97706",
        ring: "rgba(217,119,6,0.42)",
        badge: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
      };
    case "CONTINUE":
      return {
        label: "CONTINUE",
        dot: "#0d9488",
        ring: "rgba(13,148,136,0.4)",
        badge: "border-teal-500/40 bg-teal-500/15 text-teal-700 dark:text-teal-300",
      };
    default:
      return {
        label: "OBSERVED",
        dot: "#2563eb",
        ring: "rgba(37,99,235,0.36)",
        badge: "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300",
      };
  }
}

function formatAge(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "recent";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function LiveGlobalPulseMap({ variant = "compact" }: { variant?: "compact" | "full" }) {
  const [cards, setCards] = useState<FindCard[]>([]);
  const [pulse, setPulse] = useState<PulseData | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);

    Promise.all([
      fetch("/api/v1/finds", { signal: controller.signal, headers: { Accept: "application/json" } }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/v1/pulse", { signal: controller.signal, headers: { Accept: "application/json" } }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([findsJson, pulseJson]) => {
        if (findsJson && Array.isArray((findsJson as { cards?: FindCard[] }).cards)) {
          setCards((findsJson as { cards: FindCard[] }).cards);
        }
        if (pulseJson && typeof (pulseJson as PulseData).status === "string") {
          setPulse(pulseJson as PulseData);
        }
      })
      .catch(() => {
        // Keep clean honest empty state if live fetch fails
      })
      .finally(() => {
        window.clearTimeout(timer);
        setLoading(false);
      });

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const signals = useMemo<PlottedSignal[]>(() => {
    const used = new Map<string, number>();
    return cards
      .filter((c) => domainFilter === "all" || c.domain === domainFilter)
      .map((c) => {
        const iso3 = c.subjects?.countries?.[0] ?? "";
        const base = ISO3_COORDS[iso3];
        if (!base) return null;
        const n = used.get(iso3) ?? 0;
        used.set(iso3, n + 1);
        const lonOffset = n === 0 ? 0 : (n % 2 === 1 ? 1 : -1) * 4.5 * Math.ceil(n / 2);
        const latOffset = n === 0 ? 0 : (n % 2 === 1 ? 1 : -1) * 2.5;
        const [x, y] = project(base[0] + lonOffset, base[1] + latOffset);
        return {
          id: c.id,
          iso3,
          lon: base[0],
          lat: base[1],
          x,
          y,
          domain: c.domain,
          posture: parsePosture(c.why_it_matters),
          headline: c.headline,
          publishedAt: c.published_at,
          ageLabel: formatAge(c.published_at),
        };
      })
      .filter((item): item is PlottedSignal => item !== null);
  }, [cards, domainFilter]);

  const hourlyBars = useMemo(() => {
    const buckets = new Array<number>(12).fill(0);
    const now = Date.now();
    for (const c of cards) {
      const ts = Date.parse(c.published_at);
      if (!Number.isFinite(ts)) continue;
      const hrsAgo = (now - ts) / 3600000;
      if (hrsAgo >= 0 && hrsAgo <= 24) {
        const idx = Math.min(11, Math.max(0, 11 - Math.floor(hrsAgo / 2)));
        buckets[idx] += 1;
      }
    }
    return buckets;
  }, [cards]);

  const maxBar = Math.max(1, ...hourlyBars);
  const activeSignal = signals.find((s) => s.id === activeId) ?? null;
  const elevatedCount = signals.filter(
    (s) => s.posture === "PAUSE" || s.posture === "REQUIRE_APPROVAL" || s.posture === "REDUCE_LIMIT"
  ).length;
  const pulseStatus = pulse?.status ?? "UNKNOWN";
  const statusBadgeClass =
    pulseStatus === "RED"
      ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
      : pulseStatus === "YELLOW"
        ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : pulseStatus === "GREEN"
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "border-border bg-muted text-muted-foreground";

  return (
    <section
      aria-label="Live global risk pulse map"
      className="border-b border-border bg-muted/20"
    >
      <div className="gm-container py-8 sm:py-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              <Radio className="h-3.5 w-3.5 text-rose-600" aria-hidden />
              Live Global Signal Monitor · Observed Public Feeds
            </div>
            <h2 className="mt-1.5 text-xl font-semibold tracking-tight sm:text-2xl">
              Where risk posture is active right now
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {variant === "full" && (
              <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1 text-xs">
                {[
                  { id: "all", label: "All" },
                  { id: "geopolitics", label: "Geopolitics" },
                  { id: "macro", label: "Macro/FX" },
                  { id: "rare_earth", label: "Minerals" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDomainFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      domainFilter === opt.id
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-600" /> Hold / Approval
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Reduce Limit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-teal-600" /> Continue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-600" /> Observed
              </span>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
          {/* World SVG Canvas */}
          <div className={`relative w-full ${variant === "full" ? "aspect-[2/1] min-h-[340px]" : "aspect-[2.15/1] min-h-[260px]"}`}>
            <svg
              viewBox="0 0 1000 500"
              className="h-full w-full select-none"
              role="img"
              aria-label="Global map plotting live observed geopolitical, macro, and critical mineral signals colored by Action Posture"
            >
              {/* Subtle institutional graticule */}
              {[100, 200, 300, 400].map((gy) => (
                <line key={`h-${gy}`} x1="0" y1={gy} x2="1000" y2={gy} className="stroke-border/60" strokeWidth="0.6" strokeDasharray="3 5" />
              ))}
              {[166, 333, 500, 666, 833].map((gx) => (
                <line key={`v-${gx}`} x1={gx} y1="0" x2={gx} y2="500" className="stroke-border/60" strokeWidth="0.6" strokeDasharray="3 5" />
              ))}

              {/* Muted landmasses */}
              <g className="fill-muted/90 stroke-border/90" strokeWidth="0.9">
                {LAND_PATHS.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>

              {/* Live pulsing signal markers */}
              {signals.map((sig) => {
                const meta = postureMeta(sig.posture);
                const isSelected = activeId === sig.id;
                return (
                  <g
                    key={sig.id}
                    transform={`translate(${sig.x}, ${sig.y})`}
                    className="cursor-pointer focus:outline-none"
                    tabIndex={0}
                    role="button"
                    aria-label={`${sig.iso3} ${sig.domain} ${meta.label} ${sig.headline}`}
                    onMouseEnter={() => setActiveId(sig.id)}
                    onMouseLeave={() => setActiveId((prev) => (prev === sig.id ? null : prev))}
                    onFocus={() => setActiveId(sig.id)}
                    onBlur={() => setActiveId((prev) => (prev === sig.id ? null : prev))}
                    onClick={() => setActiveId((prev) => (prev === sig.id ? null : sig.id))}
                  >
                    <circle r={isSelected ? 19 : 14} fill={meta.ring} opacity={isSelected ? 0.5 : 0.35}>
                      <animate attributeName="r" values="7;20;7" dur="2.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.65;0.05;0.65" dur="2.6s" repeatCount="indefinite" />
                    </circle>
                    <circle r={isSelected ? 7.5 : 5.5} fill={meta.dot} className="stroke-background" strokeWidth="1.8" />
                    <text
                      y={-11}
                      textAnchor="middle"
                      className="fill-foreground/80 font-mono text-[9px] font-semibold"
                    >
                      {sig.iso3}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Hover / Active Signal Tooltip */}
            {activeSignal && (() => {
              const meta = postureMeta(activeSignal.posture);
              const leftPct = Math.min(72, Math.max(4, (activeSignal.x / 1000) * 100 - 10));
              const topPct = activeSignal.y > 260 ? undefined : `${Math.max(6, (activeSignal.y / 500) * 100 + 5)}%`;
              const bottomPct = activeSignal.y > 260 ? `${Math.max(8, ((500 - activeSignal.y) / 500) * 100 + 5)}%` : undefined;
              return (
                <div
                  style={{ left: `${leftPct}%`, top: topPct, bottom: bottomPct }}
                  className="pointer-events-auto absolute z-20 w-[260px] rounded-xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                      {activeSignal.iso3} · {activeSignal.domain.replace("_", " ").toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                      {activeSignal.ageLabel}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-snug text-foreground/90">
                    {activeSignal.headline}
                  </p>
                  <Link
                    to="/risk-gate"
                    className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-primary hover:underline"
                  >
                    Run Risk Gate check <ArrowUpRight className="h-3 w-3" aria-hidden />
                  </Link>
                </div>
              );
            })()}

            {/* Bottom-left translucent telemetry glass card (GA Realtime inspired) */}
            <div className="absolute bottom-3 left-3 z-10 w-[235px] rounded-xl border border-border/80 bg-background/85 p-3 shadow-md backdrop-blur-md sm:bottom-4 sm:left-4 sm:w-[270px] sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  24h Active Signals
                </span>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass}`}>
                  {pulseStatus === "UNKNOWN" ? (loading ? "SYNC" : "LIVE") : pulseStatus}
                </span>
              </div>

              <div className="mt-1 flex items-baseline gap-4 font-mono tabular-nums">
                <div>
                  <span className="text-2xl font-semibold leading-none tracking-tight sm:text-3xl">
                    {pulse?.active_signal_count ?? (loading ? ".." : signals.length)}
                  </span>
                  <span className="ml-1.5 text-[10px] uppercase text-muted-foreground">active</span>
                </div>
                <div className="border-l border-border pl-4">
                  <span className="text-lg font-semibold leading-none text-rose-600 dark:text-rose-400">
                    {loading ? ".." : elevatedCount}
                  </span>
                  <span className="ml-1 text-[10px] uppercase text-muted-foreground">action</span>
                </div>
              </div>

              {/* Real 24h distribution sparkline (12 x 2h buckets) */}
              <div className="mt-3">
                <div className="flex h-9 items-end gap-[3px]">
                  {hourlyBars.map((count, i) => (
                    <div
                      key={i}
                      title={`${count} signal${count === 1 ? "" : "s"}`}
                      style={{ height: `${count === 0 ? 10 : Math.max(22, Math.round((count / maxBar) * 100))}%` }}
                      className={`flex-1 rounded-t-[2px] transition-all ${
                        count > 0 ? "bg-foreground/80" : "bg-border/70"
                      }`}
                    />
                  ))}
                </div>
                <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground">
                  <span>-24h</span>
                  <span>-12h</span>
                  <span>now</span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-border/70 pt-2 font-mono text-[10px] text-muted-foreground tabular-nums">
                <span>Geo {pulse?.domain_counts?.geopolitics ?? 0}</span>
                <span>Macro {pulse?.domain_counts?.macro ?? 0}</span>
                <span>Minerals {pulse?.domain_counts?.rare_earth ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Crisp institutional footer strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2 font-mono text-[11px] text-muted-foreground">
            <span>
              Hover or tap a pulsing marker for live posture context. Advisory public-feed summary only (execution_authorized: false).
            </span>
            <Link to="/intelligence" className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">
              Full intelligence feed <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

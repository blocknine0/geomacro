import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Minus, Plus, Radio, RotateCcw } from "lucide-react";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { FeatureCollection, Geometry } from "geojson";
import worldAtlas from "world-atlas/countries-110m.json";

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
  signalCount: number;
  riskScore: number;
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

const MAP_W = 1000;
const MAP_H = 500;
const MIN_LAT = -58;
const MAX_LAT = 82;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;

function toMercatorY(latDeg: number): number {
  const clamped = Math.max(MIN_LAT, Math.min(MAX_LAT, latDeg));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const MERC_TOP = toMercatorY(MAX_LAT);
const MERC_BOT = toMercatorY(MIN_LAT);

function project(lon: number, lat: number): [number, number] {
  const x = ((lon + 180) / 360) * MAP_W;
  const y = ((MERC_TOP - toMercatorY(lat)) / (MERC_TOP - MERC_BOT)) * MAP_H;
  return [x, y];
}

function ringToPath(ring: number[][]): string {
  if (ring.length === 0) return "";
  // Skip tiny/wrap polygons that cross the antimeridian to prevent diagonal canvas streaks
  for (let i = 1; i < ring.length; i++) {
    if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) {
      return "";
    }
  }
  const parts: string[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [px, py] = project(ring[i][0], ring[i][1]);
    parts.push(`${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`);
  }
  parts.push("Z");
  return parts.join("");
}

function geometryToPath(geom: Geometry | null | undefined): string {
  if (!geom) return "";
  if (geom.type === "Polygon") {
    return geom.coordinates.map(ringToPath).join(" ");
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.map((poly) => poly.map(ringToPath).join(" ")).join(" ");
  }
  return "";
}

const COUNTRY_PATHS: { id: string; d: string }[] = (() => {
  try {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    const fc = feature(topo, topo.objects.countries) as unknown as FeatureCollection;
    return fc.features
      .filter((f) => String(f.id) !== "010") // Omit Antarctica for focused commercial view
      .map((f) => ({ id: String(f.id ?? ""), d: geometryToPath(f.geometry) }))
      .filter((c) => c.d.length > 0);
  } catch {
    return [];
  }
})();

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

function cleanHumanHeadline(text: string): string {
  return text
    .replace(/^GeoMacro\s+[^·]+·\s*/i, "")
    .replace(/\s*[\u2014\u2013]\s*/g, ": ")
    .trim();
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
  const [lastSyncUtc, setLastSyncUtc] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);

  // Interactive pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState<{ x: number; y: number }>({ x: MAP_W / 2, y: MAP_H / 2 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; cx: number; cy: number }>({
    active: false,
    startX: 0,
    startY: 0,
    cx: MAP_W / 2,
    cy: MAP_H / 2,
  });
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let active = true;
    let currentController: AbortController | null = null;

    function fetchLive() {
      currentController?.abort();
      const controller = new AbortController();
      currentController = controller;
      const timer = window.setTimeout(() => controller.abort(), 8000);

      Promise.all([
        fetch("/api/v1/finds", {
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/v1/pulse", {
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/v1/mesh-signals", {
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ])
        .then(([findsJson, pulseJson, meshJson]) => {
          if (!active) return;
          const hasFinds = Boolean(findsJson && Array.isArray((findsJson as { cards?: FindCard[] }).cards));
          const hasPulse = Boolean(pulseJson && typeof (pulseJson as PulseData).status === "string");
          const meshRaw =
            meshJson && Array.isArray((meshJson as { signals?: unknown[] }).signals)
              ? ((meshJson as {
                  signals: Array<{
                    id: string;
                    domain: string;
                    published_at: string;
                    country_iso3: string;
                    risk_score_0_100: number;
                    corroboration_sources_count: number;
                    summary: string;
                  }>;
                }).signals)
              : [];
          const meshDomainMap: Record<string, string> = {
            GEOPOLITICS: "geopolitics",
            MACRO_FX: "macro",
            CRITICAL_MINERALS: "rare_earth",
          };
          const meshCards: FindCard[] = meshRaw.map((m) => ({
            id: m.id,
            domain: meshDomainMap[m.domain] || "geopolitics",
            published_at: m.published_at,
            headline: m.summary,
            why_it_matters: `Hot 100+ corroborated risk score: ${m.risk_score_0_100}/100 (${m.corroboration_sources_count} independent sources).`,
            subjects: { countries: [m.country_iso3] },
          }));
          if (hasFinds || meshCards.length > 0) {
            const baseCards = hasFinds ? (findsJson as { cards: FindCard[] }).cards : [];
            const seenIds = new Set(baseCards.map((c) => c.id));
            const merged = [...baseCards];
            for (const mc of meshCards) {
              if (!seenIds.has(mc.id)) {
                seenIds.add(mc.id);
                merged.push(mc);
              }
            }
            setCards(merged);
          }
          if (hasPulse) {
            setPulse(pulseJson as PulseData);
          }
          if (hasFinds || hasPulse || meshCards.length > 0) {
            setLastSyncUtc(new Date().toISOString().slice(11, 16) + " UTC");
            setSyncError(false);
          } else {
            setSyncError(true);
          }
        })
        .catch(() => {
          if (active && !controller.signal.aborted) {
            setSyncError(true);
          }
        })
        .finally(() => {
          window.clearTimeout(timer);
          if (active) setLoading(false);
        });
    }

    fetchLive();
    const interval = window.setInterval(fetchLive, 60000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") fetchLive();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      currentController?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  function clampCenter(nx: number, ny: number, z: number) {
    const halfW = MAP_W / (2 * z);
    const halfH = MAP_H / (2 * z);
    return {
      x: Math.max(halfW, Math.min(MAP_W - halfW, nx)),
      y: Math.max(halfH, Math.min(MAP_H - halfH, ny)),
    };
  }

  function applyZoom(nextZoom: number) {
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
    setZoom(z);
    setCenter((prev) => clampCenter(prev.x, prev.y, z));
  }

  function resetView() {
    setZoom(1);
    setCenter({ x: MAP_W / 2, y: MAP_H / 2 });
  }

  const vbW = MAP_W / zoom;
  const vbH = MAP_H / zoom;
  const vbX = center.x - vbW / 2;
  const vbY = center.y - vbH / 2;
  const invScale = 1 / Math.sqrt(zoom);

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (zoom <= 1) return;
    if ((e.target as Element).closest("[data-signal-marker='true']")) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      cx: center.x,
      cy: center.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragRef.current.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * vbW;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * vbH;
    setCenter(clampCenter(dragRef.current.cx - dx, dragRef.current.cy - dy, zoom));
  }

  function handlePointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
    }
  }

  function handleWheel(e: React.WheelEvent<SVGSVGElement>) {
    if (!e.ctrlKey && !e.metaKey && zoom <= 1 && e.deltaY > 0) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.25 : 0.8;
    applyZoom(zoom * factor);
  }

  const POSTURE_RANK: Record<ActionPosture, number> = {
    PAUSE: 5,
    REQUIRE_APPROVAL: 4,
    REDUCE_LIMIT: 3,
    CONTINUE: 2,
    OBSERVED: 1,
  };
  const POSTURE_BASE_SCORE: Record<ActionPosture, number> = {
    PAUSE: 88,
    REQUIRE_APPROVAL: 74,
    REDUCE_LIMIT: 58,
    CONTINUE: 36,
    OBSERVED: 24,
  };

  const filteredCards = useMemo(
    () => cards.filter((c) => domainFilter === "all" || c.domain === domainFilter),
    [cards, domainFilter],
  );

  const domainCounts = useMemo(() => {
    const counts = { all: cards.length, geopolitics: 0, macro: 0, rare_earth: 0 };
    for (const c of filteredCards) {
      if (c.domain === "geopolitics") counts.geopolitics += 1;
      else if (c.domain === "macro") counts.macro += 1;
      else if (c.domain === "rare_earth") counts.rare_earth += 1;
    }
    return counts;
  }, [filteredCards]);

  const signals = useMemo<PlottedSignal[]>(() => {
    const byIso = new Map<string, PlottedSignal>();
    for (const c of filteredCards) {
      const iso3 = c.subjects?.countries?.[0] ?? "";
      const base = ISO3_COORDS[iso3];
      if (!base) continue;
      const posture = parsePosture(c.why_it_matters);
      const existing = byIso.get(iso3);
      if (!existing) {
        const [x, y] = project(base[0], base[1]);
        byIso.set(iso3, {
          id: `${iso3}:${domainFilter}`,
          iso3,
          lon: base[0],
          lat: base[1],
          x,
          y,
          domain: c.domain,
          posture,
          headline: c.headline,
          publishedAt: c.published_at,
          ageLabel: formatAge(c.published_at),
          signalCount: 1,
          riskScore: POSTURE_BASE_SCORE[posture],
        });
      } else {
        existing.signalCount += 1;
        if (POSTURE_RANK[posture] > POSTURE_RANK[existing.posture]) {
          existing.posture = posture;
          existing.domain = c.domain;
          existing.headline = c.headline;
          existing.publishedAt = c.published_at;
          existing.ageLabel = formatAge(c.published_at);
        }
        existing.riskScore = Math.min(99, POSTURE_BASE_SCORE[existing.posture] + Math.min(12, (existing.signalCount - 1) * 4));
      }
    }
    return [...byIso.values()];
  }, [filteredCards, domainFilter]);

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

  // Tooltip screen position relative to current viewBox
  const tipX = activeSignal ? ((activeSignal.x - vbX) / vbW) * 100 : 50;
  const tipY = activeSignal ? ((activeSignal.y - vbY) / vbH) * 100 : 50;

  return (
    <section aria-label="Live global risk pulse map" className="border-b border-border bg-muted/20">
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
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background p-1 text-xs">
              {[
                { id: "all", label: "All", count: domainCounts.all },
                { id: "geopolitics", label: "Geopolitics", count: domainCounts.geopolitics },
                { id: "macro", label: "Macro/FX", count: domainCounts.macro },
                { id: "rare_earth", label: "Minerals", count: domainCounts.rare_earth },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDomainFilter(opt.id);
                    setActiveId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    domainFilter === opt.id
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className={`font-mono text-[10px] tabular-nums ${domainFilter === opt.id ? "opacity-80" : "text-muted-foreground"}`}>
                    {opt.count}
                  </span>
                </button>
              ))}
            </div>


          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
          <div className={`relative w-full ${variant === "full" ? "aspect-[2/1] min-h-[360px]" : "aspect-[2.1/1] min-h-[290px]"}`}>
            <svg
              ref={svgRef}
              viewBox={`${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`}
              className={`h-full w-full select-none ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default"}`}
              role="img"
              aria-label="Global map plotting live observed geopolitical, macro, and critical mineral signals colored by Action Posture"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
            >
              {/* Subtle institutional graticule */}
              {[100, 200, 300, 400].map((gy) => (
                <line
                  key={`h-${gy}`}
                  x1="0"
                  y1={gy}
                  x2={MAP_W}
                  y2={gy}
                  className="stroke-border/45"
                  strokeWidth={0.5 * invScale}
                  strokeDasharray="3 6"
                />
              ))}
              {[166, 333, 500, 666, 833].map((gx) => (
                <line
                  key={`v-${gx}`}
                  x1={gx}
                  y1="0"
                  x2={gx}
                  y2={MAP_H}
                  className="stroke-border/45"
                  strokeWidth={0.5 * invScale}
                  strokeDasharray="3 6"
                />
              ))}

              {/* Real Natural Earth 110m country boundaries - restrained institutional dark slate */}
              <g
                fill="#141c2b"
                stroke="#2b3a50"
                strokeWidth={0.6 * invScale}
                strokeLinejoin="round"
              >
                {COUNTRY_PATHS.map((c, i) => (
                  <path key={c.id || i} d={c.d} />
                ))}
              </g>

              {/* Live pulsing signal markers */}
              {signals.map((sig) => {
                const meta = postureMeta(sig.posture);
                const isSelected = activeId === sig.id;
                const rCore = (isSelected ? 7 : 5.2) * invScale;
                const rPulseStart = 6 * invScale;
                const rPulseEnd = 18 * invScale;
                return (
                  <g
                    key={sig.id}
                    data-signal-marker="true"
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
                    <circle r={rPulseStart} fill={meta.ring} opacity={isSelected ? 0.5 : 0.35}>
                      <animate
                        attributeName="r"
                        values={`${rPulseStart.toFixed(1)};${rPulseEnd.toFixed(1)};${rPulseStart.toFixed(1)}`}
                        dur="2.6s"
                        repeatCount="indefinite"
                      />
                      <animate attributeName="opacity" values="0.7;0.05;0.7" dur="2.6s" repeatCount="indefinite" />
                    </circle>
                    <circle
                      r={rCore}
                      fill={meta.dot}
                      className="stroke-background"
                      strokeWidth={1.6 * invScale}
                    />
                    <text
                      y={-10 * invScale}
                      textAnchor="middle"
                      fontSize={8.5 * invScale}
                      fill="#e2e8f0"
                      stroke="#0a0f18"
                      strokeWidth={2.4 * invScale}
                      style={{ paintOrder: "stroke" }}
                      className="font-mono font-semibold"
                    >
                      {sig.signalCount > 1 ? `${sig.iso3} · ${sig.signalCount}` : sig.iso3}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Hover / Active Signal Tooltip */}
            {activeSignal && (() => {
              const meta = postureMeta(activeSignal.posture);
              const openLeft = tipX > 52;
              const leftPct = openLeft ? Math.max(3, tipX - 27) : Math.min(73, tipX + 3);
              const topPct = tipY > 45 ? undefined : `${Math.max(4, tipY - 2)}%`;
              const bottomPct = tipY > 45 ? `${Math.max(10, 100 - tipY + 4)}%` : undefined;
              return (
                <div
                  style={{ left: `${leftPct}%`, top: topPct, bottom: bottomPct }}
                  className="pointer-events-auto absolute z-20 w-[230px] rounded-xl border border-border/90 bg-background/95 p-2.5 shadow-xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                      {activeSignal.iso3} · {activeSignal.domain.replace("_", " ").toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                      {activeSignal.ageLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${meta.badge}`}>
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-foreground">
                      Score {activeSignal.riskScore}/100
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-snug text-foreground/90">
                    {cleanHumanHeadline(activeSignal.headline)}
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

            {/* Top-right compact color key inside the map frame */}
            <div className="absolute right-3 top-3 z-10 rounded-lg border border-border/80 bg-background/85 px-2.5 py-2 shadow-md backdrop-blur-md sm:right-4 sm:top-4">
              <div className="flex flex-col gap-1 font-mono text-[10px] leading-none text-foreground/85">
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
              <div className="mt-1.5 border-t border-border/70 pt-1.5 font-mono text-[9px] tabular-nums text-muted-foreground">
                {syncError ? "Retrying live feed..." : lastSyncUtc ? `Live · ${lastSyncUtc}` : "Syncing..."}
              </div>
            </div>

            {/* Bottom-right Zoom / Reset Controls (GA Realtime inspired) */}
            <div
              className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-lg border border-border/80 bg-background/90 shadow-md backdrop-blur-md sm:bottom-4 sm:right-4"
              aria-label="Map zoom controls"
            >
              <button
                type="button"
                onClick={() => applyZoom(zoom * 1.4)}
                disabled={zoom >= MAX_ZOOM}
                title="Zoom in"
                aria-label="Zoom in"
                className="flex h-8 w-8 items-center justify-center border-b border-border/70 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => applyZoom(zoom / 1.4)}
                disabled={zoom <= MIN_ZOOM}
                title="Zoom out"
                aria-label="Zoom out"
                className="flex h-8 w-8 items-center justify-center text-foreground transition-colors hover:bg-muted disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              {zoom > 1 && (
                <button
                  type="button"
                  onClick={resetView}
                  title="Reset view"
                  aria-label="Reset map view"
                  className="flex h-8 w-8 items-center justify-center border-t border-border/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </div>

            {/* Bottom-left translucent telemetry glass card */}
            <div className="absolute bottom-3 left-3 z-10 w-[235px] rounded-xl border border-border/80 bg-background/85 p-3 shadow-md backdrop-blur-md sm:bottom-4 sm:left-4 sm:w-[270px] sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Live active signals
                </span>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass}`}>
                  {pulseStatus === "UNKNOWN" ? (loading ? "SYNC" : "LIVE") : pulseStatus}
                </span>
              </div>

              <div className="mt-1 flex items-baseline gap-4 font-mono tabular-nums">
                <div>
                  <span className="text-2xl font-semibold leading-none tracking-tight sm:text-3xl">
                    {loading && signals.length === 0 ? ".." : signals.length}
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
                <span>Geo {cards.filter((c) => c.domain === "geopolitics").length}</span>
                <span>Macro {cards.filter((c) => c.domain === "macro").length}</span>
                <span>Minerals {cards.filter((c) => c.domain === "rare_earth").length}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2 font-mono text-[11px] text-muted-foreground">
            <span>
              Hover markers for posture context · Use + / - to zoom ({zoom.toFixed(1)}x) and drag to pan · Advisory only (execution_authorized: false).
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/intelligence" className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">
                Full intelligence feed <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
              <Link to="/pricing" className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 font-medium text-primary-foreground hover:opacity-90">
                Try Risk Gate API ($0.05) <ArrowUpRight className="h-3 w-3" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

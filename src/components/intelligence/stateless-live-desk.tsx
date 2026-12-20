import { useEffect, useRef, useState } from "react";
import { AlertCircle, Bookmark, Clock3, RefreshCw, Search, Globe2, TrendingUp, Gem } from "lucide-react";
import { getStatelessIntelligence } from "@/lib/stateless-intelligence.functions";
import { fetchDirectDerivedNews, fetchPermanentDerivedNews } from "@/lib/public-derived-news-client";
import {isConcretePublicIntelligence,concreteIntelligenceHeadline,intelligenceRequiredSourceCredits} from "@/lib/intelligence-concrete-publication";
import {dedupeIntelligenceStories} from "@/lib/intelligence-news-dedupe";
import {intelligenceActorHeadline,intelligenceActorChange} from "@/lib/public-intelligence-actor-copy";
import { withPublicRuntimeTimeout } from "@/lib/public-runtime-timeout";
import type { StatelessIntelligenceResult } from "@/lib/stateless-public-intelligence.server";
import type { StatelessCategory, StatelessIntelligenceSignal } from "@/lib/stateless-intelligence-model";

import { loadReaderPreferences, saveReaderPreferences } from "@/lib/reader-preferences";
import {intelligenceRiskTakeaways} from "@/lib/intelligence-risk-takeaways";

const DOMAINS: readonly { key: StatelessCategory; label: string }[] = [
  { key: "geopolitics", label: "Geopolitics" },
  { key: "macro", label: "Macro Economics" },
  { key: "rare_earth", label: "Critical Minerals" },
];
const displayProse = (text: string) => text.replace(/\s*\u2014\s*/gu, "; ");
const polishHeadline = (text: string) =>
  displayProse(text)
    .replace(/^GeoMacro\s+(?:Geopolitics|Macro\/FX|Critical Minerals)\s+Brief\s*[·\-]\s*/iu, "")
    .replace(/\s*\([A-Z]{3}\)\s*$/u, "")
    .trim();
const polishWhatChanged = (text: string) =>
  displayProse(text)
    .replace(/^WHAT CHANGED:\s*/iu, "")
    .replace(/^GeoMacro[’']s dated observation records a\s+/iu, "")
    .replace(/;\s*direction is uncertain \(a watchpoint with direction not yet established\)\.?$/iu, "")
    .replace(/\s*\(tightening or disruption pressure\)\.?$/iu, "")
    .replace(/\s*\(easing or stabilizing pressure\)\.?$/iu, "")
    .trim()
    .replace(/^([a-z])/, (_, c: string) => c.toUpperCase())
    .replace(/[.;]+$/u, "") + ".";
const polishWhyItMatters = (text: string, iso3: string, posture: string) => {
  const cleaned = displayProse(text)
    .replace(/^Risk:\s*/iu, "")
    .replace(/\s*→\s*Downstream effect:\s*/iu, ". ")
    .replace(/\s*→\s*Price impact channel:\s*/iu, ". Key price channel: ")
    .replace(/[.;\s]*Action Posture:\s*[A-Z_]+[.;\s]*$/iu, "")
    .trim()
    .replace(/[.;]+$/u, "");
  return `${cleaned}. Action posture: ${posture} (${iso3}).`;
};
const REFRESH_MS = 2 * 60_000;
// Poll the small static rolling snapshot every two minutes. Historical shards
// are loaded from the permanent static archive once per desk visit; neither path uses D1.
const JOURNAL_REFRESH_MS = 2 * 60_000;
type FeedState = Partial<Record<StatelessCategory, StatelessIntelligenceResult>>;
// Stable default avoids restarting fetch effects when legacy callers omit this prop.
const EMPTY_FEEDS: FeedState = Object.freeze({});
import {filterIntelligenceDesk,INTELLIGENCE_PAGE_SIZE,type IntelligenceDeskView as View,type IntelligenceDeskPeriod} from "@/lib/intelligence-desk-view";

function labelFor(category: StatelessCategory): string {
  return DOMAINS.find(domain => domain.key === category)?.label ?? category;
}

function formatInstant(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    const date = Date.parse(value + "T00:00:00.000Z");
    return Number.isFinite(date)
      ? new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(date) +
        " · original publisher date only"
      : "Original publication date unavailable";
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat("en-GB", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC",
    }).format(timestamp) + " UTC"
    : "Original publication time unavailable";
}
function formatLiveAge(value: string): string {
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

const CATEGORY_STYLE = {
  geopolitics: { bar: "bg-rose-500", icon: "text-rose-500", marker: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300", reading: "GEOPOLITICAL SIGNAL" },
  macro: { bar: "bg-sky-500", icon: "text-sky-500", marker: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300", reading: "MACRO ECONOMICS SIGNAL" },
  rare_earth: { bar: "bg-amber-500", icon: "text-amber-500", marker: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", reading: "CRITICAL MINERALS SIGNAL" },
} as const;

// LOCKED PRESENTATION CONTRACT: OSINT and official-derived findings share this Story component,
// category styling, layout, save action, What changed and Risk → Effect → Price Impact.
function Story({ signal, saved, onSave, clusterCount = 1 }: {signal: StatelessIntelligenceSignal;saved:boolean;onSave:()=>void;clusterCount?:number}) {
  const [copiedCurl, setCopiedCurl] = useState(false);
  const look = CATEGORY_STYLE[signal.category];
  const mandatoryCredits=intelligenceRequiredSourceCredits(signal);
  const takeaways=intelligenceRiskTakeaways(signal.category,signal);
  const iso3 = signal.country_iso3 && /^[A-Z]{3}$/u.test(signal.country_iso3)
    ? signal.country_iso3
    : /^[A-Z]{3}$/u.test((signal.geography ?? "").trim())
      ? (signal.geography ?? "").trim()
      : "USA";
  const evidenceLabel = signal.status !== "osint_feed_observed_unverified"
    ? "Official release · Medium confidence · Single-source"
    : "OSINT · Early watchpoint · Single-source";
  const x402Category = signal.category === "rare_earth" ? "critical_minerals" : signal.category;
  const x402Curl = `curl -sS -X POST https://geomacro.live/api/v1/payments/usdc-risk-gate -H "Content-Type: application/json" -d '{"country_iso3":"${iso3}","category":"${x402Category}","tier":"FOCUSED"}'`;
  return (
    <article data-testid="geomacro-concrete-intelligence-card"
      data-geomacro-story-id={signal.id}
      className="min-w-0 overflow-hidden rounded-2xl border border-border/75 bg-card shadow-sm transition-colors hover:border-border">
      <div className={look.bar + " h-1 w-full"} aria-hidden />
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-foreground/80">GEOMACRO <span className="text-muted-foreground">/ LIVE</span></span>
            <time dateTime={signal.published_at} className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
              <Clock3 className="h-3 w-3" aria-hidden />
              {formatLiveAge(signal.published_at) ? `${formatLiveAge(signal.published_at)} · ` : ""}{formatInstant(signal.published_at)}
            </time>
          </div>
          <button type="button" onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove saved finding" : "Save finding"}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
            <Bookmark className="h-3.5 w-3.5" fill={saved ? "currentColor" : "none"} aria-hidden />{saved ? "Saved" : "Save"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider " + look.marker}>
            {signal.category === "geopolitics" ? <Globe2 className="h-3.5 w-3.5" aria-hidden /> :
              signal.category === "macro" ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <Gem className="h-3.5 w-3.5" aria-hidden />}
            {labelFor(signal.category)}
          </span>
          <span className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
            {evidenceLabel}
          </span>
          {clusterCount > 1 ? (
            <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[10px] font-semibold text-primary">
              {clusterCount} observations clustered
            </span>
          ) : null}
        </div>
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{look.reading}</p>
        <h3 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-foreground">{polishHeadline(concreteIntelligenceHeadline(signal) ?? "")}</h3>
        {signal.geography ? <p className="mt-2 text-xs text-muted-foreground">{displayProse(signal.geography)}</p> : null}
        <p className="mt-4 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">What changed</p>
        <p className="mt-1 text-sm leading-relaxed text-foreground/85">{polishWhatChanged(intelligenceActorChange(signal))}</p>
        <div className="mt-5 rounded-xl border border-border/60 bg-muted/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">RISK → EFFECT → PRICE IMPACT</p>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">GATED DECISION LAYER</span>
          </div>
          <dl className="mt-3 grid gap-3 text-sm leading-6">
            <div><dt className="font-semibold text-foreground">Risk mechanism</dt><dd className="text-foreground/80">{displayProse(takeaways.mechanism)}</dd></div>
            <div>
              <dt className="font-semibold text-foreground">Affected FX / commodity / corridor</dt>
              <dd className="font-medium text-foreground">{displayProse(takeaways.market)}</dd>
              <p className="mt-0.5 text-xs text-muted-foreground">Highest relevance: {displayProse(takeaways.relevance)}</p>
            </div>
            <div className="rounded-lg border border-border/70 bg-zinc-950 p-3.5 text-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  SIGNED RISK GATE OUTPUT
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  Ed25519 · Fail-closed
                </span>
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-5 text-zinc-300">
                {`{
  "country_iso3": "${iso3}",
  "risk_score_0_100": "LOCKED",
  "action_posture": "`}
                <span className="font-semibold text-amber-300">{takeaways.posture}</span>
                {` (LOCKED)",
  "ed25519_signature": "SIGNED_AT_EXECUTION"
}`}
              </pre>
              <p className="mt-2 border-t border-zinc-800 pt-2 text-[11px] text-zinc-400">
                Full output includes confidence, evidence count, corridor matrix &amp; playbook
              </p>
            </div>
          </dl>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <a href="/pricing#payment-checkout" className="flex min-h-11 flex-1 flex-col items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-center text-primary-foreground hover:opacity-95">
              <span className="text-xs font-semibold leading-4">Unlock Full Risk Gate ($0.05) &rarr;</span>
              <span className="text-[10px] opacity-85">Includes signed verdict + detailed impact</span>
            </a>
            <a href="/ask-geomacro" className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted">
              Test Free
            </a>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(x402Curl); setCopiedCurl(true); setTimeout(() => setCopiedCurl(false), 2000); }}
              className="flex min-h-11 items-center justify-center rounded-lg border border-border bg-background px-3 py-2 font-mono text-[11px] font-semibold text-foreground hover:bg-muted">
              {copiedCurl ? "Copied curl" : "Copy curl"}
            </button>
          </div>
        </div>
        {mandatoryCredits.length > 0 ? (
          <div className="mt-2 text-[11px] leading-5 text-muted-foreground" aria-label="Required source attribution">
            {mandatoryCredits.map((credit, index) => <p key={index}>Attribution: {displayProse(credit)}</p>)}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/**
 * A continuously refreshing, genuinely three-domain browser desk.
 *
 * The first visit immediately starts requesting the other two categories
 * in parallel with the SSR-provided Geopolitics result. Every visible tab
 * refreshes ALL three sources at 2-minute intervals. There is no cron,
 * database, queue, browser storage, service worker or durable history.
 *
 * Upstream failures never become fake "no news" claims: last in-tab data
 * is explicitly marked temporarily unverified and its check time remains
 * unchanged until a new real publisher check completes successfully.
 */
export function StatelessLiveDesk({ initial, initialFeeds = EMPTY_FEEDS, initialJournal = [], initialView = "geopolitics" }: {
  initial: StatelessIntelligenceResult | null;
  initialFeeds?: FeedState;
  initialJournal?: StatelessIntelligenceSignal[];
  initialView?: View;
}) {
  const [view, setView] = useState<StatelessCategory>(initialView === "all" ? "geopolitics" : initialView);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<IntelligenceDeskPeriod>("all");
  const [visibleCount, setVisibleCount] = useState(INTELLIGENCE_PAGE_SIZE);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const [readerReady, setReaderReady] = useState(false);
  const visitStarted = useRef<number>(0);
  useEffect(() => {
    visitStarted.current = Date.now();
    try {
      const reader = loadReaderPreferences();
      if (initialView === "all") setView(reader.category);
      setSavedIds(reader.savedIds);
      setLastVisit(reader.lastVisit);
    } catch { /* Browser storage is optional. */ }
    setReaderReady(true);
  }, []);
  useEffect(() => {
    if (initialView !== "all") setView(initialView);
  }, [initialView]);
  useEffect(() => {
    if (!readerReady) return;
    try { saveReaderPreferences({ category: view, savedIds, lastVisit: visitStarted.current }); }
    catch { /* Private browsing and storage limits must not block reading. */ }
  }, [view, savedIds, readerReady]);
  const toggleSaved = (id: string) => setSavedIds(ids => ids.includes(id) ? ids.filter(value => value !== id) : [id, ...ids].slice(0, 200));
  useEffect(() => setVisibleCount(INTELLIGENCE_PAGE_SIZE), [view, query, period]);
  // SSR can now load all three issuer categories independently. Do not erase
  // valid server-published Macro/Minerals on the first browser hydration or
  // wait for a second network roundtrip to fill two empty category counters.
  const [feeds, setFeeds] = useState<FeedState>(() => ({
    ...(initial?.category === "geopolitics" && initial.healthy_feed_count > 0
      ? { geopolitics: initial } : {}),
    ...initialFeeds,
  }));
  const [errors, setErrors] = useState<Partial<Record<StatelessCategory, boolean>>>({});
  // Server loader supplies already verified derived cards for the first HTML paint.
  const [journal, setJournal] = useState<StatelessIntelligenceSignal[]>(() => initialJournal);
  const [journalUnavailable, setJournalUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const lastRequestAt = useRef(0);
  const manualRefresh = useRef<() => void>(() => undefined);
  const manualJournalRefresh = useRef<() => void>(() => undefined);

  useEffect(() => {
    let alive = true;
    const refresh = async (categories: readonly StatelessCategory[]) => {
      if (inFlight.current) return;
      inFlight.current = true;
      lastRequestAt.current = Date.now();
      if (alive) setBusy(true);
      try {
        const results = await Promise.allSettled(categories.map(async category => ({
          category,
          value: await withPublicRuntimeTimeout(
            getStatelessIntelligence({ data: { category } }),
            9_000,
            "Intelligence publisher check timed out.",
          ),
        })));
        if (!alive) return;
        const nextFeeds: FeedState = {};
        const nextErrors: Partial<Record<StatelessCategory, boolean>> = {};
        results.forEach((result, index) => {
          const category = categories[index];
          if (result.status === "fulfilled" &&
              result.value.value.category === category &&
              result.value.value.healthy_feed_count > 0) {
            nextFeeds[category] = result.value.value;
            nextErrors[category] = false;
          } else {
            nextErrors[category] = true;
          }
        });
        // In-memory tab continuity only, never B2/Supabase/D1/browser-durable storage.
        setFeeds(previous => ({ ...previous, ...nextFeeds }));
        setErrors(previous => ({ ...previous, ...nextErrors }));
      } finally {
        inFlight.current = false;
        if (alive) setBusy(false);
      }
    };

    // Initial HTML now has all source categories that were healthy at
    // render time. Only fetch failed/missing categories immediately. This
    // prevents six redundant official-feed HTTP reads on first hydration.
    const initiallyHealthy = new Set<StatelessCategory>(
      Object.entries(initialFeeds)
        .filter(([, value]) => value && value.healthy_feed_count > 0)
        .map(([category]) => category as StatelessCategory)
    );
    if (initial?.category === "geopolitics" && initial.healthy_feed_count > 0)
      initiallyHealthy.add("geopolitics");
    const missingAtSsr = DOMAINS.map(domain => domain.key)
      .filter(category => !initiallyHealthy.has(category));
    if (missingAtSsr.length > 0) void refresh(missingAtSsr);
    manualRefresh.current = () => { void refresh(["geopolitics", "macro", "rare_earth"]); };
    const refreshAll = () => {
      if (document.visibilityState === "visible") {
        void refresh(["geopolitics", "macro", "rare_earth"]);
      }
    };
    const onReturn = () => {
      if (document.visibilityState === "visible" &&
          Date.now() - lastRequestAt.current > REFRESH_MS / 2) refreshAll();
    };
    const interval = window.setInterval(refreshAll, REFRESH_MS);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      alive = false;
      manualRefresh.current = () => undefined;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [initial, initialFeeds]);

  // Historical findings come from the append-only static archive. The rolling
  // static snapshot adds new findings between archive publications. No website
  // read has a D1 or server-function fallback.
  useEffect(() => {
    let alive = true;
    let pending = false;
    let archiveLoaded = false;
    const sortSignals = (signals: StatelessIntelligenceSignal[]) =>
      signals.sort((a, b) =>
        b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
    const mergeArchive = (
      previous: StatelessIntelligenceSignal[],
      archived: StatelessIntelligenceSignal[],
    ): StatelessIntelligenceSignal[] => {
      const merged = new Map(previous.map(signal => [signal.id, signal]));
      // The immutable archive wins when SSR's rolling snapshot repeats an ID.
      for (const signal of archived) merged.set(signal.id, signal);
      return sortSignals([...merged.values()]);
    };
    const mergeUnseen = (
      previous: StatelessIntelligenceSignal[],
      incoming: StatelessIntelligenceSignal[],
    ): StatelessIntelligenceSignal[] => {
      const seen = new Set(previous.map(signal => signal.id));
      const additions = incoming.filter(signal => !seen.has(signal.id));
      if (additions.length === 0) return previous;
      return sortSignals([...previous, ...additions]);
    };
    const sync = async () => {
      if (pending) return;
      pending = true;
      try {
        if (!archiveLoaded) {
          try {
            const historical = await fetchPermanentDerivedNews();
            if (!alive) return;
            setJournal(previous => mergeArchive(previous, historical));
            archiveLoaded = true;
            setJournalUnavailable(false);
          } catch {
            if (alive) setJournalUnavailable(true);
          }
        }
        try {
          const recent = await fetchDirectDerivedNews();
          if (!alive) return;
          setJournal(previous => mergeUnseen(previous, recent));
          if (archiveLoaded) setJournalUnavailable(false);
        } catch {
          if (alive) setJournalUnavailable(true);
        }
      } finally {
        pending = false;
      }
    };
    manualJournalRefresh.current = () => { void sync(); };
    void sync();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void sync();
    }, JOURNAL_REFRESH_MS);
    const onReturn = () => { if (document.visibilityState === "visible") void sync(); };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      alive = false;
      manualJournalRefresh.current = () => undefined;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  // Human-readable timeline across all three categories, newest first.
  // Day-only originals sort by their actual date, never an invented hour.
  const known = DOMAINS.filter(domain => feeds[domain.key]);
  const merged = new Map<string, StatelessIntelligenceSignal>();
  for (const signal of journal) merged.set(signal.id, signal);
  for (const domain of known) {
    for (const signal of feeds[domain.key]?.signals ?? []) merged.set(signal.id, signal);
  }
  const checkedAt = Date.now();
  const allSignals = filterIntelligenceDesk(dedupeIntelligenceStories([...merged.values()].filter(isConcretePublicIntelligence)), {category:"all",query:"",period:"all"}, checkedAt);
  const isTeaserSignal = (sig: StatelessIntelligenceSignal) =>
    (concreteIntelligenceHeadline(sig) ?? "").startsWith("Official event signal");
  const prioritized = [...allSignals].sort((a, b) =>
    Number(isTeaserSignal(a)) - Number(isTeaserSignal(b)) || b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
  const curatedSignals = prioritized;
  const categorySignals = curatedSignals.filter(signal => signal.category === view);
  const signals = filterIntelligenceDesk(curatedSignals, {category:view,query,period}, checkedAt).filter(signal => !savedOnly || savedIds.includes(signal.id));
  const newSinceVisit = lastVisit === null ? null : categorySignals.filter(signal => Date.parse(signal.published_at) > lastVisit).length;
  const recentCount = categorySignals.filter(signal => Date.parse(signal.published_at) >= checkedAt - 86_400_000).length;
  const { distinctSignals, clusterCounts } = (() => {
    const seen = new Map<string, StatelessIntelligenceSignal>();
    const countsByKey = new Map<string, number>();
    const out: StatelessIntelligenceSignal[] = [];
    for (const s of signals) {
      const key = `${s.category}|${String(s.country_iso3 || s.geography || "").toUpperCase()}|${String(s.topic || "").toLowerCase()}`;
      countsByKey.set(key, (countsByKey.get(key) ?? 0) + 1);
      if (seen.has(key)) continue;
      seen.set(key, s);
      out.push(s);
    }
    const countsById = new Map<string, number>();
    for (const [key, rep] of seen.entries()) {
      countsById.set(rep.id, countsByKey.get(key) ?? 1);
    }
    return { distinctSignals: out, clusterCounts: countsById };
  })();
  const shown = distinctSignals.slice(0, visibleCount);
  const recent = shown.filter(signal => Date.parse(signal.published_at) >= checkedAt - 86_400_000);
  const earlier = shown.filter(signal => Date.parse(signal.published_at) < checkedAt - 86_400_000);
  const active = DOMAINS.filter(domain => domain.key === view);
  const incomplete = active.filter(domain => errors[domain.key] || feeds[domain.key]?.healthy_feed_count === 0);
  const latestCheck = Math.max(0, ...active.map(domain =>
    Date.parse(feeds[domain.key]?.checked_at ?? "") || 0));
  const missing = active.filter(domain => !feeds[domain.key] && !errors[domain.key]);
  const refreshOnClick = () => { manualRefresh.current(); manualJournalRefresh.current(); };

  return (
    <main data-testid="geomacro-derived-news-desk" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <header className="max-w-3xl">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          GEOMACRO FINDS · LIVE INTELLIGENCE DESK
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
          Real-Time Geopolitical, Macro/FX &amp; Critical Minerals Risk Gates: Built for Both Analysts &amp; Autonomous AI Agents.
        </h1>
        <p className="sr-only">What changed in the world</p>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          A source-neutral briefing across Geopolitics, Macro/FX and Critical Minerals. Public findings are observations; delivered Risk Gates require sufficient evidence.
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Clock3 className="h-4 w-4" aria-hidden />
          <span>No added publication delay · Original dates shown</span>
        </p>
      </header>

      <section aria-label="Risk Gate API pricing" className="mt-5 flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">VALUE LADDER · PUBLIC -&gt; FREE CHECK -&gt; SIGNED RISK GATE</p>
          <p className="mt-1 text-xs text-muted-foreground">Test any country or corridor free in Ask GeoMacro, then pay $0.05 only when you need a signed execution decision.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <a href="/ask-geomacro" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-background px-4 py-2 text-center text-xs font-semibold text-foreground hover:bg-muted">
            Try Free Check
          </a>
          <a href="/pricing#payment-checkout" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2 text-center text-xs font-semibold text-primary-foreground hover:opacity-95">
            Unlock Ed25519-Signed Risk Gate &amp; AI-Agent JSON ($0.05) &rarr;
          </a>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/30 px-4 py-3">
        <p role="status" className="text-xs text-muted-foreground">{newSinceVisit === null ? "Make this your daily briefing." : `${newSinceVisit} available findings published since your previous visit in this category.`}</p>
        <button type="button" aria-pressed={savedOnly} onClick={() => { setSavedOnly(value => !value); setVisibleCount(INTELLIGENCE_PAGE_SIZE); }} className="inline-flex min-h-10 items-center gap-2 text-sm text-primary"><Bookmark className="h-4 w-4" />{savedOnly ? "Show all findings" : `Saved findings (${savedIds.length})`}</button>
        <p className="w-full text-[11px] text-muted-foreground">Preferences and saved IDs stay in this browser. Saved findings remain readable while available in the feed.</p>
      </div>
      <section className="mt-8" aria-label="Intelligence category">
        <h2 className="text-sm font-semibold">Browse findings</h2>
        <div role="group" aria-label="Intelligence category"
          className="mt-3 flex flex-wrap gap-2">
          {DOMAINS.map(domain => (
            <button key={domain.key} type="button" aria-pressed={view === domain.key}
              onClick={() => setView(domain.key)}
              className={"min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold " +
                (view === domain.key ? "border-primary bg-primary text-primary-foreground" :
                  "border-border bg-card hover:border-primary/60")}>
              {domain.label}
              <span className="ml-2 text-xs opacity-80">{curatedSignals.some(signal => signal.category === domain.key) ? curatedSignals.filter(signal => signal.category === domain.key).length : feeds[domain.key] ? 0 : errors[domain.key] ? "Unavailable" : "…"}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">Search findings by country or topic</span>
          <input type="search" value={query} maxLength={120} onChange={event=>setQuery(event.target.value)} placeholder="Search a country, topic or development" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none" />
        </label>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs text-muted-foreground">
          Publication window
          <select value={period} onChange={event=>setPeriod(event.target.value as IntelligenceDeskPeriod)} className="bg-card py-3 text-sm text-foreground" aria-label="Filter by publication time">
            <option value="all">All available releases</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option>
          </select>
        </label>
      </div>

      <section className="mt-8" aria-labelledby="stateless-updates-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
              Latest Geomacro finds
            </p>
            <h2 id="stateless-updates-heading" className="mt-1 text-2xl font-semibold">
              {labelFor(view) + " developments"}
            </h2>
            <p role="status" className="mt-2 text-xs text-muted-foreground">
              {allSignals.length === 0
                ? "Checking for concrete news developments"
                : recentCount + " in the last 24 hours · " +
                  (categorySignals.length - recentCount) + " earlier (original-dated)"}
              {latestCheck ? " · Latest source check " + formatInstant(new Date(latestCheck).toISOString()) : ""}
            </p>
          </div>
          <button type="button" onClick={refreshOnClick} disabled={busy}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50">
            <RefreshCw className={"h-4 w-4 " + (busy ? "animate-spin" : "")} aria-hidden />
            {busy ? "Checking" : "Refresh"}
          </button>
        </div>

        {missing.length > 0 ? (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Loading {missing.map(x => x.label).join(", ")} from live official publishers…
          </p>
        ) : null}
        {incomplete.length > 0 ? (
          <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Latest recheck failed for {incomplete.map(x => x.label).join(", ")}.
            Previously received in-tab findings may be out of date; no synthetic stories are shown.
          </p>
        ) : null}

        {journalUnavailable ? (
          <p role="status" className="mt-4 text-xs text-muted-foreground">
            The complete journal is temporarily unreachable; fallback findings may be incomplete. Original-source checks remain active;
            no old finding is relabeled as newly published.
          </p>
        ) : null}
        {signals.length > 0 ? (
          <div className="mt-6 space-y-8" aria-live="polite" aria-atomic="false">
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/80 bg-muted/30 p-4 sm:grid-cols-4">
                <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Live Observations</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{allSignals.length}</p></div>
                <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Unique Clusters</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{distinctSignals.length}</p></div>
                <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Stream Status</p><p className="mt-1 flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>LIVE · Exact UTC</p></div>
                <div><p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Risk Gate SLA</p><p className="mt-1 text-sm font-semibold text-foreground">Ed25519 · $0 if weak</p></div>
              </div>
            {recent.length > 0 ? (
              <section><h3 className="mb-3 text-sm font-semibold">New in the last 24 hours</h3><div className="grid items-start gap-4 lg:grid-cols-2">{recent.map(signal => <Story key={signal.id} signal={signal} saved={savedIds.includes(signal.id)} clusterCount={clusterCounts.get(signal.id) ?? 1} onSave={() => toggleSaved(signal.id)} />)}</div></section>
            ) : (
              <p className="text-sm text-muted-foreground">
                No eligible concrete news in this view during the last 24 hours.
              </p>
            )}
            {earlier.length > 0 ? (
              <section><h3 className="mb-3 text-sm font-semibold">Earlier news · Dated</h3><div className="grid items-start gap-4 lg:grid-cols-2">{earlier.map(signal => <Story key={signal.id} signal={signal} saved={savedIds.includes(signal.id)} clusterCount={clusterCounts.get(signal.id) ?? 1} onSave={() => toggleSaved(signal.id)} />)}</div></section>
            ) : null}
          </div>
        ) : missing.length === 0 ? (
          <p role="status" className="mt-6 rounded-xl border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">
            No eligible concrete news matches this category, search and publication window.
            News that cannot establish an actor and action is not displayed.
          </p>
        ) : null}

        {signals.length > 0 ? <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p role="status" className="text-xs text-muted-foreground">Showing {shown.length} of {signals.length} matching findings</p>
          {shown.length < signals.length ? <button type="button" onClick={()=>setVisibleCount(count=>count+INTELLIGENCE_PAGE_SIZE)} className="min-h-11 rounded-xl border border-border px-5 text-sm font-medium hover:bg-muted">Show more findings</button> : null}
        </div> : null}

      </section>
    </main>
  );
}

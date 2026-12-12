/**
 * Signal-Only Instant Risk Gate Telemetry Reader.
 * Aggregates derived factual signal counts & distinct host counts across
 * OFFICIAL (risk_stream_evidence), PRIVATE_OSINT (private_osint_news_25h),
 * and MEDIA_SIGNAL (unverified_observations) without storing or returning
 * copyrighted article bodies, snippets, or verbatim headlines.
 */
const WINDOW_MS = 72 * 3600000;

function mapCategories(category) {
  const c = String(category ?? "").trim().toLowerCase();
  if (c === "macro" || c === "macro_fx") {
    return { obs: "MACRO_FX", osint: "macro", evidence: "MACRO_FX" };
  }
  if (c === "rare_earth" || c === "critical_minerals") {
    return { obs: "CRITICAL_MINERALS", osint: "rare_earth", evidence: "CRITICAL_MINERALS" };
  }
  if (c === "geopolitics") {
    return { obs: "GEOPOLITICS", osint: "geopolitics", evidence: "GEOPOLITICS" };
  }
  return { obs: null, osint: null, evidence: null };
}

async function safeFirst(db, sql, params) {
  if (!db || typeof db.prepare !== "function") return null;
  try {
    return await db.prepare(sql).bind(...params).first();
  } catch {
    return null;
  }
}

export async function readUnifiedSignalTelemetry(db, subject, category = null, now = Date.now()) {
  if (!db || subject?.type !== "country" || typeof subject?.id !== "string") {
    return {
      total_signal_events: 0,
      distinct_signal_hosts: 0,
      official_signals: 0,
      osint_signals: 0,
      media_signals: 0,
      latest_signal_at: null
    };
  }
  const iso3 = subject.id.trim().toUpperCase();
  const cutoff = new Date(now - WINDOW_MS).toISOString();
  const ceiling = new Date(now + 60000).toISOString();
  const cats = mapCategories(category);

  const [obsRow, osintRow, evRow] = await Promise.all([
    safeFirst(
      db,
      `SELECT COUNT(*) AS cnt, COUNT(DISTINCT source_host) AS hosts, MAX(event_at) AS latest_at
       FROM unverified_observations
       WHERE entity_type='COUNTRY' AND entity_id=? AND event_at>=? AND event_at<=?
         AND (? IS NULL OR category=?)`,
      [iso3, cutoff, ceiling, cats.obs, cats.obs]
    ),
    safeFirst(
      db,
      `SELECT COUNT(*) AS cnt,
              COUNT(DISTINCT COALESCE(json_extract(projection_json,'$.source.domain'), json_extract(projection_json,'$.source_domain'), 'osint_pool')) AS hosts,
              MAX(native_feed_published_at) AS latest_at
       FROM private_osint_news_25h
       WHERE country_iso3=? AND native_feed_published_at>=? AND native_feed_published_at<=?
         AND (? IS NULL OR category=?)`,
      [iso3, cutoff, ceiling, cats.osint, cats.osint]
    ),
    safeFirst(
      db,
      `SELECT COUNT(*) AS cnt, COUNT(DISTINCT publisher_root_domain) AS hosts, MAX(published_at) AS latest_at
       FROM risk_stream_evidence
       WHERE country_iso3=? AND published_at>=? AND published_at<=?
         AND (? IS NULL OR category=?)`,
      [iso3, cutoff, ceiling, cats.evidence, cats.evidence]
    )
  ]);

  const mediaSignals = Math.max(0, Number(obsRow?.cnt ?? 0));
  const osintSignals = Math.max(0, Number(osintRow?.cnt ?? 0));
  const officialSignals = Math.max(0, Number(evRow?.cnt ?? 0));
  const mediaHosts = mediaSignals > 0 ? Math.max(1, Number(obsRow?.hosts ?? 0)) : 0;
  const osintHosts = osintSignals > 0 ? Math.max(1, Number(osintRow?.hosts ?? 0)) : 0;
  const officialHosts = officialSignals > 0 ? Math.max(1, Number(evRow?.hosts ?? 0)) : 0;

  const latestSignalAt = [obsRow?.latest_at, osintRow?.latest_at, evRow?.latest_at]
    .filter(x => typeof x === "string" && x.length > 0)
    .sort()
    .at(-1) ?? null;

  return {
    total_signal_events: mediaSignals + osintSignals + officialSignals,
    distinct_signal_hosts: mediaHosts + osintHosts + officialHosts,
    official_signals: officialSignals,
    osint_signals: osintSignals,
    media_signals: mediaSignals,
    latest_signal_at: latestSignalAt
  };
}

export function mergeSignalTelemetryIntoFacts(facts, telemetry) {
  const base = facts && typeof facts === "object" ? facts : {};
  const t = telemetry && typeof telemetry === "object" ? telemetry : {};
  const totalEvents = Math.max(0, Number(t.total_signal_events ?? 0));
  const totalHosts = Math.max(0, Number(t.distinct_signal_hosts ?? 0));
  const mergedEvents = Math.max(0, Number(base.distinct_events ?? 0), totalEvents);
  const mergedHosts = Math.max(0, Number(base.corroboration_sources_count ?? 0), totalHosts);
  const mergedLatest = [base.latest_event_clock, t.latest_signal_at]
    .filter(x => typeof x === "string" && x.length > 0)
    .sort()
    .at(-1) ?? null;
  const standardReady = base.standard_ready === true || mergedHosts >= 2;
  const complexSignalReady = standardReady && mergedHosts >= 3 && mergedEvents >= 3;

  return {
    ...base,
    distinct_events: mergedEvents,
    corroboration_sources_count: mergedHosts,
    corroborated_events: Math.max(Number(base.corroborated_events ?? 0), standardReady ? mergedEvents : 0),
    latest_event_clock: mergedLatest,
    standard_ready: standardReady,
    complex_signal_ready: complexSignalReady,
    signal_only_telemetry: {
      mode: "SIGNAL_ONLY_INSTANT_RISK_GATE",
      raw_source_redacted: true,
      licensed_source_text_included: false,
      official_signals: Number(t.official_signals ?? 0),
      osint_signals: Number(t.osint_signals ?? 0),
      media_signals: Number(t.media_signals ?? 0),
      distinct_signal_hosts: totalHosts
    }
  };
}

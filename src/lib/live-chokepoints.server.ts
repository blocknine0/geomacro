import { CHOKEPOINTS, type ChokepointSpec } from "./paid-risk-gate-geopolitics-matrix";

const PORTWATCH_URL =
  "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query" +
  "?where=1%3D1&orderByFields=date%20DESC&resultRecordCount=60&outFields=portname,date,n_total,n_cargo,n_tanker,capacity&f=json";

export type LiveTransitReading = {
  portwatch_name: string;
  observed_date: string;
  vessels_total: number | null;
  vessels_cargo: number | null;
  vessels_tanker: number | null;
  capacity_mt: number | null;
};

export type LiveChokepointRecord = {
  id: string;
  corridor: string;
  region: string;
  estimated_transit_delay_days: string;
  war_risk_insurance_bps: number;
  countries: readonly string[];
  data_freshness: "LIVE_IMF_PORTWATCH" | "VERIFIED_BASELINE";
  source_name: string;
  source_url: string;
  live_transit: LiveTransitReading | null;
};

export type LiveChokepointsResponse = {
  generated_at: string;
  live_feed_status: "LIVE" | "BASELINE_FALLBACK";
  live_matched_count: number;
  source_attribution: string;
  chokepoints: LiveChokepointRecord[];
};

type PortWatchFeature = {
  attributes?: {
    portname?: string;
    date?: number | string;
    n_total?: number;
    n_cargo?: number;
    n_tanker?: number;
    capacity?: number;
  };
};

function matchPortWatch(cp: ChokepointSpec, features: PortWatchFeature[]): LiveTransitReading | null {
  for (const feat of features) {
    const attrs = feat.attributes;
    if (!attrs?.portname) continue;
    const nameLower = attrs.portname.toLowerCase();
    if (cp.portwatchMatch.some((m) => nameLower.includes(m.toLowerCase()))) {
      const rawDate = attrs.date;
      const observedDate =
        typeof rawDate === "number"
          ? new Date(rawDate).toISOString().slice(0, 10)
          : typeof rawDate === "string"
            ? rawDate.slice(0, 10)
            : new Date().toISOString().slice(0, 10);
      return {
        portwatch_name: attrs.portname,
        observed_date: observedDate,
        vessels_total: typeof attrs.n_total === "number" ? attrs.n_total : null,
        vessels_cargo: typeof attrs.n_cargo === "number" ? attrs.n_cargo : null,
        vessels_tanker: typeof attrs.n_tanker === "number" ? attrs.n_tanker : null,
        capacity_mt: typeof attrs.capacity === "number" ? Math.round(attrs.capacity) : null,
      };
    }
  }
  return null;
}

export async function getLiveChokepoints(fetchImpl: typeof fetch = fetch): Promise<LiveChokepointsResponse> {
  let features: PortWatchFeature[] = [];
  let liveOk = false;

  try {
    const res = await fetchImpl(PORTWATCH_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const json = (await res.json()) as { features?: PortWatchFeature[] };
      if (Array.isArray(json.features) && json.features.length > 0) {
        features = json.features;
        liveOk = true;
      }
    }
  } catch {
    liveOk = false;
  }

  let liveMatched = 0;
  const chokepoints: LiveChokepointRecord[] = CHOKEPOINTS.map((cp) => {
    const liveTransit = liveOk ? matchPortWatch(cp, features) : null;
    if (liveTransit) liveMatched += 1;
    return {
      id: cp.id,
      corridor: cp.corridor,
      region: cp.region,
      estimated_transit_delay_days: cp.delayDays,
      war_risk_insurance_bps: cp.warRiskBps,
      countries: cp.countries,
      data_freshness: liveTransit ? "LIVE_IMF_PORTWATCH" : "VERIFIED_BASELINE",
      source_name: liveTransit ? "IMF PortWatch + GeoMacro Matrix" : "GeoMacro Verified Corridor Baseline",
      source_url: "https://portwatch.imf.org/",
      live_transit: liveTransit,
    };
  });

  return {
    generated_at: new Date().toISOString(),
    live_feed_status: liveMatched > 0 ? "LIVE" : "BASELINE_FALLBACK",
    live_matched_count: liveMatched,
    source_attribution: "IMF PortWatch (portwatch.imf.org) & GeoMacro Corridor Risk Matrix",
    chokepoints,
  };
}

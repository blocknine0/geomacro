/**
 * Pure adapter converting the private English-normalized 109x3 news mesh bundle
 * into Risk Gate v2 module states with recency-decayed confidence and honest coverage.
 * Never authorizes execution; never exposes private source directories.
 */
import type {
  RiskGateV2CoverageState,
  RiskGateV2Module,
} from "./risk-gate-v2-taxonomy";

export type MeshCategory = "GEOPOLITICS" | "MACRO_FX" | "CRITICAL_MINERALS";

export type MeshSignalItem = {
  outlet: string;
  lane: string;
  title_en: string;
  original_title?: string | null;
  translated: boolean;
  url: string;
  native_published_at: string;
};

export type MeshCell = {
  country_iso3: string;
  category: MeshCategory;
  item_count: number;
  corroboration_sources_count: number;
  signal_score_0_100: number;
  evidence_sha256: string;
  execution_authorized: false;
  top_signals: MeshSignalItem[];
};

export type MeshBundle = {
  schema_version: string;
  generated_at: string;
  english_normalized: boolean;
  countries_count: number;
  total_cells: number;
  populated_cells: number;
  execution_authorized: false;
  cells: Record<string, Partial<Record<MeshCategory, MeshCell>>>;
};

export type MeshRiskGateModuleState = {
  module_state_id: string;
  country_iso3: string;
  category: MeshCategory;
  module: RiskGateV2Module;
  score: number;
  previous_score: number | null;
  delta: number | null;
  confidence: number;
  coverage: RiskGateV2CoverageState;
  corroboration_sources_count: number;
  freshness_age_minutes: number | null;
  evidence_sha256: string;
  english_normalized: true;
  execution_authorized: false;
  generated_at: string;
  top_headlines_en: string[];
};

export const MESH_CATEGORY_TO_V2_MODULE: Record<MeshCategory, RiskGateV2Module> = {
  GEOPOLITICS: "geopolitical_security",
  MACRO_FX: "macro_monetary",
  CRITICAL_MINERALS: "energy_commodities",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeCoverage(cell: MeshCell): RiskGateV2CoverageState {
  if (cell.corroboration_sources_count >= 3 && cell.item_count >= 3) {
    return "FULL";
  }
  if (cell.corroboration_sources_count >= 2) {
    return "PARTIAL";
  }
  if (cell.item_count >= 1) {
    return "LIMITED";
  }
  return "INSUFFICIENT";
}

export function computeNewestAgeMinutes(
  signals: readonly MeshSignalItem[],
  nowMs: number,
): number | null {
  let newestMs = -Infinity;
  for (const sig of signals) {
    const parsed = Date.parse(sig.native_published_at || "");
    if (Number.isFinite(parsed) && parsed <= nowMs + 5 * 60_000) {
      if (parsed > newestMs) {
        newestMs = parsed;
      }
    }
  }
  if (!Number.isFinite(newestMs)) {
    return null;
  }
  return Math.max(0, Math.round((nowMs - newestMs) / 60_000));
}

export function computeRecencyDecayedConfidence(
  corroborationCount: number,
  freshnessAgeMinutes: number | null,
): number {
  let base = 0.15;
  if (corroborationCount >= 3) base = 0.90;
  else if (corroborationCount === 2) base = 0.72;
  else if (corroborationCount === 1) base = 0.45;

  let decay = 0.35;
  if (freshnessAgeMinutes !== null) {
    if (freshnessAgeMinutes <= 6 * 60) decay = 1.0;
    else if (freshnessAgeMinutes <= 24 * 60) decay = 0.85;
    else if (freshnessAgeMinutes <= 72 * 60) decay = 0.60;
  }
  return round2(clamp(base * decay, 0, 1));
}

export function computeCalibratedScore(
  cell: MeshCell,
  freshnessAgeMinutes: number | null,
): number {
  if (cell.item_count === 0) return 0;
  const outletComponent = Math.min(50, cell.corroboration_sources_count * 18);
  const volumeComponent = Math.min(50, cell.item_count * 8);
  const raw = outletComponent + volumeComponent;
  let recencyFactor = 0.5;
  if (freshnessAgeMinutes !== null) {
    if (freshnessAgeMinutes <= 6 * 60) recencyFactor = 1.0;
    else if (freshnessAgeMinutes <= 24 * 60) recencyFactor = 0.9;
    else if (freshnessAgeMinutes <= 72 * 60) recencyFactor = 0.7;
  }
  return Math.round(clamp(raw * recencyFactor, 0, 100));
}

export function mapMeshBundleToCountryStates(
  bundle: MeshBundle,
  countryIso3: string,
  options?: {
    previousBundle?: MeshBundle | null;
    nowIso?: string;
  },
): MeshRiskGateModuleState[] {
  if (!bundle.english_normalized) {
    throw new Error("HOT100_MESH_ENGLISH_NORMALIZATION_REQUIRED");
  }
  if (bundle.execution_authorized !== false) {
    throw new Error("HOT100_MESH_EXECUTION_AUTHORIZATION_FORBIDDEN");
  }
  const iso3 = countryIso3.trim().toUpperCase();
  const countryCells = bundle.cells[iso3];
  if (!countryCells) {
    return [];
  }
  const nowMs = options?.nowIso ? Date.parse(options.nowIso) : Date.parse(bundle.generated_at);
  const categories: MeshCategory[] = ["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"];

  return categories
    .map((cat): MeshRiskGateModuleState | null => {
      const cell = countryCells[cat];
      if (!cell) return null;
      const freshnessAgeMinutes = computeNewestAgeMinutes(cell.top_signals ?? [], nowMs);
      const score = computeCalibratedScore(cell, freshnessAgeMinutes);
      const prevCell = options?.previousBundle?.cells?.[iso3]?.[cat];
      const previousScore = prevCell
        ? computeCalibratedScore(
            prevCell,
            computeNewestAgeMinutes(prevCell.top_signals ?? [], nowMs),
          )
        : null;
      const delta = previousScore === null ? null : score - previousScore;
      const confidence = computeRecencyDecayedConfidence(
        cell.corroboration_sources_count,
        freshnessAgeMinutes,
      );
      const coverage = computeCoverage(cell);

      return {
        module_state_id: `hot100-mesh:${iso3}:${cat}:${cell.evidence_sha256.slice(0, 12)}`,
        country_iso3: iso3,
        category: cat,
        module: MESH_CATEGORY_TO_V2_MODULE[cat],
        score,
        previous_score: previousScore,
        delta,
        confidence,
        coverage,
        corroboration_sources_count: cell.corroboration_sources_count,
        freshness_age_minutes: freshnessAgeMinutes,
        evidence_sha256: cell.evidence_sha256,
        english_normalized: true,
        execution_authorized: false,
        generated_at: bundle.generated_at,
        top_headlines_en: (cell.top_signals ?? [])
          .map((s) => s.title_en)
          .filter(Boolean)
          .slice(0, 3),
      };
    })
    .filter((x): x is MeshRiskGateModuleState => x !== null);
}

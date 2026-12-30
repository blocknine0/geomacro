/**
 * Public-safe Hot 100+ 3-category attestation validator.
 * Validates structure, English normalization, ISO3 uniqueness, SHA-256 evidence hashes,
 * and execution_authorized=false WITHOUT hardcoding any private country pin list.
 */
export const HOT100_MIN_COUNTRIES = 100 as const;
export const HOT100_CATEGORIES = ["GEOPOLITICS", "MACRO_FX", "CRITICAL_MINERALS"] as const;
const ISO3_RE = /^[A-Z]{3}$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

export type Hot100AttestationCell = {
  country_iso3: string;
  category: string;
  item_count: number;
  corroboration_sources_count: number;
  signal_score_0_100: number;
  evidence_sha256: string;
  execution_authorized: boolean;
};

export type Hot100AttestationBundle = {
  schema_version: string;
  generated_at: string;
  english_normalized: boolean;
  countries_count: number;
  total_cells: number;
  execution_authorized: boolean;
  cells: Record<string, Record<string, Hot100AttestationCell>>;
};

export function validateHot100AttestationBundle(bundle: Hot100AttestationBundle): {
  ok: true;
  countries_count: number;
  total_cells: number;
  corroborated_cells: number;
} {
  if (bundle?.english_normalized !== true) {
    throw new Error("HOT100_ENGLISH_NORMALIZATION_REQUIRED");
  }
  if (bundle?.execution_authorized !== false) {
    throw new Error("HOT100_EXECUTION_AUTHORIZATION_FORBIDDEN");
  }
  if (!Number.isFinite(Date.parse(bundle?.generated_at || ""))) {
    throw new Error("HOT100_GENERATED_AT_INVALID");
  }
  const isoCodes = Object.keys(bundle.cells || {});
  if (isoCodes.length < HOT100_MIN_COUNTRIES) {
    throw new Error(`HOT100_BELOW_MIN_COUNTRIES_${isoCodes.length}`);
  }
  let totalCells = 0;
  let corroboratedCells = 0;
  for (const code of isoCodes) {
    if (!ISO3_RE.test(code)) {
      throw new Error(`HOT100_INVALID_ISO3_${code}`);
    }
    const row = bundle.cells[code];
    for (const cat of HOT100_CATEGORIES) {
      const cell = row?.[cat];
      if (!cell) {
        throw new Error(`HOT100_MISSING_CELL_${code}_${cat}`);
      }
      if (cell.country_iso3 !== code || cell.category !== cat) {
        throw new Error(`HOT100_CELL_IDENTITY_MISMATCH_${code}_${cat}`);
      }
      if (!SHA256_RE.test(cell.evidence_sha256 || "")) {
        throw new Error(`HOT100_INVALID_EVIDENCE_SHA256_${code}_${cat}`);
      }
      if (cell.execution_authorized !== false) {
        throw new Error(`HOT100_CELL_EXECUTION_FORBIDDEN_${code}_${cat}`);
      }
      totalCells += 1;
      if (cell.corroboration_sources_count >= 2) {
        corroboratedCells += 1;
      }
    }
  }
  return {
    ok: true,
    countries_count: isoCodes.length,
    total_cells: totalCells,
    corroborated_cells: corroboratedCells,
  };
}

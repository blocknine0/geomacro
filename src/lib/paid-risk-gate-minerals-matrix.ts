export type MineralSupplyRole =
  | "MAJOR_REFINER_AND_PRODUCER"
  | "MAJOR_UPSTREAM_PRODUCER"
  | "STRATEGIC_PROCESSING_OR_HUB"
  | "DOWNSTREAM_CONSUMER";

export type ExportRestrictionTier =
  | "EXPORT_CONTROLS_OR_QUOTA_ACTIVE"
  | "ROYALTY_OR_BENEFICIATION_WATCH"
  | "STANDARD_TRADE_FRAMEWORK";

type MineralProfile = {
  role: MineralSupplyRole;
  minerals: readonly string[];
  hsCodes: readonly string[];
  restriction: ExportRestrictionTier;
  feocFlag: "US_IRA_FEOC_RESTRICTED" | "ALLIED_MSP_OR_FTA_ELIGIBLE" | "STANDARD_ORIGIN_AUDIT";
  delayDays: string;
  costPressureBps: number;
};

const MINERALS_BY_ISO3: Readonly<Record<string, readonly string[]>> = {
  CHN: ["Rare Earths (NdPr/Dy)", "Graphite", "Gallium", "Germanium", "Antimony", "Lithium Refining"],
  AUS: ["Lithium (Spodumene)", "Rare Earths", "Cobalt", "Nickel", "Manganese"],
  CHL: ["Lithium", "Copper", "Molybdenum"],
  COD: ["Cobalt", "Copper", "Tantalum"],
  IDN: ["Nickel", "Tin", "Bauxite", "Copper"],
  PER: ["Copper", "Zinc", "Silver", "Tin"],
  BRA: ["Niobium", "Graphite", "Rare Earths", "Lithium", "Nickel"],
  ZAF: ["Platinum Group Metals (PGMs)", "Manganese", "Chromium", "Vanadium"],
  CAN: ["Nickel", "Cobalt", "Lithium", "Graphite", "Potash", "Uranium"],
  USA: ["Rare Earths", "Lithium", "Copper", "Beryllium"],
  IND: ["Rare Earths (Monazite)", "Graphite", "Titanium", "Aluminum"],
  ZMB: ["Copper", "Cobalt"],
  ZWE: ["Lithium", "Platinum Group Metals (PGMs)", "Chromium"],
  GIN: ["Bauxite", "Iron Ore"],
  MDG: ["Graphite", "Nickel", "Cobalt", "Ilmenite"],
  MOZ: ["Graphite", "Heavy Mineral Sands"],
  NAM: ["Uranium", "Lithium", "Rare Earths"],
  KAZ: ["Uranium", "Titanium", "Chromium", "Copper"],
  MNG: ["Copper", "Fluorspar", "Rare Earths"],
  MMR: ["Heavy Rare Earths", "Tin"],
  RUS: ["Palladium", "Nickel", "Titanium", "Aluminum", "Uranium"],
  ARG: ["Lithium", "Copper"],
  BOL: ["Lithium", "Tin", "Silver", "Zinc"],
  UZB: ["Uranium", "Copper", "Gold", "Tungsten"],
  CUB: ["Nickel", "Cobalt"],
  LAO: ["Tin", "Rare Earths", "Copper"],
  NER: ["Uranium"],
  MLI: ["Lithium", "Gold"],
  GHA: ["Bauxite", "Manganese", "Gold"],
  BWA: ["Copper", "Nickel", "Diamonds"],
  UKR: ["Titanium", "Graphite", "Lithium", "Iron Ore"],
  SWE: ["Iron Ore", "Copper", "Zinc", "Rare Earths"],
  NOR: ["Nickel", "Titanium", "Silicon"],
  POL: ["Copper", "Silver"],
  TZA: ["Graphite", "Nickel", "Gold"],
  AGO: ["Iron Ore", "Diamonds", "Copper"],
  COL: ["Nickel", "Copper"],
  ECU: ["Copper", "Gold"],
  ARM: ["Copper", "Molybdenum"],
  GEO: ["Manganese", "Copper"],
  IRN: ["Copper", "Zinc", "Iron Ore"],
  VEN: ["Bauxite", "Iron Ore", "Gold"],
  ETH: ["Tantalum", "Gold"],
  SDN: ["Gold"],
  MEX: ["Silver", "Fluorspar", "Copper", "Graphite"],
  MAR: ["Phosphate", "Cobalt"],
  TUR: ["Boron", "Chromium", "Feldspar"],
  VNM: ["Rare Earths", "Tungsten", "Bauxite"],
  MYS: ["Rare Earths Processing", "Tin"],
  PHL: ["Nickel", "Copper", "Chromite"],
  KOR: ["Battery Refining (Li/Ni/Co)", "Silicon Wafers"],
  JPN: ["Rare Earth Processing", "Permanent Magnets", "Silicon"],
  DEU: ["Battery & Semiconductor Processing", "Specialty Metals"],
  FIN: ["Cobalt Refining", "Nickel Refining", "Lithium"],
  BEL: ["Cobalt & Germanium Refining"],
  SAU: ["Phosphate", "Copper", "Critical Minerals Hub"],
};

const HS_BY_ISO3: Readonly<Record<string, readonly string[]>> = {
  CHN: ["2846", "3801", "8112", "8110", "8505", "2836"],
  IDN: ["7501", "2604", "8001", "2606"],
  COD: ["8105", "2603", "2615"],
  CHL: ["2836", "2603", "2613"],
  AUS: ["2530", "2846", "7501", "2602"],
  ZAF: ["7110", "2602", "2610"],
  IND: ["2846", "2504", "2614", "7601"],
  USA: ["2846", "2836", "2603"],
  PER: ["2603", "2608", "8001"],
  BRA: ["2615", "2504", "2846", "7501"],
};

const UPSTREAM_PRODUCERS = new Set(["AUS", "CHL", "COD", "IDN", "PER", "BRA", "ZAF", "CAN", "ZMB", "ZWE", "GIN", "MDG", "MOZ", "NAM", "KAZ", "MNG", "MMR", "RUS", "ARG", "MEX", "MAR", "PHL", "BOL", "UZB", "CUB", "LAO", "NER", "MLI", "GHA", "BWA", "UKR", "SWE", "NOR", "TZA", "AGO", "COL", "ECU", "ARM", "GEO", "IRN", "VEN", "ETH", "SDN"]);
const PROCESSING_HUBS = new Set(["USA", "JPN", "KOR", "DEU", "FRA", "GBR", "BEL", "NLD", "FIN", "SGP", "MYS", "VNM", "IND", "SAU", "ARE", "TWN", "TUR", "POL", "ESP"]);
const ACTIVE_CONTROLS = new Set(["CHN", "IDN", "MMR", "ZWE", "RUS", "BLR"]);
const ROYALTY_WATCH = new Set(["COD", "CHL", "PER", "ZMB", "GIN", "ZAF", "MEX", "ARG", "NAM", "PHL"]);
const FEOC_RESTRICTED = new Set(["CHN", "RUS", "PRK", "IRN"]);
const ALLIED_MSP = new Set(["USA", "AUS", "CAN", "JPN", "KOR", "DEU", "FRA", "GBR", "ITA", "FIN", "BEL", "NLD", "IND", "CHL", "MEX", "NOR", "SWE"]);

function mineralProfileFor(iso: string): MineralProfile {
  const role: MineralSupplyRole = iso === "CHN" ? "MAJOR_REFINER_AND_PRODUCER" : UPSTREAM_PRODUCERS.has(iso) ? "MAJOR_UPSTREAM_PRODUCER" : PROCESSING_HUBS.has(iso) ? "STRATEGIC_PROCESSING_OR_HUB" : "DOWNSTREAM_CONSUMER";
  const restriction: ExportRestrictionTier = ACTIVE_CONTROLS.has(iso) ? "EXPORT_CONTROLS_OR_QUOTA_ACTIVE" : ROYALTY_WATCH.has(iso) ? "ROYALTY_OR_BENEFICIATION_WATCH" : "STANDARD_TRADE_FRAMEWORK";
  const feocFlag = FEOC_RESTRICTED.has(iso) ? "US_IRA_FEOC_RESTRICTED" : ALLIED_MSP.has(iso) ? "ALLIED_MSP_OR_FTA_ELIGIBLE" : "STANDARD_ORIGIN_AUDIT";
  const delayDays = restriction === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE" ? "10-30" : restriction === "ROYALTY_OR_BENEFICIATION_WATCH" ? "4-12" : "0-3";
  const costPressureBps = restriction === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE" ? 180 : restriction === "ROYALTY_OR_BENEFICIATION_WATCH" ? 95 : 25;
  return { role, minerals: MINERALS_BY_ISO3[iso] ?? ["Industrial Metals", "Specialty Minerals"], hsCodes: HS_BY_ISO3[iso] ?? ["2603", "2836", "2846"], restriction, feocFlag, delayDays, costPressureBps };
}

export function buildCriticalMineralsPaidMatrix(input: { countryIso3: string; tier: "basic_focused" | "standard" | "complex_full"; decision: string }) {
  const iso = input.countryIso3.toUpperCase();
  const profile = mineralProfileFor(iso);
  const upperDecision = String(input.decision || "CONTINUE").toUpperCase();
  const multiplier = upperDecision === "PAUSE" ? 0.0 : upperDecision === "REDUCE_LIMIT" || profile.restriction === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE" ? 0.5 : upperDecision === "REQUIRE_APPROVAL" ? 0.75 : 1.0;
  const base = { country_iso3: iso, mineral_supply_role: profile.role, export_restriction_tier: profile.restriction, key_minerals: profile.minerals.slice(0, 3), recommended_exposure_multiplier: multiplier };
  if (input.tier === "basic_focused") return base;
  const standard = { ...base, key_minerals: profile.minerals, affected_hs_codes: profile.hsCodes, feoc_compliance_flag: profile.feocFlag, supply_lead_time_delay_days: profile.delayDays, supply_cost_pressure_bps: profile.costPressureBps };
  if (input.tier === "standard") return standard;
  return { ...standard, procurement_checklist: [`Verify ${iso} export-license / quota status (${profile.restriction}) for HS ${profile.hsCodes.join(", ")}`, `Screen origin traceability under ${profile.feocFlag}`, `Hold ${profile.delayDays}d inventory buffer and ${multiplier}x supplier concentration cap (${upperDecision})`] };
}

export function listCriticalMineralProfiles() {
  return Object.keys(MINERALS_BY_ISO3)
    .sort()
    .map((iso) => {
      const profile = mineralProfileFor(iso);
      return {
        country_iso3: iso,
        mineral_supply_role: profile.role,
        export_restriction_tier: profile.restriction,
        feoc_compliance_flag: profile.feocFlag,
        key_minerals: profile.minerals,
        affected_hs_codes: profile.hsCodes,
        supply_lead_time_delay_days: profile.delayDays,
        supply_cost_pressure_bps: profile.costPressureBps,
      };
    });
}

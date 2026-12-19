import { OFAC_PROGRAM_JURISDICTION_MAP } from "./ofac-program-jurisdiction-contract";

export const GLOBAL_COUNTRY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  USA: ["UNITED STATES", "U.S.", "FEDERAL RESERVE", "US TREASURY", "WASHINGTON", "OFAC", "USTR"],
  CHN: ["CHINA", "CHINESE", "PBOC", "BEIJING", "MOFCOM", "SHANGHAI"],
  IND: ["INDIA", "INDIAN", "RESERVE BANK OF INDIA", "NEW DELHI", "MUMBAI", "RBI"],
  DEU: ["GERMANY", "GERMAN", "BERLIN", "BUNDESBANK", "FRANKFURT"],
  GBR: ["UNITED KINGDOM", "BRITAIN", "BRITISH", "BANK OF ENGLAND", "LONDON", "OFSI"],
  FRA: ["FRANCE", "FRENCH", "PARIS", "BANQUE DE FRANCE"],
  JPN: ["JAPAN", "JAPANESE", "BANK OF JAPAN", "TOKYO", "BOJ"],
  ITA: ["ITALY", "ITALIAN", "ROME", "MILAN"],
  CAN: ["CANADA", "CANADIAN", "OTTAWA", "BANK OF CANADA"],
  BRA: ["BRAZIL", "BRAZILIAN", "BRASILIA", "SAO PAULO", "BCB"],
  KOR: ["SOUTH KOREA", "KOREAN", "SEOUL", "BANK OF KOREA"],
  AUS: ["AUSTRALIA", "AUSTRALIAN", "CANBERRA", "RBA", "PORT HEDLAND"],
  ESP: ["SPAIN", "SPANISH", "MADRID"],
  MEX: ["MEXICO", "MEXICAN", "BANXICO", "MEXICO CITY"],
  IDN: ["INDONESIA", "INDONESIAN", "JAKARTA", "BANK INDONESIA", "ESDM"],
  NLD: ["NETHERLANDS", "DUTCH", "AMSTERDAM", "ROTTERDAM"],
  SAU: ["SAUDI ARABIA", "SAUDI", "RIYADH", "SAMA", "ARAMCO"],
  TUR: ["TURKEY", "TURKIYE", "TURKISH", "ANKARA", "ISTANBUL", "CBRT"],
  CHE: ["SWITZERLAND", "SWISS", "ZURICH", "SNB", "GENEVA"],
  TWN: ["TAIWAN", "TAIWANESE", "TAIPEI", "TSMC"],
  POL: ["POLAND", "POLISH", "WARSAW"],
  BEL: ["BELGIUM", "BELGIAN", "BRUSSELS", "ANTWERP"],
  SWE: ["SWEDEN", "SWEDISH", "STOCKHOLM", "RIKSBANK"],
  NOR: ["NORWAY", "NORWEGIAN", "OSLO"],
  AUT: ["AUSTRIA", "AUSTRIAN", "VIENNA"],
  IRL: ["IRELAND", "IRISH", "DUBLIN"],
  ARE: ["UAE", "UNITED ARAB EMIRATES", "ABU DHABI", "DUBAI", "JEBEL ALI"],
  SGP: ["SINGAPORE", "SINGAPOREAN", "MAS", "MALACCA"],
  MYS: ["MALAYSIA", "MALAYSIAN", "KUALA LUMPUR", "BNM"],
  THA: ["THAILAND", "THAI", "BANGKOK"],
  VNM: ["VIETNAM", "VIETNAMESE", "HANOI", "HO CHI MINH"],
  PHL: ["PHILIPPINES", "PHILIPPINE", "MANILA", "BSP"],
  ISR: ["ISRAEL", "ISRAELI", "TEL AVIV", "JERUSALEM"],
  ZAF: ["SOUTH AFRICA", "SOUTH AFRICAN", "PRETORIA", "SARB", "RICHARDS BAY", "DURBAN"],
  EGY: ["EGYPT", "EGYPTIAN", "CAIRO", "SUEZ"],
  NGA: ["NIGERIA", "NIGERIAN", "ABUJA", "LAGOS", "CBN"],
  KEN: ["KENYA", "KENYAN", "NAIROBI", "MOMBASA"],
  ARG: ["ARGENTINA", "ARGENTINE", "BUENOS AIRES"],
  CHL: ["CHILE", "CHILEAN", "SANTIAGO", "COCHILCO", "ANTOFAGASTA"],
  COL: ["COLOMBIA", "COLOMBIAN", "BOGOTA"],
  PER: ["PERU", "PERUVIAN", "LIMA"],
  RUS: ["RUSSIA", "RUSSIAN", "MOSCOW", "CBR"],
  UKR: ["UKRAINE", "UKRAINIAN", "KYIV", "ODESA", "BLACK SEA"],
  IRN: ["IRAN", "IRANIAN", "TEHRAN", "HORMUZ"],
  IRQ: ["IRAQ", "IRAQI", "BAGHDAD", "BASRA"],
  QAT: ["QATAR", "QATARI", "DOHA"],
  KWT: ["KUWAIT", "KUWAITI"],
  OMN: ["OMAN", "OMANI", "MUSCAT"],
  JOR: ["JORDAN", "JORDANIAN", "AMMAN"],
  LBN: ["LEBANON", "LEBANESE", "BEIRUT"],
  SYR: ["SYRIA", "SYRIAN", "DAMASCUS"],
  YEM: ["YEMEN", "YEMENI", "HOUTHI", "RED SEA", "BAB EL-MANDEB", "ADEN"],
  PAK: ["PAKISTAN", "PAKISTANI", "ISLAMABAD", "KARACHI"],
  BGD: ["BANGLADESH", "BANGLADESHI", "DHAKA", "CHITTAGONG"],
  LKA: ["SRI LANKA", "COLOMBO"],
  KAZ: ["KAZAKHSTAN", "KAZAKH", "ASTANA", "ALMATY"],
  UZB: ["UZBEKISTAN", "UZBEK", "TASHKENT"],
  MNG: ["MONGOLIA", "MONGOLIAN", "ULAANBAATAR"],
  COD: ["CONGO", "DRC", "KINSHASA", "KATANGA"],
  ZMB: ["ZAMBIA", "ZAMBIAN", "LUSAKA"],
  MAR: ["MOROCCO", "MOROCCAN", "RABAT", "CASABLANCA"],
  DZA: ["ALGERIA", "ALGERIAN", "ALGIERS"],
  ETH: ["ETHIOPIA", "ETHIOPIAN", "ADDIS ABABA"],
  GHA: ["GHANA", "GHANAIAN", "ACCRA"],
  TZA: ["TANZANIA", "TANZANIAN", "DAR ES SALAAM"],
  AGO: ["ANGOLA", "ANGOLAN", "LUANDA"],
  MOZ: ["MOZAMBIQUE", "MAPUTO"],
  NAM: ["NAMIBIA", "NAMIBIAN", "WINDHOEK"],
  ZWE: ["ZIMBABWE", "HARARE"],
  GIN: ["GUINEA", "CONAKRY"],
  MDG: ["MADAGASCAR", "ANTANANARIVO"],
  SEN: ["SENEGAL", "DAKAR"],
  CIV: ["IVORY COAST", "COTE D'IVOIRE", "ABIDJAN"],
  CMR: ["CAMEROON", "YAOUNDE", "DOUALA"],
  SDN: ["SUDAN", "SUDANESE", "KHARTOUM"],
  SSD: ["SOUTH SUDAN", "JUBA"],
  SOM: ["SOMALIA", "MOGADISHU"],
  MLI: ["MALI", "BAMAKO"],
  BFA: ["BURKINA FASO", "OUAGADOUGOU"],
  NER: ["NIGER", "NIAMEY"],
  LBY: ["LIBYA", "LIBYAN", "TRIPOLI"],
  TUN: ["TUNISIA", "TUNISIAN", "TUNIS"],
  BHR: ["BAHRAIN", "BAHRAINI", "MANAMA", "CBB"],
  BWA: ["BOTSWANA", "GABORONE"],
  BOL: ["BOLIVIA", "BOLIVIAN", "LA PAZ", "SUCRE"],
  PRY: ["PARAGUAY", "PARAGUAYAN", "ASUNCION"],
  URY: ["URUGUAY", "URUGUAYAN", "MONTEVIDEO"],
  GEO: ["GEORGIA", "GEORGIAN", "TBILISI"],
  ARM: ["ARMENIA", "ARMENIAN", "YEREVAN"],
  AZE: ["AZERBAIJAN", "AZERBAIJANI", "BAKU"],
  NPL: ["NEPAL", "NEPALESE", "KATHMANDU", "NRB"],
  TCD: ["CHAD", "CHADIAN", "N'DJAMENA"],
  BLR: ["BELARUS", "BELARUSIAN", "MINSK"],
  ROU: ["ROMANIA", "ROMANIAN", "BUCHAREST", "CONSTANTA"],
  BGR: ["BULGARIA", "BULGARIAN", "SOFIA"],
  GRC: ["GREECE", "GREEK", "ATHENS", "PIRAEUS"],
  PRT: ["PORTUGAL", "PORTUGUESE", "LISBON"],
  DNK: ["DENMARK", "DANISH", "COPENHAGEN", "MAERSK"],
  FIN: ["FINLAND", "FINNISH", "HELSINKI"],
  CZE: ["CZECH", "CZECHIA", "PRAGUE"],
  HUN: ["HUNGARY", "HUNGARIAN", "BUDAPEST"],
  SVK: ["SLOVAKIA", "BRATISLAVA"],
  HRV: ["CROATIA", "ZAGREB"],
  SRB: ["SERBIA", "BELGRADE"],
  NZL: ["NEW ZEALAND", "WELLINGTON", "AUCKLAND"],
  PAN: ["PANAMA", "PANAMA CANAL"],
  ECU: ["ECUADOR", "QUITO", "GUAYAQUIL"],
  VEN: ["VENEZUELA", "CARACAS"],
  CUB: ["CUBA", "HAVANA"],
  NIC: ["NICARAGUA", "MANAGUA"],
  DOM: ["DOMINICAN REPUBLIC", "SANTO DOMINGO"],
  CRI: ["COSTA RICA", "SAN JOSE"],
  MMR: ["MYANMAR", "BURMA", "YANGON"],
  KHM: ["CAMBODIA", "PHNOM PENH"],
  LAO: ["LAOS", "VIENTIANE"],
  PRK: ["NORTH KOREA", "PYONGYANG", "DPRK"],
  AFG: ["AFGHANISTAN", "KABUL"],
  HKG: ["HONG KONG", "HKMA"],
};

const COMPREHENSIVE_SANCTIONS = new Set(["IRN", "PRK", "SYR", "CUB"]);
const TARGETED_TECH_MILITARY = new Set(["CHN", "HKG"]);
const FATF_BLACK_LIST = new Set(["PRK", "IRN", "MMR"]);
const FATF_GREY_LIST = new Set([
  "BGR", "BFA", "CMR", "COD", "HRV", "HTI", "KEN", "MLI", "MCO", "MOZ",
  "NAM", "NGA", "PHL", "SEN", "ZAF", "SSD", "SYR", "TZA", "VEN", "VNM", "YEM",
]);

export type ChokepointSpec = {
  id: string;
  corridor: string;
  region: string;
  delayDays: string;
  warRiskBps: number;
  portwatchMatch: readonly string[];
  countries: readonly string[];
};

export const CHOKEPOINTS: readonly ChokepointSpec[] = [
  {
    id: "red-sea-suez",
    corridor: "Red Sea / Bab el-Mandeb / Suez",
    region: "Middle East & Europe-Asia",
    delayDays: "7-14",
    warRiskBps: 75,
    portwatchMatch: ["Suez Canal", "Bab el-Mandeb"],
    countries: ["EGY", "YEM", "SAU", "ISR", "JOR", "SDN", "SOM", "ETH", "KEN", "TZA", "IND", "DEU", "FRA", "ITA", "GBR", "NLD", "BEL", "ESP", "GRC"],
  },
  {
    id: "hormuz",
    corridor: "Strait of Hormuz",
    region: "Persian Gulf",
    delayDays: "1-4",
    warRiskBps: 45,
    portwatchMatch: ["Strait of Hormuz", "Hormuz"],
    countries: ["IRN", "ARE", "QAT", "KWT", "IRQ", "OMN"],
  },
  {
    id: "black-sea-bosphorus",
    corridor: "Black Sea / Bosphorus",
    region: "Eastern Europe & Black Sea",
    delayDays: "5-12",
    warRiskBps: 85,
    portwatchMatch: ["Bosporus", "Bosphorus"],
    countries: ["UKR", "RUS", "TUR", "ROU", "BGR", "BLR"],
  },
  {
    id: "malacca",
    corridor: "Strait of Malacca / South China Sea",
    region: "Indo-Pacific",
    delayDays: "1-3",
    warRiskBps: 20,
    portwatchMatch: ["Malacca"],
    countries: ["CHN", "HKG", "TWN", "SGP", "MYS", "IDN", "JPN", "KOR", "VNM", "THA", "PHL", "AUS", "MMR"],
  },
  {
    id: "panama-canal",
    corridor: "Panama Canal",
    region: "Americas",
    delayDays: "2-6",
    warRiskBps: 15,
    portwatchMatch: ["Panama Canal"],
    countries: ["PAN", "USA", "CAN", "MEX", "COL", "ECU", "PER", "CHL", "BRA", "ARG"],
  },
  {
    id: "taiwan-strait",
    corridor: "Taiwan Strait",
    region: "East Asia",
    delayDays: "1-4",
    warRiskBps: 30,
    portwatchMatch: ["Taiwan Strait"],
    countries: ["TWN", "CHN", "JPN", "KOR", "PHL"],
  },
  {
    id: "cape-of-good-hope",
    corridor: "Cape of Good Hope",
    region: "Southern Africa Reroute",
    delayDays: "10-14",
    warRiskBps: 15,
    portwatchMatch: ["Cape of Good Hope"],
    countries: ["ZAF", "MOZ", "NAM", "AGO", "MDG", "NGA"],
  },
  {
    id: "gibraltar",
    corridor: "Strait of Gibraltar / Western Med",
    region: "Atlantic-Mediterranean",
    delayDays: "0-2",
    warRiskBps: 12,
    portwatchMatch: ["Gibraltar"],
    countries: ["MAR", "DZA", "TUN", "PRT", "MLT"],
  },
];

const DIRECT_OFAC_COUNTRIES = new Set(
  Object.values(OFAC_PROGRAM_JURISDICTION_MAP)
    .filter((v): v is Extract<typeof v, { mode: "DIRECT_JURISDICTION" }> => v.mode === "DIRECT_JURISDICTION")
    .map((v) => v.jurisdiction),
);

export function buildGeopoliticsPaidMatrix(input: {
  countryIso3: string;
  tier: "basic_focused" | "standard" | "complex_full";
  decision: string;
}) {
  const iso = input.countryIso3.toUpperCase();
  const ofacTier = COMPREHENSIVE_SANCTIONS.has(iso)
    ? "COMPREHENSIVE"
    : TARGETED_TECH_MILITARY.has(iso)
      ? "TARGETED_TECH_AND_MILITARY"
      : DIRECT_OFAC_COUNTRIES.has(iso as never)
        ? "SECTORAL_OR_REGIONAL"
        : "NONE";

  const chokepoint = CHOKEPOINTS.find((c) => c.countries.includes(iso)) ?? {
    corridor: "Global Maritime / Air Corridor",
    delayDays: "0-2",
    warRiskBps: 10,
  };

  const upperDecision = String(input.decision || "CONTINUE").toUpperCase();
  const multiplier =
    ofacTier === "COMPREHENSIVE" || upperDecision === "PAUSE"
      ? 0.0
      : upperDecision === "REDUCE_LIMIT"
        ? 0.5
        : upperDecision === "REQUIRE_APPROVAL"
          ? 0.75
          : 1.0;

  const base = {
    country_iso3: iso,
    coverage_tier: GLOBAL_COUNTRY_ALIASES[iso] ? "TIER_1_OR_2_MAPPED" : "GLOBAL_FALLBACK",
    ofac_sanctions_tier: ofacTier,
    primary_chokepoint: chokepoint.corridor,
    recommended_exposure_multiplier: multiplier,
  };

  if (input.tier === "basic_focused") {
    return base;
  }

  const fatfTier = FATF_BLACK_LIST.has(iso)
    ? "BLACK_LIST_CALL_FOR_ACTION"
    : FATF_GREY_LIST.has(iso)
      ? "GREY_LIST_INCREASED_MONITORING"
      : "STANDARD_MONITORING";

  const exportControlTier =
    ofacTier === "COMPREHENSIVE"
      ? "PROHIBITED_WITHOUT_LICENSE"
      : TARGETED_TECH_MILITARY.has(iso) || iso === "RUS" || iso === "BLR"
        ? "ENHANCED_BIS_DUAL_USE"
        : "STANDARD_EAR";

  const standard = {
    ...base,
    fatf_aml_tier: fatfTier,
    export_control_tier: exportControlTier,
    estimated_transit_delay_days: chokepoint.delayDays,
    war_risk_insurance_bps: chokepoint.warRiskBps,
  };

  if (input.tier === "standard") {
    return standard;
  }

  return {
    ...standard,
    compliance_checklist: [
      `Screen counterparty against OFAC SDN / EU FSF / UK OFSI (${ofacTier})`,
      `Verify ${chokepoint.corridor} routing buffer (${chokepoint.delayDays}d transit variance)`,
      `Apply ${multiplier}x exposure cap under Risk Gate verdict ${upperDecision}`,
    ],
  };
}

export type FxConvertibilityTier =
  | "FREE_FLOAT_G10"
  | "MANAGED_FLOAT"
  | "CAPITAL_CONTROLS_OR_QUOTA"
  | "PARALLEL_MARKET_STRESS";

type MacroCountryProfile = {
  currency: string;
  centralBank: string;
  convertibility: FxConvertibilityTier;
  repatriationDelayDays: string;
  reserveAlert: "ADEQUATE" | "WATCH" | "RESERVE_STRESS";
  fxVolatilityBps: number;
};

const CURRENCY_BY_ISO3: Readonly<Record<string, string>> = {
  USA: "USD", CHN: "CNY", IND: "INR", DEU: "EUR", GBR: "GBP", FRA: "EUR", JPN: "JPY",
  ITA: "EUR", CAN: "CAD", BRA: "BRL", KOR: "KRW", AUS: "AUD", ESP: "EUR", MEX: "MXN",
  IDN: "IDR", NLD: "EUR", SAU: "SAR", TUR: "TRY", CHE: "CHF", TWN: "TWD", POL: "PLN",
  BEL: "EUR", SWE: "SEK", NOR: "NOK", AUT: "EUR", IRL: "EUR", ARE: "AED", SGP: "SGD",
  MYS: "MYR", THA: "THB", VNM: "VND", PHL: "PHP", ISR: "ILS", ZAF: "ZAR", EGY: "EGP",
  NGA: "NGN", KEN: "KES", ARG: "ARS", CHL: "CLP", COL: "COP", PER: "PEN", RUS: "RUB",
  UKR: "UAH", IRN: "IRR", IRQ: "IQD", QAT: "QAR", KWT: "KWD", OMN: "OMR", JOR: "JOD",
  LBN: "LBP", SYR: "SYP", YEM: "YER", PAK: "PKR", BGD: "BDT", LKA: "LKR", KAZ: "KZT",
  UZB: "UZS", MNG: "MNT", COD: "CDF", ZMB: "ZMW", MAR: "MAD", DZA: "DZD", ETH: "ETB",
  GHA: "GHS", TZA: "TZS", AGO: "AOA", MOZ: "MZN", NAM: "NAD", ZWE: "ZWG", GIN: "GNF",
  MDG: "MGA", SEN: "XOF", CIV: "XOF", CMR: "XAF", SDN: "SDG", SSD: "SSP", SOM: "SOS",
  MLI: "XOF", BFA: "XOF", NER: "XOF", LBY: "LYD", TUN: "TND", BLR: "BYN", ROU: "RON",
  BGR: "BGN", GRC: "EUR", PRT: "EUR", DNK: "DKK", FIN: "EUR", CZE: "CZK", HUN: "HUF",
  SVK: "EUR", HRV: "EUR", SRB: "RSD", NZL: "NZD", PAN: "PAB", ECU: "USD", VEN: "VES",
  CUB: "CUP", NIC: "NIO", DOM: "DOP", CRI: "CRC", MMR: "MMK", KHM: "KHR", LAO: "LAK",
  PRK: "KPW", AFG: "AFN", HKG: "HKD",
  BHR: "BHD", BWA: "BWP", BOL: "BOB", PRY: "PYG", URY: "UYU",
  GEO: "GEL", ARM: "AMD", AZE: "AZN", NPL: "NPR", TCD: "XAF",
};

const CENTRAL_BANK_BY_ISO3: Readonly<Record<string, string>> = {
  USA: "Federal Reserve", CHN: "People's Bank of China (PBoC)", IND: "Reserve Bank of India (RBI)",
  DEU: "ECB / Deutsche Bundesbank", GBR: "Bank of England", FRA: "ECB / Banque de France",
  JPN: "Bank of Japan", ITA: "ECB / Banca d'Italia", CAN: "Bank of Canada",
  BRA: "Banco Central do Brasil", KOR: "Bank of Korea", AUS: "Reserve Bank of Australia",
  ESP: "ECB / Banco de Espana", MEX: "Banco de Mexico (Banxico)", IDN: "Bank Indonesia",
  NLD: "ECB / De Nederlandsche Bank", SAU: "Saudi Central Bank (SAMA)", TUR: "Central Bank of Turkey (CBRT)",
  CHE: "Swiss National Bank (SNB)", TWN: "Central Bank of China (Taiwan)", POL: "Narodowy Bank Polski",
  SGP: "Monetary Authority of Singapore (MAS)", ARE: "Central Bank of the UAE", ZAF: "South African Reserve Bank (SARB)",
  EGY: "Central Bank of Egypt", NGA: "Central Bank of Nigeria (CBN)", ARG: "Banco Central (BCRA)",
  CHL: "Banco Central de Chile", PER: "BCRP", RUS: "Bank of Russia", UKR: "National Bank of Ukraine",
  PAK: "State Bank of Pakistan", BGD: "Bangladesh Bank", LKA: "Central Bank of Sri Lanka",
  ETH: "National Bank of Ethiopia", KEN: "Central Bank of Kenya", GHA: "Bank of Ghana",
  HKG: "Hong Kong Monetary Authority (HKMA)",
  MYS: "Bank Negara Malaysia (BNM)", THA: "Bank of Thailand (BOT)",
  VNM: "State Bank of Vietnam (SBV)", PHL: "Bangko Sentral ng Pilipinas (BSP)",
  ISR: "Bank of Israel", COL: "Banco de la Republica",
  BEL: "ECB / National Bank of Belgium", SWE: "Sveriges Riksbank",
  NOR: "Norges Bank", AUT: "ECB / Oesterreichische Nationalbank",
  IRL: "ECB / Central Bank of Ireland", GRC: "ECB / Bank of Greece",
  PRT: "ECB / Banco de Portugal", DNK: "Danmarks Nationalbank",
  FIN: "ECB / Bank of Finland", CZE: "Czech National Bank (CNB)",
  HUN: "Magyar Nemzeti Bank (MNB)", ROU: "National Bank of Romania (BNR)",
  NZL: "Reserve Bank of New Zealand (RBNZ)", QAT: "Qatar Central Bank (QCB)",
  KWT: "Central Bank of Kuwait (CBK)", OMN: "Central Bank of Oman (CBO)",
  BHR: "Central Bank of Bahrain (CBB)", JOR: "Central Bank of Jordan (CBJ)",
  IRQ: "Central Bank of Iraq (CBI)", LBN: "Banque du Liban (BDL)",
  SYR: "Central Bank of Syria", YEM: "Central Bank of Yemen",
  IRN: "Central Bank of Iran (CBI)", KAZ: "National Bank of Kazakhstan",
  UZB: "Central Bank of Uzbekistan", MNG: "Bank of Mongolia",
  MMR: "Central Bank of Myanmar", KHM: "National Bank of Cambodia",
  LAO: "Bank of the Lao PDR", NPL: "Nepal Rastra Bank (NRB)",
  MAR: "Bank Al-Maghrib", DZA: "Bank of Algeria", TUN: "Central Bank of Tunisia",
  COD: "Banque Centrale du Congo", ZMB: "Bank of Zambia",
  TZA: "Bank of Tanzania", AGO: "Banco Nacional de Angola",
  MOZ: "Banco de Mocambique", NAM: "Bank of Namibia",
  BWA: "Bank of Botswana", SDN: "Central Bank of Sudan",
  LBY: "Central Bank of Libya", TCD: "BEAC (Bank of Central African States)",
  MLI: "BCEAO (West African Central Bank)", NER: "BCEAO (West African Central Bank)",
  VEN: "Banco Central de Venezuela (BCV)", ECU: "Banco Central del Ecuador",
  BOL: "Banco Central de Bolivia (BCB)", PRY: "Banco Central del Paraguay (BCP)",
  URY: "Banco Central del Uruguay (BCU)", PAN: "Superintendencia de Bancos de Panama",
  CRI: "Banco Central de Costa Rica", DOM: "Banco Central RD",
  CUB: "Banco Central de Cuba", BLR: "National Bank of Belarus",
  GEO: "National Bank of Georgia (NBG)", ARM: "Central Bank of Armenia (CBA)",
  AZE: "Central Bank of Azerbaijan (CBAR)",
};

const G10_FREE_FLOAT = new Set([
  "USA", "DEU", "FRA", "ITA", "ESP", "NLD", "BEL", "AUT", "IRL", "GRC", "PRT", "FIN", "SVK", "HRV",
  "GBR", "JPN", "CAN", "AUS", "CHE", "SWE", "NOR", "DNK", "NZL",
]);

const PARALLEL_STRESS = new Set(["ARG", "NGA", "EGY", "ETH", "LBN", "VEN", "ZWE", "SDN", "SYR", "IRN", "MMR", "YEM"]);
const CAPITAL_CONTROLS = new Set(["CHN", "IND", "BRA", "ZAF", "TUR", "PAK", "BGD", "LKA", "RUS", "UKR", "DZA", "TUN", "AGO", "GHA", "ZMB", "CUB", "BLR", "BOL"]);
const RESERVE_STRESS = new Set(["ARG", "EGY", "PAK", "LKA", "ETH", "LBN", "ZWE", "SDN", "VEN", "GHA", "ZMB", "YEM"]);
const WATCH_RESERVES = new Set(["TUR", "NGA", "BGD", "KEN", "TUN", "UKR", "MMR", "LAO", "MNG", "BOL", "TCD"]);

function profileFor(iso: string): MacroCountryProfile {
  const currency = CURRENCY_BY_ISO3[iso] ?? "USD";
  const centralBank = CENTRAL_BANK_BY_ISO3[iso] ?? `National Central Bank (${iso})`;
  if (PARALLEL_STRESS.has(iso)) {
    return {
      currency,
      centralBank,
      convertibility: "PARALLEL_MARKET_STRESS",
      repatriationDelayDays: "15-45+",
      reserveAlert: RESERVE_STRESS.has(iso) ? "RESERVE_STRESS" : "WATCH",
      fxVolatilityBps: 240,
    };
  }
  if (CAPITAL_CONTROLS.has(iso)) {
    return {
      currency,
      centralBank,
      convertibility: "CAPITAL_CONTROLS_OR_QUOTA",
      repatriationDelayDays: "3-14",
      reserveAlert: RESERVE_STRESS.has(iso) ? "RESERVE_STRESS" : WATCH_RESERVES.has(iso) ? "WATCH" : "ADEQUATE",
      fxVolatilityBps: 110,
    };
  }
  if (G10_FREE_FLOAT.has(iso)) {
    return {
      currency,
      centralBank,
      convertibility: "FREE_FLOAT_G10",
      repatriationDelayDays: "0-1",
      reserveAlert: "ADEQUATE",
      fxVolatilityBps: 35,
    };
  }
  return {
    currency,
    centralBank,
    convertibility: "MANAGED_FLOAT",
    repatriationDelayDays: "1-3",
    reserveAlert: WATCH_RESERVES.has(iso) ? "WATCH" : "ADEQUATE",
    fxVolatilityBps: 70,
  };
}

export function buildMacroFxPaidMatrix(input: {
  countryIso3: string;
  tier: "basic_focused" | "standard" | "complex_full";
  decision: string;
}) {
  const iso = input.countryIso3.toUpperCase();
  const profile = profileFor(iso);
  const upperDecision = String(input.decision || "CONTINUE").toUpperCase();
  const multiplier =
    upperDecision === "PAUSE"
      ? 0.0
      : upperDecision === "REDUCE_LIMIT" || profile.convertibility === "PARALLEL_MARKET_STRESS"
        ? 0.5
        : upperDecision === "REQUIRE_APPROVAL"
          ? 0.75
          : 1.0;

  const base = {
    country_iso3: iso,
    settlement_currency: profile.currency,
    fx_convertibility_tier: profile.convertibility,
    recommended_exposure_multiplier: multiplier,
  };

  if (input.tier === "basic_focused") {
    return base;
  }

  const standard = {
    ...base,
    central_bank_authority: profile.centralBank,
    fx_repatriation_delay_days: profile.repatriationDelayDays,
    import_cover_alert_tier: profile.reserveAlert,
    fx_volatility_30d_bps: profile.fxVolatilityBps,
  };

  if (input.tier === "standard") {
    return standard;
  }

  return {
    ...standard,
    settlement_checklist: [
      `Confirm ${profile.currency} FX liquidity and ${profile.centralBank} circular cutoff`,
      `Budget ${profile.repatriationDelayDays}d repatriation / LC settlement window (${profile.convertibility})`,
      `Apply ${multiplier}x treasury exposure cap under Risk Gate verdict ${upperDecision}`,
    ],
  };
}

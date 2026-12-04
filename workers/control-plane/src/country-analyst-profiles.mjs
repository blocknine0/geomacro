/**
 * Per-country structural risk profiles for Geomacro's 3 domain analysts
 * (Geopolitics, Macro/FX, Critical Minerals) covering all 195 ISO3 countries.
 * Zero copyrighted text; purely structural macroeconomic/supply-chain metadata.
 */
import { PHASE2H_COUNTRIES_195 } from "../../../scripts/lib/phase2h-country-originals-195.mjs";

const EUROZONE = new Set([
  "AUT","BEL","HRV","CYP","EST","FIN","FRA","DEU","GRC","IRL","ITA",
  "LVA","LTU","LUX","MLT","NLD","PRT","SVK","SVN","ESP"
]);
const GCC = new Set(["SAU","ARE","QAT","KWT","BHR","OMN"]);
const WEST_AFRICA_CFA = new Set(["BEN","BFA","CIV","GNB","MLI","NER","SEN","TGO"]);
const CENTRAL_AFRICA_CFA = new Set(["CMR","CAF","TCD","COG","GNQ","GAB"]);

const SPECIFIC = {
  USA: { gp: "Global sanctions issuer, North American trade & Indo-Pacific security anchor", fx: "G3_RESERVE (USD / Federal Reserve)", cm: "Downstream defense/EV demand + domestic lithium/REE reshoring" },
  CHN: { gp: "Taiwan Strait, South China Sea & US-EU tech/tariff decoupling", fx: "MANAGED_FLOAT (CNY / PBOC, capital account controls)", cm: "Dominant refiner (~70% across strategic minerals, ~91% REE separation) & export-control issuer" },
  IND: { gp: "Indo-Pacific maritime corridor, LAC border watch & dual-alignment trade", fx: "MANAGED_FLOAT (INR / RBI FX reserve buffer)", cm: "Downstream battery/EV importer expanding domestic lithium/REE processing" },
  RUS: { gp: "Active kinetic conflict, comprehensive G7 sanctions & energy rerouting", fx: "CONTROLLED_FX (RUB / CBR capital & FX surrender rules)", cm: "Sanctioned PGMs, nickel, titanium & enriched uranium supplier" },
  UKR: { gp: "Active territorial conflict, Black Sea grain/logistics corridor & aid dependency", fx: "MANAGED_FLOAT_WARTIME (UAH / NBU FX restrictions)", cm: "Titanium, graphite, lithium & war-disrupted industrial corridors" },
  TWN: { gp: "Taiwan Strait security flashpoint & global semiconductor chokepoint", fx: "MANAGED_FLOAT (TWD / CBC high FX reserves)", cm: "High-purity semiconductor chemicals & downstream magnet/wafer importer" },
  JPN: { gp: "East China Sea & Strait of Malacca energy/trade lane dependency", fx: "G3_RESERVE (JPY / BOJ yield-curve & FX intervention watch)", cm: "Downstream rare-earth/battery refiner diversifying away from single-source supply" },
  KOR: { gp: "Korean Peninsula deterrence & semiconductor/shipbuilding export exposure", fx: "FREE_FLOAT (KRW / BOK high-beta export currency)", cm: "Major battery-cathode & refined mineral processor (IRA-aligned)" },
  DEU: { gp: "EU eastern-flank security, energy transition & China trade-derisking", fx: "G3_RESERVE (EUR / ECB & Bundesbank)", cm: "Industrial auto/machinery consumer exposed to refined REE & lithium supply" },
  GBR: { gp: "North Atlantic/European security, sanctions enforcement & financial hub", fx: "G3_RESERVE (GBP / Bank of England)", cm: "LME pricing/clearing hub & downstream aerospace/clean-tech importer" },
  FRA: { gp: "EU strategic autonomy, Sahel/Mediterranean security & nuclear energy", fx: "G3_RESERVE (EUR / ECB & Banque de France)", cm: "Nuclear fuel-cycle & European battery-valley downstream demand" },
  ITA: { gp: "Central Mediterranean migration/energy corridor & EU fiscal watch", fx: "G3_RESERVE (EUR / ECB & Banca d'Italia)", cm: "Industrial manufacturing & Mediterranean port transit hub" },
  ESP: { gp: "Western Mediterranean/North Africa energy corridor & LatAm trade link", fx: "G3_RESERVE (EUR / ECB & Banco de Espana)", cm: "European copper/tungsten mining & Atlantic-Med port gateway" },
  NLD: { gp: "Rotterdam port chokepoint & semiconductor-equipment export controls", fx: "G3_RESERVE (EUR / ECB & De Nederlandsche Bank)", cm: "European strategic mineral/energy import & transit gateway" },
  POL: { gp: "NATO eastern-flank logistics hub & Ukraine border corridor", fx: "FREE_FLOAT (PLN / NBP independent monetary policy)", cm: "Major EU copper/silver producer (KGHM) & coking-coal hub" },
  TUR: { gp: "Black Sea Montreux Straits, Levant/Caucasus pivot & NATO-Russia balancing", fx: "EM_VOLATILE_FLOAT (TRY / CBRT high-rate disinflation path)", cm: "Boron, chromite, feldspar & Eurasia transit-corridor hub" },
  IRN: { gp: "Strait of Hormuz chokepoint, regional proxy escalation & secondary sanctions", fx: "DUAL_RATE_SANCTIONED (IRR / CBI severe FX illiquidity)", cm: "Sanctioned copper, zinc & petrochemical mineral feedstock" },
  ISR: { gp: "Multi-front regional conflict, Levant security & Red Sea shipping spillover", fx: "FREE_FLOAT (ILS / Bank of Israel FX intervention buffer)", cm: "Potash/bromine extraction & high-tech semiconductor R&D exposure" },
  SAU: { gp: "Red Sea/Hormuz maritime security, OPEC+ supply & regional diplomacy", fx: "USD_PEG (SAR / SAMA backed by sovereign reserves)", cm: "Vision 2030 upstream mining push & downstream processing JV hub" },
  ARE: { gp: "Hormuz/Red Sea logistics hub, sanctions-compliance & regional mediation", fx: "USD_PEG (AED / CBUAE backed by sovereign reserves)", cm: "Global metals/gold trading hub & aluminum/battery-materials investor" },
  QAT: { gp: "Persian Gulf LNG shipping corridor & regional diplomatic mediation", fx: "USD_PEG (QAR / QCB)", cm: "Energy-intensive aluminum smelting & industrial feedstock hub" },
  EGY: { gp: "Suez Canal transit revenue sensitivity & Gaza/Red Sea border spillover", fx: "MANAGED_FLOAT (EGP / CBE IMF-backed FX liberalization)", cm: "Gold/phosphate mining & Suez maritime chokepoint for mineral freight" },
  ZAF: { gp: "SADC regional logistics, port/rail bottlenecks & BRICS alignment", fx: "FREE_FLOAT (ZAR / SARB high-beta commodity currency)", cm: "Dominant PGMs (platinum/palladium), manganese, chrome & vanadium supplier" },
  NGA: { gp: "Gulf of Guinea maritime security, Sahel border & domestic security", fx: "MANAGED_FLOAT (NGN / CBN FX liquidity & fuel-subsidy reform)", cm: "Emerging lithium/tin artisanal mining & West African port corridor" },
  COD: { gp: "Eastern DRC conflict, Great Lakes border & mining-concession governance", fx: "MANAGED_FLOAT (CDF / BCC dollarized mining economy)", cm: "World's top cobalt (~70%+) & major copper supplier; export-quota & corridor risk" },
  ZMB: { gp: "Southern African power/rail corridor (Lobito/Tazara) & debt restructuring", fx: "FREE_FLOAT (ZMW / BoZ copper-linked FX volatility)", cm: "Major African copper & cobalt producer dependent on cross-border rail/power" },
  AUS: { gp: "AUKUS/Indo-Pacific security & critical-mineral ally diversification", fx: "FREE_FLOAT (AUD / RBA commodity-linked reserve currency)", cm: "World's top lithium (spodumene) & non-China rare-earth/iron-ore supplier" },
  CAN: { gp: "Arctic/North American defense & USMCA trade/tariff alignment", fx: "FREE_FLOAT (CAD / Bank of Canada commodity currency)", cm: "Nickel, potash, uranium, cobalt & North American critical-mineral hub" },
  MEX: { gp: "USMCA nearshoring, US tariff/border policy & cartel corridor risk", fx: "FREE_FLOAT (MXN / Banxico high-carry trade proxy)", cm: "Silver, copper, fluorite & North American EV/battery assembly corridor" },
  BRA: { gp: "Mercosur/BRICS trade diplomacy & Amazon/Atlantic agribusiness logistics", fx: "FREE_FLOAT (BRL / BCB fiscal-rate sensitivity)", cm: "Dominant niobium (~85%+), iron ore, bauxite & emerging rare-earth/lithium" },
  ARG: { gp: "South Atlantic/Mercosur trade & domestic fiscal/structural reform", fx: "CONTROLLED_FX (ARS / BCRA FX controls & parallel-rate spread)", cm: "Lithium Triangle (brine) & copper pipeline exposed to FX/repatriation rules" },
  CHL: { gp: "Andean/Pacific trade & mining-royalty/constitutional stability", fx: "FREE_FLOAT (CLP / BCCh copper-linked currency)", cm: "World's top copper & #2 lithium producer; water/permitting & state-JV risk" },
  PER: { gp: "Andean political turnover & mining-corridor social/roadblock protests", fx: "MANAGED_FLOAT (PEN / BCRP strong FX intervention buffer)", cm: "Major global copper, silver & zinc exporter sensitive to corridor blockades" },
  BOL: { gp: "Andean domestic political/fuel unrest & landlocked port access", fx: "USD_PEG_STRESSED (BOB / BCB depleted FX reserves)", cm: "Largest lithium brine resources; state-led YLB contracting & export risk" },
  IDN: { gp: "Malacca/Sunda/Lombok straits & non-aligned US-China balancing", fx: "MANAGED_FLOAT (IDR / Bank Indonesia rate-defense)", cm: "Dominant global nickel (mine & NPI/MHP refining) & tin supplier; export-ban policy" },
  MYS: { gp: "Strait of Malacca security & semiconductor/OSAT neutral hub", fx: "MANAGED_FLOAT (MYR / BNM trade-surplus anchor)", cm: "Key non-China rare-earth separation (Lynas) & tin/semiconductor hub" },
  SGP: { gp: "Strait of Malacca chokepoint & global trade/sanctions compliance hub", fx: "BBC_NEER_BAND (SGD / MAS exchange-rate centered policy)", cm: "Major metals/energy/LNG trading, bunkering & container transshipment hub" },
  VNM: { gp: "South China Sea maritime claims & China+1 manufacturing shift", fx: "MANAGED_FLOAT (VND / SBV narrow USD trading band)", cm: "Large rare-earth reserves, bauxite & electronics/magnet assembly hub" },
  MMR: { gp: "Internal civil conflict, border-trade collapse & sanctions", fx: "CONTROLLED_FX (MMK / CBM severe FX & banking disruption)", cm: "Critical heavy rare-earth (dysprosium/terbium) & tin feedstock supplier to China" },
  PAK: { gp: "South Asian border tension, CPEC corridor & IMF program continuity", fx: "MANAGED_FLOAT (PKR / SBP tight FX reserve coverage)", cm: "Copper-gold (Reko Diq) development & port/energy import vulnerability" },
  BGD: { gp: "Bay of Bengal transit, domestic political transition & RMG export corridor", fx: "MANAGED_FLOAT (BDT / Bangladesh Bank reserve-rebuilding)", cm: "Downstream industrial/power fuel importer; mineral-sand & port-congestion watch" },
  KAZ: { gp: "Russia-China-EU Middle Corridor transit & sanctions-evasion scrutiny", fx: "FREE_FLOAT (KZT / NBK oil/ruble spillover)", cm: "World's #1 uranium producer plus chrome, copper & rare-metal reserves" },
  MNG: { gp: "Russia-China landlocked corridor & sovereign mining-tax policy", fx: "MANAGED_FLOAT (MNT / Mongolbank coal/copper FX cycle)", cm: "Copper (Oyu Tolgoi), coking coal & emerging rare-earth supplier" },
  NOR: { gp: "Arctic/North Sea energy security & NATO northern-flank watch", fx: "FREE_FLOAT (NOK / Norges Bank energy-linked currency)", cm: "European aluminum/silicon/titanium processing & subsea mineral watch" },
  CHE: { gp: "Neutral sanctions-alignment & global commodity-trading hub", fx: "G3_ADJACENT_SAFE_HAVEN (CHF / SNB)", cm: "Global metals/gold refining & commodity trade-finance headquarters" },
  IRQ: { gp: "Regional militia/Hormuz spillover & federal-KRG oil-export dispute", fx: "USD_PEG (IQD / CBI oil-backed, parallel-cash watch)", cm: "Hydrocarbon-dominated economy; downstream industrial mineral importer" },
  OMN: { gp: "Strait of Hormuz southern littoral & neutral regional mediation", fx: "USD_PEG (OMR / CBO)", cm: "Chromite/copper mining & Salalah/Sohar transshipment hub" }
};

export function getCountryAnalystProfile(iso3) {
  const code = String(iso3 ?? "").trim().toUpperCase();
  const base = PHASE2H_COUNTRIES_195.find(c => c.iso3 === code);
  const countryName = base?.name ?? code;
  if (SPECIFIC[code]) {
    return { iso3: code, name: countryName, ...SPECIFIC[code], profile_precision: "COUNTRY_SPECIFIC" };
  }
  if (EUROZONE.has(code)) {
    return {
      iso3: code, name: countryName, profile_precision: "CURRENCY_UNION_REGIONAL",
      gp: `${countryName} EU/Eurozone regulatory alignment, sanctions enforcement & regional border watch`,
      fx: "G3_RESERVE (EUR / ECB monetary union)",
      cm: `${countryName} EU Critical Raw Materials Act downstream industrial & import exposure`
    };
  }
  if (GCC.has(code)) {
    return {
      iso3: code, name: countryName, profile_precision: "CURRENCY_UNION_REGIONAL",
      gp: `${countryName} Gulf/Hormuz maritime security & regional diplomatic exposure`,
      fx: "USD_PEG (GCC sovereign-reserve backed peg)",
      cm: `${countryName} industrial metals smelting & sovereign mineral-supply investment`
    };
  }
  if (WEST_AFRICA_CFA.has(code) || CENTRAL_AFRICA_CFA.has(code)) {
    return {
      iso3: code, name: countryName, profile_precision: "CURRENCY_UNION_REGIONAL",
      gp: `${countryName} regional security, cross-border corridor & governance watch`,
      fx: WEST_AFRICA_CFA.has(code) ? "EUR_PEG (XOF / BCEAO)" : "EUR_PEG (XAF / BEAC)",
      cm: `${countryName} upstream mining/export-corridor & port-logistics sensitivity`
    };
  }
  return {
    iso3: code, name: countryName, profile_precision: "COUNTRY_BASELINE",
    gp: `${countryName} sovereign policy, border/maritime transit & sanctions-compliance exposure`,
    fx: `${countryName} local FX liquidity, sovereign rate/IMF & external-balance sensitivity`,
    cm: `${countryName} upstream mineral/commodity export or downstream supply-chain dependency`
  };
}

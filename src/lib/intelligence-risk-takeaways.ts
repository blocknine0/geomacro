import type {StatelessCategory,StatelessIntelligenceSignal} from "./stateless-intelligence-model";

type CountryProfile = { fx: string; corridor: string; label: string };

const ISO3_PROFILES: Record<string, CountryProfile> = {
  USA: { fx: "DXY and US Treasury yields", corridor: "North American and transatlantic trade", label: "United States" },
  GBR: { fx: "GBP/USD and UK gilt yields", corridor: "North Sea and UK-EU customs corridor", label: "United Kingdom" },
  JPN: { fx: "USD/JPY and JGB 10Y yields", corridor: "East Asian maritime and tech supply", label: "Japan" },
  CHN: { fx: "USD/CNH and CGB yields", corridor: "South China Sea and manufacturing exports", label: "China" },
  IND: { fx: "USD/INR and IGB 10Y yields", corridor: "Indian Ocean and Arabian Sea shipping", label: "India" },
  DEU: { fx: "EUR/USD and Bund spreads", corridor: "Rhine industrial and EU rail-port corridor", label: "Germany" },
  FRA: { fx: "EUR/USD and OAT-Bund spreads", corridor: "Western European trade and energy grid", label: "France" },
  ITA: { fx: "EUR/USD and BTP-Bund spreads", corridor: "Central Mediterranean shipping lanes", label: "Italy" },
  ESP: { fx: "EUR/USD and Bono spreads", corridor: "Iberian and Western Mediterranean ports", label: "Spain" },
  NLD: { fx: "EUR/USD and Dutch TTF gas", corridor: "Rotterdam port and North Sea corridor", label: "Netherlands" },
  POL: { fx: "EUR/PLN and Polish sovereign yields", corridor: "Baltic and Central-Eastern EU land corridor", label: "Poland" },
  HUN: { fx: "EUR/HUF and Hungarian bond yields", corridor: "Danube and Central European transit", label: "Hungary" },
  CZE: { fx: "EUR/CZK and Czech sovereign yields", corridor: "Central European industrial supply chain", label: "Czechia" },
  ROU: { fx: "EUR/RON and Romanian sovereign spreads", corridor: "Black Sea Constanta port and Danube corridor", label: "Romania" },
  SRB: { fx: "EUR/RSD and Balkan sovereign spreads", corridor: "Danube river and Western Balkan rail-transit", label: "Serbia" },
  UKR: { fx: "USD/UAH and sovereign restructuring debt", corridor: "Black Sea grain and Danube export corridor", label: "Ukraine" },
  RUS: { fx: "USD/RUB and Urals crude discount", corridor: "Baltic, Black Sea and Arctic energy routing", label: "Russia" },
  TUR: { fx: "USD/TRY and Turkish 5Y CDS", corridor: "Bosphorus Straits and Turkey-EU trade", label: "Turkey" },
  GRC: { fx: "EUR/USD and Greek sovereign spreads", corridor: "Eastern Mediterranean and Piraeus shipping", label: "Greece" },
  NOR: { fx: "EUR/NOK and Brent/TTF gas", corridor: "North Sea energy and Nordic maritime lanes", label: "Norway" },
  SWE: { fx: "EUR/SEK and Swedish sovereign yields", corridor: "Baltic Sea industrial and freight corridor", label: "Sweden" },
  CHE: { fx: "USD/CHF and Swiss franc safe-haven flows", corridor: "Alpine finance and EU trade settlement", label: "Switzerland" },
  CAN: { fx: "USD/CAD and Canadian energy spreads", corridor: "North American energy and St. Lawrence ports", label: "Canada" },
  MEX: { fx: "USD/MXN and Mexican sovereign yields", corridor: "USMCA cross-border manufacturing corridor", label: "Mexico" },
  BRA: { fx: "USD/BRL and DI rate futures", corridor: "South Atlantic agri and iron-ore exports", label: "Brazil" },
  ARG: { fx: "USD/ARS and Argentine sovereign spreads", corridor: "Parana River grain and lithium corridor", label: "Argentina" },
  CHL: { fx: "USD/CLP and LME copper", corridor: "Andean copper and lithium export ports", label: "Chile" },
  PER: { fx: "USD/PEN and copper/zinc benchmarks", corridor: "Pacific Andean mineral export terminals", label: "Peru" },
  COL: { fx: "USD/COP and Brent crude", corridor: "Caribbean and Pacific energy-commodity ports", label: "Colombia" },
  AUS: { fx: "AUD/USD and Australian 10Y yields", corridor: "Indo-Pacific LNG, iron-ore and lithium routes", label: "Australia" },
  NZL: { fx: "NZD/USD and RBNZ rate pricing", corridor: "South Pacific agricultural and freight lanes", label: "New Zealand" },
  KOR: { fx: "USD/KRW and Korean sovereign yields", corridor: "East Asian semiconductor and shipyard routes", label: "South Korea" },
  TWN: { fx: "USD/TWD and semiconductor equity flows", corridor: "Taiwan Strait shipping and wafer supply", label: "Taiwan" },
  SGP: { fx: "USD/SGD and Singapore bunker/freight rates", corridor: "Malacca Strait global transshipment hub", label: "Singapore" },
  IDN: { fx: "USD/IDR and Indonesian bond yields", corridor: "Malacca-Java Sea nickel and coal shipping", label: "Indonesia" },
  MYS: { fx: "USD/MYR and palm/semiconductor exports", corridor: "Strait of Malacca electronics corridor", label: "Malaysia" },
  VNM: { fx: "USD/VND and FDI manufacturing flows", corridor: "South China Sea electronics supply chain", label: "Vietnam" },
  THA: { fx: "USD/THB and Thai sovereign yields", corridor: "Gulf of Thailand auto and ASEAN trade", label: "Thailand" },
  PHL: { fx: "USD/PHP and Philippine bond yields", corridor: "Luzon Strait and South China Sea lanes", label: "Philippines" },
  SAU: { fx: "SAR peg liquidity and Brent crude", corridor: "Red Sea and Persian Gulf energy exports", label: "Saudi Arabia" },
  ARE: { fx: "AED peg liquidity and Murban crude", corridor: "Strait of Hormuz and Jebel Ali trade hub", label: "UAE" },
  ISR: { fx: "USD/ILS and Israeli sovereign CDS", corridor: "Eastern Mediterranean ports and tech trade", label: "Israel" },
  EGY: { fx: "USD/EGP and Egyptian sovereign spreads", corridor: "Suez Canal and Red Sea transit corridor", label: "Egypt" },
  IRN: { fx: "Brent crude war-risk and regional FX", corridor: "Strait of Hormuz maritime chokepoint", label: "Iran" },
  ZAF: { fx: "USD/ZAR and South African bond yields", corridor: "Cape of Good Hope diversion and mineral ports", label: "South Africa" },
  NGA: { fx: "USD/NGN and Bonny Light crude", corridor: "Gulf of Guinea energy and West African ports", label: "Nigeria" },
  KEN: { fx: "USD/KES and East African Eurobonds", corridor: "Mombasa port and Red Sea-Indian Ocean trade", label: "Kenya" },
  PAK: { fx: "USD/PKR and Pakistani Eurobonds", corridor: "Arabian Sea Gwadar-Karachi trade corridor", label: "Pakistan" },
  BGD: { fx: "USD/BDT and trade-finance LC spreads", corridor: "Bay of Bengal Chittagong apparel-freight hub", label: "Bangladesh" },
  KAZ: { fx: "USD/KZT and Caspian crude/uranium", corridor: "Middle Corridor Trans-Caspian rail-port link", label: "Kazakhstan" },
  COD: { fx: "CDF liquidity and copper/cobalt benchmarks", corridor: "Central African Copperbelt export routes", label: "DR Congo" },
  ZMB: { fx: "USD/ZMW and LME copper", corridor: "Southern African Copperbelt rail-port corridor", label: "Zambia" },
};

const NAME_TO_ISO3: Record<string, string> = {
  "united states": "USA", "us": "USA", "united kingdom": "GBR", "uk": "GBR",
  "japan": "JPN", "china": "CHN", "india": "IND", "germany": "DEU", "france": "FRA",
  "italy": "ITA", "spain": "ESP", "netherlands": "NLD", "poland": "POL", "hungary": "HUN",
  "czechia": "CZE", "czech republic": "CZE", "romania": "ROU", "serbia": "SRB",
  "ukraine": "UKR", "russia": "RUS", "turkey": "TUR", "turkiye": "TUR", "greece": "GRC",
  "norway": "NOR", "sweden": "SWE", "switzerland": "CHE", "canada": "CAN", "mexico": "MEX",
  "brazil": "BRA", "argentina": "ARG", "chile": "CHL", "peru": "PER", "colombia": "COL",
  "australia": "AUS", "new zealand": "NZL", "south korea": "KOR", "korea": "KOR",
  "taiwan": "TWN", "singapore": "SGP", "indonesia": "IDN", "malaysia": "MYS",
  "vietnam": "VNM", "thailand": "THA", "philippines": "PHL", "saudi arabia": "SAU",
  "uae": "ARE", "united arab emirates": "ARE", "israel": "ISR", "egypt": "EGY",
  "iran": "IRN", "south africa": "ZAF", "nigeria": "NGA", "kenya": "KEN",
  "pakistan": "PAK", "bangladesh": "BGD", "kazakhstan": "KAZ", "congo": "COD", "zambia": "ZMB",
};

const BOILERPLATE_RE = /^WHY IT MATTERS|^Risk mechanism:.*Downstream effects:|→\s*Downstream effect:|Price impact channel:|routing, transit continuity and insurance costs|Priority assets:|Changes in access, counterparties|Counterparty access, transit reliability|Track implementation, affected jurisdictions|Compare the published period|Verify material, supply-chain stage/iu;

function detectMineral(text: string): string | null {
  if (/\bcopper\b/u.test(text)) return "copper concentrate and COMEX/LME cathode";
  if (/\blithium\b/u.test(text)) return "battery-grade lithium carbonate and spodumene";
  if (/\bnickel\b/u.test(text)) return "LME nickel and battery-grade Class 1 sulfate";
  if (/\bcobalt\b/u.test(text)) return "cobalt metal and hydroxide intermediates";
  if (/\bgraphite\b/u.test(text)) return "spherical graphite and anode material";
  if (/\bgallium\b|\bgermanium\b/u.test(text)) return "gallium and germanium semiconductor feedstocks";
  if (/\bantimony\b|\btungsten\b/u.test(text)) return "antimony and tungsten defense-alloy inputs";
  if (/\buranium\b/u.test(text)) return "uranium U3O8 and nuclear fuel conversion";
  if (/\bmanganese\b|\btin\b/u.test(text)) return "high-purity manganese and tin solder inputs";
  if (/rare earth|neodymium|praseodymium|dysprosium|ndpr/u.test(text)) return "NdPr oxide and permanent-magnet supply chains";
  if (/bauxite|alumina|aluminu?m/u.test(text)) return "bauxite, alumina and LME aluminum";
  return null;
}

/** Source-neutral educational pathways; these do not score or verify events. */
export function intelligenceRiskTakeaways(category:StatelessCategory,signal?:StatelessIntelligenceSignal){
  const concrete=signal?.why_it_matters?.match(/^Risk: (.+?) Effect: (.+?) Price channel to monitor: (.+?) Action Posture: (CONTINUE|REDUCE_LIMIT|REQUIRE_APPROVAL|PAUSE);/u);
  const extractedPosture=signal?.why_it_matters?.match(/Action Posture:\s*(CONTINUE|REDUCE_LIMIT|REQUIRE_APPROVAL|PAUSE)/iu)?.[1]?.toUpperCase() as "CONTINUE"|"REDUCE_LIMIT"|"REQUIRE_APPROVAL"|"PAUSE"|undefined;
  const concretePosture=concrete?.[4] ?? extractedPosture;
  const isConcreteBoilerplate=Boolean(concrete && BOILERPLATE_RE.test(concrete[2]));
  if(concrete && !isConcreteBoilerplate){
    const iso = signal?.country_iso3 && /^[A-Z]{3}$/u.test(signal.country_iso3) ? signal.country_iso3 : "regional";
    const relevance = category === "macro"
      ? `${iso} policy rates, sovereign curve & FX liquidity.`
      : category === "rare_earth"
        ? `${iso} critical-mineral exports, processing & OEM supply.`
        : `${iso} sovereign exposure, trade finance & corridor transit.`;
    return {mechanism:concrete[1],effect:concrete[2],market:concrete[3],posture:concrete[4],relevance};
  }
  if(signal){
    const headline=signal.title.replace(/^Geomacro finds\s+/iu,"").trim();
    const rawGeo=(signal.geography??"").trim();
    const iso3 = signal.country_iso3 && /^[A-Z]{3}$/u.test(signal.country_iso3)
      ? signal.country_iso3
      : /^[A-Z]{3}$/u.test(rawGeo)
        ? rawGeo
        : (NAME_TO_ISO3[rawGeo.toLocaleLowerCase()] ?? "");
    const profile = iso3 ? ISO3_PROFILES[iso3] : undefined;
    const placeLabel = profile?.label ?? (rawGeo || iso3 || "the target jurisdiction");
    const fxPair = profile?.fx ?? (iso3 ? `${iso3} FX pair and sovereign spreads` : "local FX and sovereign spreads");
    const corridor = profile?.corridor ?? (iso3 ? `${iso3} regional trade and transit links` : "regional trade corridors");
    const topic=(signal.topic || category).trim();
    const subject=rawGeo ? `${topic}, ${rawGeo}` : topic;
    const text=(headline+" "+topic+" "+(signal.what_changed??"")).toLocaleLowerCase();
    const posture=concretePosture ?? (signal.status==="osint_feed_observed_unverified"?"REQUIRE_APPROVAL":"CONTINUE");

    let market: string;
    let relevance: string;
    let synthesizedEffect: string;

    if(category==="macro"){
      const isRates=/rate|central bank|mpc|fed|ecb|boj|rbi|monetary|hike|cut|yield|liquidity/u.test(text);
      const isInflation=/inflation|cpi|ppi|price|wage|cost/u.test(text);
      if(isRates){
        market=`${fxPair}; ${iso3 || placeLabel} 2Y/10Y OIS and rate expectations`;
        synthesizedEffect=`Monetary or rate signaling in ${placeLabel} (${topic}) shifts borrowing-cost expectations and cross-currency funding spreads around ${fxPair}. Run the Paid Risk Gate for the calibrated ${iso3 || placeLabel} 0-100 stress score and Ed25519-signed FX gate posture`;
      }else if(isInflation){
        market=`${fxPair}; inflation breakevens and short-end rates`;
        synthesizedEffect=`Inflation pressure in ${placeLabel} (${topic}) alters real-yield differentials and central-bank tightening odds on ${fxPair}. Run the Paid Risk Gate for the calibrated ${iso3 || placeLabel} macro score and signed rate-risk posture`;
      }else{
        market=`${fxPair}; ${corridor} macro demand`;
        synthesizedEffect=`Macro activity shift in ${placeLabel} (${topic}) updates growth momentum, fiscal headroom, and ${fxPair} credit spreads. Run the Paid Risk Gate for the signed ${iso3 || placeLabel} 0-100 risk score before sizing treasury exposure`;
      }
      relevance=`${iso3 || placeLabel} rates, ${profile ? profile.fx.split(" and ")[0] : "FX"} liquidity & sovereign yield pricing.`;
    }else if(category==="rare_earth"){
      const mineral=detectMineral(text);
      const isTrade=/export|ban|quota|tariff|customs|license|sanction/u.test(text);
      const isProcessing=/refin|process|smelt|plant|facility|capacity|magnet/u.test(text);
      const mineralLabel=mineral ?? "critical-mineral feedstocks and refining charges";
      market=mineral ? `${mineral} (${iso3 || placeLabel} supply)` : `${mineralLabel}; ${corridor}`;
      const stage=isTrade?"export licensing and customs clearance":isProcessing?"downstream refining and processing capacity":"upstream extraction and project timelines";
      synthesizedEffect=`${placeLabel} ${topic} shift impacts ${stage} for ${mineralLabel} along ${corridor}. Run the Paid Risk Gate for the signed ${iso3 || placeLabel} concentration risk score and OEM supply-chain gate posture`;
      relevance=`${iso3 || placeLabel} ${mineral ? mineral.split(" ")[0] : "mineral"} exports, refining bottlenecks & OEM supply.`;
    }else{
      const topicText=(headline+" "+topic).toLocaleLowerCase();
      const isSanctions=/sanction|tariff|export control|customs|embargo|blacklist|compliance/u.test(topicText);
      const isEnergy=/oil|gas|lng|pipeline|energy|opec|refinery|power/u.test(topicText);
      const isMaritime=/maritime|shipping|tanker|vessel|portwatch|strait|canal|red sea|bosphorus|malacca|freight/u.test(topicText);
      if(isSanctions){
        market=`${fxPair}; trade-finance LCs & tariff-exposed ${corridor}`;
        synthesizedEffect=`Compliance, tariff, or sanctions shift in ${placeLabel} (${topic}) impacts letter-of-credit clearance and counterparty screening across ${corridor}. Run the Paid Risk Gate for the signed ${iso3 || placeLabel} gate posture before releasing settlement`;
      }else if(isEnergy){
        market=`Brent/TTF energy benchmarks, ${fxPair} & ${corridor}`;
        synthesizedEffect=`Energy-security or supply-route shift in ${placeLabel} (${topic}) can tighten fuel balances and industrial margins across ${corridor}. Run the Paid Risk Gate for the calibrated ${iso3 || placeLabel} 0-100 score and signed gate decision`;
      }else if(isMaritime){
        market=`Container/tanker freight rates, marine war-risk & ${corridor}`;
        synthesizedEffect=`Maritime or transit shift around ${placeLabel} (${topic}) affects war-risk insurance premia and rerouting lead times on ${corridor}. Run the Paid Risk Gate for the signed ${iso3 || placeLabel} corridor score and CONTINUE/REQUIRE_APPROVAL/PAUSE gate`;
      }else{
        market=`${fxPair}; ${corridor}`;
        synthesizedEffect=`Policy or diplomatic shift in ${placeLabel} (${topic}) reshapes bilateral trade access and sovereign risk premia across ${corridor} and ${fxPair}. Run the Paid Risk Gate for the Ed25519-signed ${iso3 || placeLabel} 0-100 risk score and action posture`;
      }
      relevance=`${iso3 || placeLabel} sovereign risk, ${corridor} & cross-border settlement.`;
    }

    const rawEffect=(signal.why_it_matters??"").trim();
    const hasCustomEffect=!concrete && rawEffect.length>25 && !BOILERPLATE_RE.test(rawEffect);
    const effect=hasCustomEffect ? rawEffect : synthesizedEffect;

    const cleanMechanism=concrete && !isConcreteBoilerplate ? concrete[1] : `${subject} · ${placeLabel} ${category === "rare_earth" ? "mineral supply" : category === "macro" ? "macro signal" : "risk watchpoint"}`;
    return {mechanism:cleanMechanism,effect,market,posture,relevance};
  }
  switch(category){
    case "geopolitics":return {
      mechanism:"Policy, security or diplomatic change can alter access, settlement or operating assumptions.",
      effect:"Track implementation, affected jurisdictions and whether cross-border operations are directly exposed.",
      market:"FX exposure · freight and energy commodities · regional trade corridors",
      posture:"CONTINUE",
      relevance:"Sovereign exposure, trade finance & regional transit corridors.",
    };
    case "macro":return {
      mechanism:"Economic releases and policy decisions can shift rate, liquidity and external-balance expectations.",
      effect:"Compare the published period and figures with prior data, then check market pricing before inferring a move.",
      market:"FX and rates · energy and metals · funding corridors",
      posture:"CONTINUE",
      relevance:"Policy rates, FX liquidity & sovereign yield pricing.",
    };
    case "rare_earth":return {
      mechanism:"Trade rules, processing capacity or project milestones can change strategic-input exposure.",
      effect:"Verify material, supply-chain stage and operating status before treating a plan as available supply.",
      market:"Critical-mineral inputs · battery and technology supply chains · trade corridors",
      posture:"CONTINUE",
      relevance:"Critical-mineral exports, refining bottlenecks & OEM supply.",
    };
  }
}

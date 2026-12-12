export type CatalystCategory = "geopolitics" | "macro" | "rare_earth";

export type ForwardCatalyst = {
  id: string;
  start_date: string;
  end_date: string;
  title: string;
  type: "Summit" | "Central Bank" | "Deadline" | "Policy" | "Energy";
  category: CatalystCategory;
  region: string;
  summary: string;
  source_name: string;
  source_url: string;
  attention_index: number;
};

const OFFICIAL_CATALYSTS: readonly ForwardCatalyst[] = [
  {
    id: "g20-us-2026",
    start_date: "2026-12-14",
    end_date: "2026-12-15",
    title: "G20 Leaders' Summit (US Presidency)",
    type: "Summit",
    category: "geopolitics",
    region: "Global",
    summary: "Leader-level communique on trade tariffs, sanctions coordination, and critical supply chains.",
    source_name: "US Department of State",
    source_url: "https://www.state.gov/",
    attention_index: 64,
  },
  {
    id: "fomc-dec-2026",
    start_date: "2026-12-15",
    end_date: "2026-12-16",
    title: "Federal Reserve FOMC Rate Decision & SEP",
    type: "Central Bank",
    category: "macro",
    region: "United States / Global FX",
    summary: "Policy rate decision and Summary of Economic Projections driving USD liquidity and EM FX corridors.",
    source_name: "Federal Reserve",
    source_url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    attention_index: 82,
  },
  {
    id: "eu-council-dec-2026",
    start_date: "2026-12-17",
    end_date: "2026-12-18",
    title: "European Council December Summit",
    type: "Summit",
    category: "geopolitics",
    region: "Europe",
    summary: "EU leaders decide on Ukraine financing, Russia sanctions renewal, and defense procurement.",
    source_name: "European Council",
    source_url: "https://www.consilium.europa.eu/en/meetings/european-council/",
    attention_index: 68,
  },
  {
    id: "unifil-mandate-2026",
    start_date: "2026-12-31",
    end_date: "2026-12-31",
    title: "UNIFIL Mandate Expiration in Southern Lebanon",
    type: "Deadline",
    category: "geopolitics",
    region: "Middle East",
    summary: "Scheduled end of Security Council peacekeeping mandate along the Israel-Lebanon Blue Line.",
    source_name: "United Nations UNIFIL",
    source_url: "https://unifil.unmissions.org/",
    attention_index: 74,
  },
  {
    id: "unsc-rotation-2027",
    start_date: "2027-01-01",
    end_date: "2027-01-01",
    title: "New Elected Members Join UN Security Council",
    type: "Policy",
    category: "geopolitics",
    region: "Global",
    summary: "Annual rotation of five elected UNSC seats shifting voting arithmetic on sanctions and mandates.",
    source_name: "United Nations Security Council",
    source_url: "https://main.un.org/securitycouncil/",
    attention_index: 42,
  },
  {
    id: "eu-cbam-ira-feoc-2027",
    start_date: "2027-01-01",
    end_date: "2027-01-01",
    title: "2027 Critical Minerals & CBAM Compliance Window",
    type: "Deadline",
    category: "rare_earth",
    region: "EU / United States",
    summary: "Annual origin-traceability threshold step-up for battery minerals, aluminum, and steel imports.",
    source_name: "European Commission / US Treasury",
    source_url: "https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism_en",
    attention_index: 71,
  },
  {
    id: "fomc-jan-2027",
    start_date: "2027-01-26",
    end_date: "2027-01-27",
    title: "Federal Reserve FOMC Policy Meeting",
    type: "Central Bank",
    category: "macro",
    region: "United States / Global FX",
    summary: "First 2027 FOMC rate decision setting Q1 dollar funding and cross-border risk appetite.",
    source_name: "Federal Reserve",
    source_url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    attention_index: 76,
  },
  {
    id: "munich-security-2027",
    start_date: "2027-02-12",
    end_date: "2027-02-14",
    title: "Munich Security Conference 2027",
    type: "Summit",
    category: "geopolitics",
    region: "Europe / Transatlantic",
    summary: "Defense, maritime security, and export-control alignment among NATO and Indo-Pacific partners.",
    source_name: "Munich Security Conference",
    source_url: "https://securityconference.org/en/",
    attention_index: 61,
  },
  {
    id: "china-two-sessions-2027",
    start_date: "2027-03-04",
    end_date: "2027-03-11",
    title: "China NPC & CPPCC Two Sessions",
    type: "Policy",
    category: "rare_earth",
    region: "East Asia",
    summary: "Annual GDP target, fiscal stimulus, and rare-earth / dual-use export quota policy signals.",
    source_name: "State Council Information Office",
    source_url: "https://english.www.gov.cn/",
    attention_index: 79,
  },
];

export function listForwardCatalysts(options?: {
  days?: 30 | 60 | 90;
  category?: CatalystCategory | "all";
  now?: Date;
}) {
  const days = options?.days ?? 30;
  const now = options?.now ?? new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const endMs = now.getTime() + days * 24 * 60 * 60 * 1000;
  const endIso = new Date(endMs).toISOString().slice(0, 10);

  return OFFICIAL_CATALYSTS.filter((item) => {
    if (options?.category && options.category !== "all" && item.category !== options.category) {
      return false;
    }
    return item.end_date >= todayIso && item.start_date <= endIso;
  });
}

function csvCell(value: string | number) {
  const s = String(value).replaceAll('"', '""');
  return `"${s}"`;
}

export function forwardCatalystsToCsv(items: readonly ForwardCatalyst[]) {
  const header = ["id", "start_date", "end_date", "title", "type", "category", "region", "attention_index", "source_name", "source_url"];
  const rows = items.map((c) =>
    [c.id, c.start_date, c.end_date, c.title, c.type, c.category, c.region, c.attention_index, c.source_name, c.source_url]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

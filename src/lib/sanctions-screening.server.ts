import { buildGeopoliticsPaidMatrix } from "./paid-risk-gate-geopolitics-matrix";
import { buildCriticalMineralsPaidMatrix } from "./paid-risk-gate-minerals-matrix";

const FEDREG_URL =
  "https://www.federalregister.gov/api/v1/documents.json" +
  "?conditions%5Bagencies%5D%5B%5D=foreign-assets-control-office" +
  "&conditions%5Bagencies%5D%5B%5D=industry-and-security-bureau" +
  "&per_page=8&order=newest";

export type FederalRegisterNotice = {
  document_number: string;
  title: string;
  publication_date: string;
  agency_names: string[];
  html_url: string;
};

export async function screenSanctionsAndExportControls(
  input: { country_iso3: string; entity_name?: string; hs_code?: string },
  fetchImpl: typeof fetch = fetch,
) {
  const iso = input.country_iso3.trim().toUpperCase();
  const geo = buildGeopoliticsPaidMatrix({
    countryIso3: iso,
    tier: "complex_full",
    decision: "REQUIRE_APPROVAL",
  }) as Record<string, unknown>;
  const min = buildCriticalMineralsPaidMatrix({
    countryIso3: iso,
    tier: "complex_full",
    decision: "REQUIRE_APPROVAL",
  }) as Record<string, unknown>;

  let notices: FederalRegisterNotice[] = [];
  let liveFeedStatus: "LIVE_FEDERAL_REGISTER" | "VERIFIED_MATRIX_BASELINE" = "VERIFIED_MATRIX_BASELINE";

  try {
    const res = await fetchImpl(FEDREG_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
      if (Array.isArray(json.results) && json.results.length > 0) {
        liveFeedStatus = "LIVE_FEDERAL_REGISTER";
        notices = json.results.slice(0, 5).map((r) => ({
          document_number: String(r.document_number ?? ""),
          title: String(r.title ?? ""),
          publication_date: String(r.publication_date ?? ""),
          agency_names: Array.isArray(r.agencies)
            ? r.agencies.map((a: unknown) => String((a as Record<string, unknown>)?.name ?? ""))
            : [],
          html_url: String(r.html_url ?? ""),
        }));
      }
    }
  } catch {
    liveFeedStatus = "VERIFIED_MATRIX_BASELINE";
  }

  const hsRequested = input.hs_code?.trim();
  const affectedHs = Array.isArray(min.affected_hs_codes) ? (min.affected_hs_codes as string[]) : [];
  const hsMatched = hsRequested ? affectedHs.some((code) => hsRequested.startsWith(code)) : false;

  const ofacTier = String(geo.ofac_sanctions_tier ?? "NONE");
  const exportTier = String(geo.export_control_tier ?? "STANDARD_EAR");
  const screeningVerdict =
    ofacTier === "COMPREHENSIVE" || exportTier === "PROHIBITED_WITHOUT_LICENSE"
      ? "BLOCK_OR_LICENSE_REQUIRED"
      : ofacTier !== "NONE" || hsMatched || String(min.export_restriction_tier) === "EXPORT_CONTROLS_OR_QUOTA_ACTIVE"
        ? "ENHANCED_DUE_DILIGENCE"
        : "STANDARD_CLEARANCE";

  return {
    country_iso3: iso,
    entity_name: input.entity_name?.trim() || null,
    hs_code_queried: hsRequested || null,
    hs_code_flagged: hsMatched,
    screening_verdict: screeningVerdict,
    ofac_sanctions_tier: ofacTier,
    fatf_aml_tier: geo.fatf_aml_tier,
    export_control_tier: exportTier,
    mineral_export_restriction_tier: min.export_restriction_tier,
    feoc_compliance_flag: min.feoc_compliance_flag,
    live_feed_status: liveFeedStatus,
    recent_ofac_bis_notices: notices,
  };
}

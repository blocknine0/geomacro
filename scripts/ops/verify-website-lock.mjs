import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const CONFIG_PATH = "config/website-lock.json";
const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));

if (!config.locked) {
  console.error("::error::Website lock is disabled. Refusing to treat this repository state as protected.");
  process.exit(1);
}

const baseline = String(config.baseline_sha || "").trim();
if (!/^[0-9a-f]{40}$/i.test(baseline)) {
  console.error("::error::config/website-lock.json contains an invalid baseline_sha.");
  process.exit(1);
}

/**
 * FINAL GLOBAL RISK PRESENTATION FREEZE
 *
 * This baseline is intentionally hard-coded instead of being read from the
 * mutable website baseline config. Updating the general website baseline must
 * never silently re-approve changes to the founder-finalized /global-risk UI.
 *
 * Data, publishers, archives and verified runtime reads may continue evolving;
 * only these customer-facing presentation files are permanently pinned here.
 */
const GLOBAL_RISK_FROZEN_BASELINE = "0270ab7876cabe372c246f76fbcf299ed1b0e1fc";
const GLOBAL_RISK_FROZEN_PATHS = [
  "src/routes/global-risk.tsx",
  "src/components/gri/global-risk-domain-indices.tsx",
];

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function requireCommit(commit, label) {
  try {
    git(["cat-file", "-e", `${commit}^{commit}`]);
  } catch {
    console.error(`::error::${label} ${commit} is not available in this checkout. Use fetch-depth: 0.`);
    process.exit(1);
  }
}

requireCommit(baseline, "Website lock baseline");
requireCommit(GLOBAL_RISK_FROZEN_BASELINE, "Final Global Risk frozen baseline");

function lines(value) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function globalRiskFrozenViolations() {
  const committed = lines(
    git([
      "diff",
      "--name-only",
      "--diff-filter=ACDMRTUXB",
      GLOBAL_RISK_FROZEN_BASELINE,
      "HEAD",
      "--",
      ...GLOBAL_RISK_FROZEN_PATHS,
    ]),
  );
  const working = lines(
    git(["diff", "--name-only", "--diff-filter=ACDMRTUXB", "HEAD", "--", ...GLOBAL_RISK_FROZEN_PATHS]),
  );
  const staged = lines(
    git(["diff", "--cached", "--name-only", "--diff-filter=ACDMRTUXB", "--", ...GLOBAL_RISK_FROZEN_PATHS]),
  );
  return [...new Set([...committed, ...working, ...staged])];
}

const globalRiskViolations = globalRiskFrozenViolations();
if (globalRiskViolations.length > 0) {
  console.error("::error::GEOMACRO GLOBAL RISK FINAL LOCK VIOLATION");
  console.error(`Founder-finalized Global Risk baseline: ${GLOBAL_RISK_FROZEN_BASELINE}`);
  console.error("The following permanently frozen /global-risk presentation files changed:");
  for (const path of globalRiskViolations) console.error(` - ${path}`);
  console.error("");
  console.error("Other Geomacro work may continue, including verified data/runtime updates, but the finalized /global-risk presentation must remain byte-for-byte equivalent to its frozen baseline.");
  process.exit(1);
}

const protectedExact = new Set([
  "components.json",
  "styles.css",
  "vite.config.ts",
  "src/router.tsx",
  "src/styles.css",
]);

const protectedPrefixes = [
  "public/",
  "src/assets/",
  "src/components/",
  "src/content/",
  "src/hooks/",
];

// Lock infrastructure is governed by dedicated static invariants, not the
// published website content baseline. Baseline-locking the verifier/workflow
// itself would make ordinary security maintenance self-deadlocking.

function isProtectedWebsitePath(path) {
  // Generated machine-readable API contract; exact static/runtime parity is
  // asserted by public-api-endpoints.test.ts. This is not website presentation.
  if (path === "public/openapi-x402.json") return false;
  if (protectedExact.has(path)) return true;
  if (protectedPrefixes.some((prefix) => path.startsWith(prefix))) return true;

  // UI routes are frozen. API/server route files are .ts and remain available
  // for backend development without changing the published presentation.
  if (path.startsWith("src/routes/") && path.endsWith(".tsx")) return true;

  return false;
}

// Permanent founder directive (2026-11-02): never remount the homepage
// Finds/highlights panel by restoring an older *previously approved* blob.
// Existing /intelligence, source ingestion and PREDGE remain unrestricted.
const homeContent = readFileSync("src/components/home/commercial-home.tsx", "utf8");
if (homeContent.includes("LiveIntelligenceShowcase") ||
    homeContent.includes("home-fresh-intelligence-title") ||
    homeContent.includes("What GeoMacro is finding now.")) {
  console.error("::error::GEOMACRO_PERMANENT_HOMEPAGE_FINDS_REMOVAL_VIOLATION");
  process.exit(1);
}

const changed = new Set([
  ...lines(git(["diff", "--name-only", "--diff-filter=ACDMRTUXB", baseline, "HEAD"])),
  ...lines(git(["diff", "--name-only", "--diff-filter=ACDMRTUXB", "HEAD"])),
  ...lines(git(["diff", "--cached", "--name-only", "--diff-filter=ACDMRTUXB"])),
]);

// Founder-approved low-barrier presentation is allowed ONLY at immutable blob
// identities from its explicit authorizing commit; subsequent edits fail closed.
const approvedPricing = [
  config.approved_nav_and_faq_page_20261216,
  config.approved_low_barrier_pricing_20261031,
  config.approved_unified_store_api_20261031,
  config.approved_geomacro_api_branding_20261031,
  config.approved_sitewide_api_endpoint_domain_labels_20261031,
  config.approved_card_to_usdc_no_funds_readiness_20261031,
  config.approved_locked_dual_rail_checkout_20261101,
  config.approved_inline_dual_rail_pricing_20261101,
  config.approved_deferred_catalog_removal_20261101,
  // Owner-authorized public reliability UI repairs only; exact blobs, never a blanket unlock.
  config.approved_public_intelligence_reliability_20261101,
  config.approved_ecb_official_fx_reference_20261101,
  config.approved_customer_portal_20261101,
  config.approved_customer_dashboard_logout_20261101,
  config.approved_navigation_theme_20261101,
  config.approved_home_navigation_20261101,
  config.approved_daily_official_finds_20261101,
  config.approved_remove_home_finds_20261101,
  config.approved_homepage_fresh_unverified_lane_20261102,
  config.approved_permanent_home_finds_removal_20261102,
  // Founder-scoped, exact blobs: R2-only Intelligence data read, no UI unlock.
  config.approved_r2_latest_json_intelligence_20261104,
  // Exact immutable founder-authorized Geopolitics no-D1 72h publication recovery.
  config.approved_geopolitics_zero_d1_publication_recovery_20261108,
  // Founder-directed PR #3555 canonical D1 feed, pinned to exact approved blobs.
  config.approved_p2_canonical_d1_intelligence_feed_20261104,
  // Founder-authorized SEO correction, one exact sitemap blob only.
  config.approved_public_sitemap_canonical_20261106,
  // Owner-requested certified Risk Indices activation: one immutable existing UI blob.
  config.approved_reviewed_risk_indices_activation_20261106,
  // PR #3622 reviewer-gated Risk Indices: immutable existing component blob only.
  config.approved_reviewer_gated_risk_indices_20261106,
  // Founder-authorized historical recovery, two exact Risk Indices UI blobs only.
  config.approved_verified_historical_indices_20261106,
  // Founder-approved Store/API price-credit parity; exact two source blobs only.
  config.approved_store_api_credit_parity_20261108,
  // Explicit 2026-11-14 owner-authorized retirement of only the public /risk-indices page.
  // Exact immutable source blobs; all other website and Global Risk locks remain active.
  config.approved_risk_indices_page_retirement_20261114,
  config.approved_pricing_credit_risk_gate_20261116,
  // PR #4175: pin only the exact Risk Gate monthly pack presentation blobs.
  config.approved_pricing_risk_gate_packs_20261123,
  // Pin the exact mainnet USDC checkout UI; the Worker acceptance gates remain separate.
  config.approved_live_mainnet_usdc_checkout_20261124,
  // Pin only the exact pricing tab and low-barrier presentation blobs.
  config.approved_pricing_tabbed_sections_20261123,
  // Owner-requested Intelligence freshness and Risk Gate conversion copy;
  // authorize only the exact route and desk component blobs in this PR.
  config.approved_intelligence_risk_gate_conversion_20261116,
  // Source-neutral Private OSINT watch projection and explicit unverified card label.
  config.approved_private_osint_website_projection_20261116,
  config.approved_pricing_focused_packs_sync_20261204,
  config.approved_ecosystem_blog_proof_20261207,
  config.approved_blog_verified_share_x_conversion_20261209,
  config.approved_ui_emdash_and_box_cleanup_20261211,
  // Exact owner-authorized concrete Intelligence cards and Store & API CTA.
  config.approved_concrete_intelligence_findings_20261116,
  // Pin exact protected website blobs that were already on current main.
  config.approved_current_main_website_blob_carryforward_20261116,
  // PR #4072: approve only the exact Ask chat UI blobs; all other locks remain active.
  config.approved_ask_conversational_ux_20261117,
  // Exact 2026-11-16 owner-authorized transformative OSINT and Store/API copy;
  // only the explicitly listed presentation blobs are admitted.
  config.approved_transformative_osint_riskstream_conversion_20261116,
  // Founder-requested recovery of the currently merged Intelligence presentation: exact immutable blobs only.
  config.approved_intelligence_live_teaser_current_blobs_20261122,
  // Exact authorized docs, route-loading, and customer-care presentation blobs.
  config.approved_website_polish_docs_20261123,
  // Exact authorized current pricing, agent access, Risk Gate, and footer presentation.
  config.approved_pricing_agent_access_refresh_20261124,
  config.approved_main_presentation_carryforward_20261125,
  config.approved_transparent_customer_dashboard_20261125,
  config.approved_seo_indexnow_20261126,
  config.approved_risk_gate_live_copy_20261126,
  config.approved_aeo_llms_robots_20261128,
  config.approved_agent_diagnostics_20261129,
  config.approved_openapi_json_20261129,
  config.approved_llms_live_status_20261130,
  config.approved_readme_mermaid_20261130,
  config.approved_pricing_copy_live_20261130,
  config.approved_hide_stale_sep16_banner_20261130,
  config.approved_institutional_live_copy_20261201,
  config.approved_centralize_pricing_redirect_20261202,
  config.approved_x402_live_discovery_20261201,
  config.approved_erc8004_registration_20261202,
  config.approved_risk_gate_4chain_live_20261203,
  config.approved_csa_star_listed_20261215,
  config.approved_pricing_pilot_and_risk_gate_demo_20261216,
  config.approved_openapi_focused_defaults_20261220,
  config.approved_mcp_5chain_openapi_sync_20261220,
  config.approved_mcp_topics_openapi_sync_20261221,
  config.approved_mcp_required_defaults_sync_20261221,
  config.approved_ecosystem_xsi_ai_and_okx_live_20261221,
  config.approved_ecosystem_xsi_ai_ref_price_20261222,
  config.approved_home_daily_pulse_pill_20261222,
  config.approved_risk_gate_self_serve_closer_20261222,
  config.approved_pre_action_guard_route_20261223,
  config.approved_pre_action_guard_sitewide_20261223,
  config.approved_pre_action_guard_schema_fix_20261223,
  config.approved_institutional_batch1_shell_20261223,
    config.approved_remove_dodo_prepare_paypal_20261223,
    config.approved_paypal_live_checkout_20261223,
    config.approved_llms_paypal_20261224,
    config.approved_headline_meta_llms_sync_20261224,
    config.approved_og_social_cards_20261224,
    config.approved_hero_tracking_and_pricing_proof_20261224,
    config.approved_ga4_direct_gtag_20261224,
    config.approved_public_consistency_audit_20261226,
    config.approved_blog_live_finds_20261226,
    config.approved_payment_public_consistency_20261227,
    config.approved_llms_discovery_parity_20261227,
    config.approved_live_pulse_map_and_trust_parity_20261227,
    config.approved_real_world_map_geometry_20261227,
    config.approved_map_dark_palette_20261227,
    config.approved_home_conversion_rewrite_20261227,
    config.approved_institutional_page_rewrite_20261227,
    config.approved_checkout_ux_clarity_20261228,
    config.approved_wallet_pay_per_call_20261228,
    config.approved_wallet_pay_network_fix_20261228,
    config.approved_sitewide_payment_parity_20261228,
    config.approved_final_copy_parity_20261228,
    config.approved_checkout_card_refund_polish_20261228,
    config.approved_checkout_grid_fullwidth_20261228,
    config.approved_wallet_disconnect_and_quality_20261228,
    config.approved_stop_arc_testnet_rpc_20261228,
  config.approved_ecosystem_4section_parity_20261229,
  config.approved_docs_onetime_credit_packs_20261229,
  config.approved_x402_manifest_accepts_100plus_20261229,
  config.approved_100plus_and_onetime_privacy_20261229,
  config.approved_homepage_map_category_toggle_and_score_20261230,
  config.approved_homepage_map_hot100_live_onboarding_20261231,
  config.approved_homepage_map_hud_sync_20261231,
  config.approved_llms_onboarding_parity_20261231,
  config.approved_dashboard_onboarding_polish_20261231,
  config.approved_ai_agent_pre_payment_page_20270101,
  config.approved_critical_minerals_order_page_20270101,
  config.approved_home_hero_conversion_20270101,
  config.approved_agent_rating_metadata_sync_20270102,
  config.approved_agent_readiness_batch1_20270102,
  config.approved_fastdrop_badge_20270102,
  config.approved_kin_lane_rescore_fixes_20270102,
    config.approved_paypal_payment_tab_20261223,
  config.approved_security_skillspector_20261221,
  config.approved_bsc_ui_and_discovery_20261216,
  config.approved_p1_ui_focused_defaults_20261220,
  config.approved_final_5chain_parity_20261220,
  config.approved_readme_5chain_sync_20261220,
  config.approved_llms_5chain_mcp_sync_20261220,
  config.approved_sitemap_lastmod_20261220,
];
// Each explicit founder approval is limited to EXACT committed blob content,
// not a wildcard route or a mutable baseline. Future UI changes require a
// separate approval pinned to their own authorizing source commit.
function matchesApprovedPricingBlob(path) {
  const workingChanges = git(["diff", "--name-only", "HEAD", "--", path]);
  const stagedChanges = git(["diff", "--cached", "--name-only", "--", path]);
  if (workingChanges || stagedChanges) return false;
  for (const approval of approvedPricing) {
    if (!(approval?.approved_paths || []).includes(path) || approval?.exact_blob_lock !== true) continue;
    const sha = String(approval?.approved_source_commit || "");
    if (!/^[0-9a-f]{40}$/.test(sha)) continue;
    try {
      const approvedBlob = git(["rev-parse", sha + ":" + path]);
      const currentBlob = git(["rev-parse", "HEAD:" + path]);
      if (approvedBlob === currentBlob) return true;
    } catch { /* Missing approval commits are never a substitute for immutable proof. */ }
  }
  return false;
}
const violations = [...changed].filter(path => isProtectedWebsitePath(path) && !matchesApprovedPricingBlob(path));

if (violations.length > 0) {
  console.error("::error::GEOMACRO WEBSITE LOCK VIOLATION");
  console.error(`Published website baseline: ${baseline}`);
  console.error("The following locked website files differ from the approved published baseline:");
  for (const path of violations) console.error(` - ${path}`);
  console.error("");
  console.error("Backend/API/data work may continue, but these presentation files cannot change while the website lock is active.");
  console.error("Intentional website changes require explicit founder approval and a dedicated website-unlock/baseline-update change.");
  process.exit(1);
}

console.log(`Final Global Risk presentation lock verified at ${GLOBAL_RISK_FROZEN_BASELINE}.`);
console.log(`Website lock verified. Published presentation still matches baseline ${baseline}.`);

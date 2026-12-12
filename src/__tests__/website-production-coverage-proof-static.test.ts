import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("public production coverage proof", () => {
  it("retires the stale Sep 2026 coverage banner from public routes", () => {
    const panel = read("src/components/production-coverage-proof.tsx");
    expect(panel).toContain("return null;");
    expect(panel).not.toContain("16 SEP 2026");
  });

  it("keeps the detailed census on evidence-oriented routes and off the homepage", () => {
    const shell = read("src/components/site-shell.tsx");

    expect(shell).toContain('import { ProductionCoverageProof } from "@/components/production-coverage-proof"');
    expect(shell).toContain('const PRODUCTION_EVIDENCE_ROUTES = new Set(["/risk-gate", "/research"]);');
    expect(shell).toContain("showProductionEvidence ? <ProductionCoverageProof /> : null");
    expect(shell).not.toContain('new Set(["/",');
    expect(shell).toContain("GeoMacro Intelligence · Ed25519-Signed Risk Gates · Store &amp; API pricing available");
    expect(shell).not.toContain("API keys coming soon");
    expect(shell).not.toContain("GITHUB_URL");
    expect(shell).not.toContain("AgentCommerceStatus compact");
  });

  it("keeps Intelligence cards concrete and points each card and the feed header to Store & API", () => {
    const desk = read("src/components/intelligence/stateless-live-desk.tsx");
    const macro = read("src/components/intelligence/macro-fastlane-panel.tsx");
    expect(desk).toContain("Unlock Ed25519-Signed Risk Gate &amp; AI-Agent JSON");
    expect(desk).toContain("See full Risk Gate for {iso3} ($0.05)");
    expect(desk).toContain('href="/pricing#payment-checkout"');
    expect(desk).toContain('href="/ask-geomacro"');
    expect(read("src/routes/intelligence.tsx")).toContain('to="/pricing"');
    expect(desk).not.toContain("an unverified geopolitical watch signal");
    expect(desk).not.toContain("an unverified macro watch signal");
    expect(desk).not.toContain("an unverified critical-minerals watch signal");
    expect(desk).not.toContain("This report has not been independently verified");
    expect(macro).not.toContain("Current gold/silver price evidence is incomplete");
    expect(macro).not.toContain("Verified ECB daily FX reference temporarily unavailable");
  });

  it("keeps machine-readable website context aligned with the same measured claim", () => {
    const llms = read("public/llms.txt");
    const coverage = read("docs/RISK_GATE_MAX_COUNTRY_COVERAGE.md");
    const launch = read("docs/PRODUCTION_GLOBAL_COVERAGE_AND_HOT_TOPICS.md");

    for (const content of [coverage, launch]) {
      expect(content).toContain("114");
      expect(content).toContain("194");
      expect(content).toContain("80");
      expect(content).toContain("execution_authorized=false");
    }

    expect(llms).toContain("Risk Gate: LIVE");
    expect(llms).toContain("x402");
    expect(llms).toContain("execution_authorized=false");
    expect(coverage).toContain("did not activate x402, Base mainnet, real-money settlement or autonomous execution");
    expect(launch).toContain("did not activate x402, real-money settlement or Base mainnet");
  });
});

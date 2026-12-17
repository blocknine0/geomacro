import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("polymarket readiness audit contract", () => {
  it("enforces integration branch and no-duplication boundaries", () => {
    const matrix = JSON.parse(readFileSync("docs/polymarket/coverage-matrix.json", "utf8"));
    expect(matrix.schema).toBe("geomacro.polymarket-readiness-matrix.v1");
    expect(matrix.integration_branch).toBe("feat/polymarket-integration");
    expect(matrix.boundaries.no_main_edits).toBe(true);
    expect(matrix.boundaries.no_duplicate_engine).toBe(true);
    expect(matrix.boundaries.no_new_database).toBe(true);
    expect(matrix.boundaries.no_new_mcp_server).toBe(true);
    expect(matrix.boundaries.no_new_payment_rail).toBe(true);
    expect(matrix.boundaries.execution_authorized).toBe(false);
    expect(matrix.pricing_usdc).toEqual({
      BASIC: "0.05",
      STANDARD: "0.15",
      COMPLEX: "0.25",
    });
  });

  it("reuses existing single Gamma API registration without duplicate providers", () => {
    const intake = readFileSync("config/operator-76-source-attribution-intake.v1.json", "utf8");
    const crosswalk = readFileSync("config/operator-country-source-crosswalk.v1.json", "utf8");
    expect(intake).toContain("https://gamma-api.polymarket.com");
    expect(crosswalk).toContain("https://gamma-api.polymarket.com");
  });

  it("keeps crypto-macro-gate bound to canonical handleUsdcPayPerCall and non-authorizing", () => {
    const route = readFileSync("src/routes/api.v1.payments.crypto-macro-gate.ts", "utf8");
    expect(route).toContain("handleUsdcPayPerCall");
    expect(route).toContain("execution_authorized: false");
    expect(route).toContain('category: "MACRO_FX"');
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("polymarket customer guide contract", () => {
  it("keeps pricing accurate, avoids unlaunched subscription claims, and lists all 4 MCP tools", () => {
    const doc = readFileSync("docs/polymarket/customer-guide.md", "utf8");
    expect(doc).toContain("$0.05");
    expect(doc).toContain("$0.15");
    expect(doc).toContain("$0.25");
    expect(doc).toContain("execution_authorized: false");
    expect(doc).toContain("search_prediction_markets");
    expect(doc).toContain("get_market_intelligence");
    expect(doc).toContain("get_market_evidence");
    expect(doc).toContain("check_market_resolution_evidence");
    expect(doc).not.toContain("$9.99");
    expect(doc).not.toMatch(/guaranteed profit/i);
    expect(doc).not.toMatch(/quicksilver/i);
    expect(doc).not.toMatch(/onchain agent intel/i);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildProspectOutreachDraft,
  buildProspectSearches,
  rankProspectCandidates,
  scoreRepositoryProspect,
} from "../../scripts/marketing/revenue-prospect-engine.mjs";

describe("Geomacro revenue prospect engine", () => {
  it("limits public repository discovery to recently pushed projects", () => {
    const searches = buildProspectSearches("2026-12-14T12:00:00Z");
    expect(searches).toHaveLength(4);
    expect(searches.every((search) => search.query.includes("pushed:>2026-12-14"))).toBe(true);
    expect(searches.map((search) => search.id)).toContain("x402-agent-builders");
  });

  it("rejects broad repositories without a meaningful product-fit signal", () => {
    expect(scoreRepositoryProspect({
      full_name: "sample/recipe-app",
      name: "recipe-app",
      description: "A simple recipe sharing website.",
    })).toBeNull();
  });

  it("scores relevant projects from public metadata and deduplicates cross-segment matches", () => {
    const repository = {
      full_name: "sample/x402-agent",
      name: "x402-agent",
      html_url: "https://github.com/sample/x402-agent",
      description: "MCP agent for x402 payments and cross-border treasury risk.",
      topics: ["x402", "mcp", "agent", "treasury", "risk"],
      stargazers_count: 12,
      owner: { login: "sample" },
    };
    const ranked = rankProspectCandidates([
      { repository, segment_label: "AI agents and x402" },
      { repository, segment_label: "MCP finance and risk" },
    ]);

    expect(ranked).toHaveLength(1);
    expect(ranked[0].fit_score).toBeGreaterThanOrEqual(50);
    expect(ranked[0].matched_segments).toEqual(["AI agents and x402", "MCP finance and risk"]);
    expect(ranked[0].buying_intent_verified).toBe(false);
    expect(ranked[0].outreach_status).toBe("DRAFT_ONLY");
  });

  it("creates a useful, factual one-to-one draft without claiming contact or purchase", () => {
    const prospect = scoreRepositoryProspect({
      full_name: "sample/treasury-mcp",
      name: "treasury-mcp",
      description: "MCP integration for treasury and FX workflows.",
      owner: { login: "sample" },
    });
    const draft = buildProspectOutreachDraft(prospect);

    expect(draft).toContain("sample/treasury-mcp");
    expect(draft).toContain("https://geomacro.live/llms.txt");
    expect(draft).toContain("https://geomacro.live/risk-gate");
    expect(draft).toContain("does not execute transactions");
    expect(draft).not.toContain("$0.15");
    expect(draft).not.toMatch(/guaranteed|we noticed you need/i);
  });

  it("rejects invalid dates and non-HTTPS origins", () => {
    expect(() => buildProspectSearches("not-a-date")).toThrow();
    expect(() => buildProspectOutreachDraft({ full_name: "sample/project" }, "http://geomacro.live")).toThrow();
  });

  it("keeps the daily GTM workflow free of X API automation", () => {
    const script = readFileSync("scripts/ops/auto-gtm-daily.mjs", "utf8");
    const workflow = readFileSync(".github/workflows/auto-gtm-daily.yml", "utf8");
    expect(script).not.toContain("api.x.com");
    expect(script).not.toContain("X_API_KEY");
    expect(workflow).not.toContain("X_API_KEY");
    expect(workflow).not.toContain("X_API_SECRET");
  });
});

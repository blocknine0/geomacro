import { describe, expect, it } from "vitest";
import { GEOMACRO_AGENT_TOOL_NAMES, GEOMACRO_AGENT_TOOLS } from "./geomacro-agent-tools";
import { geomacroKeylessX402BuyerCatalog } from "./keyless-x402-buyer-catalog";

describe("Geomacro MCP buyer selection contract", () => {
  it("publishes catalog discovery and exact-query availability as free tools", () => {
    expect(GEOMACRO_AGENT_TOOL_NAMES).toContain("catalog_discovery");
    expect(GEOMACRO_AGENT_TOOL_NAMES).toContain("check_query_availability");

    const catalog = GEOMACRO_AGENT_TOOLS.find(tool => tool.name === "catalog_discovery");
    const availability = GEOMACRO_AGENT_TOOLS.find(tool => tool.name === "check_query_availability");

    expect(catalog?.paid).toBe(false);
    expect(availability?.paid).toBe(false);
    expect(availability?.inputSchema.required).toEqual(["tool_name", "arguments"]);
    expect(availability?.inputSchema.properties).toMatchObject({
      tool_name: { type: "string", enum: expect.arrayContaining(["paid_structured_answer", "country_risk"]) },
      arguments: { type: "object" },
    });
  });

  it("never turns a static buyer catalog into payment authorization", () => {
    const catalog = geomacroKeylessX402BuyerCatalog();
    expect(catalog.advertised_payable_now).toBe(false);
    expect(catalog.x402.static_catalog_never_authorizes_settlement).toBe(true);
    expect(catalog.guardrails.current_production_eligible_claimed).toBe(false);
    expect(catalog.x402.live_risk_gate_networks).toEqual([
      "eip155:8453",
      "eip155:137",
      "eip155:5042",
      "eip155:196",
      "eip155:56",
    ]);
    expect(catalog.routes.live_risk_gate.url).toBe("https://geomacro.live/api/v1/payments/usdc-risk-gate");
  });
});

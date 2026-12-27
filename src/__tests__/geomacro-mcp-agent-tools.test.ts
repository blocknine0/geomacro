import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GEOMACRO_AGENT_TOOL_NAMES,
  GEOMACRO_MCP_PATH,
  GEOMACRO_MCP_PROTOCOL_VERSION,
  geomacroAgentToolToCanonicalQuery,
} from "../lib/geomacro-agent-tools";
import { geomacroMcpHandlers } from "../lib/geomacro-mcp.server";

const mcpSource = readFileSync("src/lib/geomacro-mcp.server.ts", "utf8");
const routeSource = readFileSync("src/routes/api.mcp.ts", "utf8");

function modernRequest(method: string, params: Record<string, unknown> = {}) {
  const headers = new Headers({
    "content-type": "application/json",
    "mcp-protocol-version": GEOMACRO_MCP_PROTOCOL_VERSION,
    "mcp-method": method,
  });
  if (method === "tools/call" && typeof params.name === "string") {
    headers.set("mcp-name", params.name);
  }
  return new Request("https://geomacro.live/api/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": GEOMACRO_MCP_PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientInfo": {
            name: "geomacro-contract-test",
            version: "1.0.0",
          },
        },
      },
    }),
  });
}

describe("Geomacro MCP + thin agent contract", () => {
  it("publishes three category question tools alongside the seven existing bounded tools", async () => {
    expect(GEOMACRO_AGENT_TOOL_NAMES).toEqual([
      "catalog_discovery",
      "check_query_availability",
      "store_product_query",
      "paid_structured_answer",
      "answer_question",
      "geopolitics_query",
      "macro_fx_query",
      "critical_minerals_query",
      "country_risk",
      "corridor_risk",
      "change_since_last_verified",
      "why_changed",
      "three_domain_state",
      "risk_gate_decision_context",
      "verify_risk_object",
    ]);

    const response = await geomacroMcpHandlers.POST({
      request: modernRequest("tools/list"),
    });
    expect(response.status).toBe(200);
    const body = await response.json() as any;
    expect(body.result.tools.map((tool: any) => tool.name)).toEqual(
      GEOMACRO_AGENT_TOOL_NAMES,
    );
    const paidTool=body.result.tools.find((tool:any)=>tool.name==="paid_structured_answer");
    const storeTool=body.result.tools.find((tool:any)=>tool.name==="store_product_query");
    expect(paidTool?.description).toContain("Preferred first call");
    expect(paidTool?.description).toContain("omit product");
    expect(paidTool?.description).not.toContain("X Layer");
    expect(storeTool?.description).toContain("exact Geomacro capability and variant SKU");
    expect(body.result.ttlMs).toBe(3_600_000);
    expect(body.result.cacheScope).toBe("public");
    for (const tool of body.result.tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
      expect(tool._meta["geomacro/executionAuthorized"]).toBe(false);
    }
  });

  it("implements current stateless MCP discovery without a parallel intelligence service", async () => {
    expect(GEOMACRO_MCP_PATH).toBe("/api/mcp");
    const response = await geomacroMcpHandlers.POST({
      request: modernRequest("server/discover"),
    });
    const body = await response.json() as any;
    expect(response.status).toBe(200);
    expect(body.result.supportedVersions).toEqual(["2026-07-28"]);
    expect(body.result.capabilities.tools.listChanged).toBe(false);
    expect(body.result.instructions).toContain("paid_structured_answer");
    expect(body.result.instructions).toContain("store_product_query requires an exact capability and variant");
    expect(body.result.instructions).toContain("/api/v1/pricing");
    expect(body.result.instructions).toContain("No tool authorizes");
  });

  it("maps country, corridor and three-domain tools into the canonical v1 query schema", () => {
    const country = geomacroAgentToolToCanonicalQuery("country_risk", {
      country_iso3: "ind",
      domains: ["geopolitics", "macro", "critical_minerals"],
    });
    expect(country.subjects).toEqual([{ type: "country", country_iso3: "IND" }]);
    expect(country.intent).toBe("single_subject");
    expect(country.topics).toEqual([
      "conflict_geopolitics",
      "macro_risk",
      "fx_external_risk",
      "critical_minerals",
    ]);

    const corridor = geomacroAgentToolToCanonicalQuery("corridor_risk", {
      origin_country_iso3: "usa",
      destination_country_iso3: "chn",
      domains: ["macro"],
    });
    expect(corridor.subjects).toEqual([
      {
        type: "corridor",
        origin_country_iso3: "USA",
        destination_country_iso3: "CHN",
      },
    ]);
    expect(corridor.intent).toBe("corridor");
    expect(corridor.topics).toEqual([
      "trade_corridor",
      "macro_risk",
      "fx_external_risk",
    ]);

    const all = geomacroAgentToolToCanonicalQuery("three_domain_state", {
      subject: { type: "country", country_iso3: "zaf" },
    });
    expect(all.topics).toEqual([
      "conflict_geopolitics",
      "macro_risk",
      "fx_external_risk",
      "critical_minerals",
    ]);
  });

  it("rejects same-country corridor subjects across paid MCP tools", () => {
    expect(() => geomacroAgentToolToCanonicalQuery("corridor_risk", {
      origin_country_iso3: "ind",
      destination_country_iso3: "IND",
    })).toThrow("Corridor endpoints must differ");

    expect(() => geomacroAgentToolToCanonicalQuery("three_domain_state", {
      subject: {
        type: "corridor",
        origin_country_iso3: "usa",
        destination_country_iso3: "USA",
      },
    })).toThrow("Corridor endpoints must differ");
  });

  it("locks change and cause tools to the previous published verified state", () => {
    for (const name of [
      "change_since_last_verified",
      "why_changed",
    ] as const) {
      const query = geomacroAgentToolToCanonicalQuery(name, {
        subject: { type: "country", country_iso3: "DEU" },
      });
      expect(query.intent).toBe("change_since");
      expect(query.change).toEqual({ baseline: "previous_published" });
    }
  });

  it("keeps Risk Gate context explicitly non-executing and canonical", () => {
    const query = geomacroAgentToolToCanonicalQuery(
      "risk_gate_decision_context",
      {
        subject: { type: "country", country_iso3: "IND" },
        action_type: "exposure_review",
        policy_preset: "strict",
        amount_usdc: 2500,
      },
    );
    expect(query.intent).toBe("risk_gate");
    expect(query.topics).toContain("risk_gate");
    expect(query.topics).toContain("risk_object");
    expect(query.risk_gate_context).toEqual({
      policy_preset: "strict",
      action_type: "exposure_review",
      amount_usdc: 2500,
    });
  });

  it("requires an exact SKU for store_product_query but infers it for natural-language paid questions",()=>{
    expect(()=>geomacroAgentToolToCanonicalQuery("store_product_query",{
      question:"What is the current macro risk in India?",
      subjects:[{type:"country",country_iso3:"IND"}],
      topics:["macro_risk"],
    })).toThrow("STORE_PRODUCT_SELECTION_REQUIRED");
    const inferred=geomacroAgentToolToCanonicalQuery("paid_structured_answer",{
      question:"Assess India's geopolitical, macro/FX and critical-minerals exposure",
    });
    expect(inferred.product).toBeDefined();
  });

  it("routes a natural-language paid machine question to the exact canonical SKU, not a second paywall", () => {
    const query=geomacroAgentToolToCanonicalQuery("paid_structured_answer",{
      question:"ভারতের মুদ্রাস্ফীতি ও বৈদেশিক মুদ্রার রিজার্ভ",
    });
    expect(query.product).toEqual({capability:"intelligence_query",variant:"standard"});
    expect(query.fulfillment_mode).toBe("published_only");
    expect(query.topics).toEqual(expect.arrayContaining(["macro_risk","fx_external_risk"]));
    expect(()=>geomacroAgentToolToCanonicalQuery("paid_structured_answer",{
      question:"Risk gate for India",
      risk_gate_context:{action_type:"exposure_review",policy_preset:"balanced"},
    })).toThrow("PAID_STRUCTURED_PRODUCT_COMING_SOON");
  });
  it("adapts MCP paid calls to the exact canonical commercial handler", () => {
    expect(routeSource).toContain('createFileRoute("/api/mcp")');
    expect(routeSource).toContain("geomacroMcpHandlers");
    expect(mcpSource).toContain("mainnetIntelligenceHandlers.POST");
    expect(mcpSource).toContain("CANONICAL_MAINNET_INTELLIGENCE_PATH");
    expect(mcpSource).toContain('type: "mcp"');
    expect(mcpSource).toContain('transport: "streamable-http"');
    expect(mcpSource).toContain('url: `mcp://geomacro/${toolName}`');
    expect(mcpSource).toContain("encodeX402Header(transformed)");
    expect(mcpSource).not.toContain("assembleAgentQueryResponse");
    expect(mcpSource).not.toContain("requireRiskSupabase");
    expect(mcpSource).not.toContain("settleCoinbaseX402");
  });

  it("never reports an invalid or tampered Risk Object as verified", () => {
    expect(mcpSource).toContain("ok: verification.valid");
    expect(mcpSource).toContain("toolResult(id, payload, !payload.ok)");
    expect(mcpSource).not.toContain('reason_codes.includes("verification_key_registry_error")');
    expect(mcpSource).toContain('error: "Risk Object verification failed"');
  });

  it("rejects modern MCP header/body mismatches fail closed", async () => {
    const request = modernRequest("tools/list");
    const badHeaders = new Headers(request.headers);
    badHeaders.set("mcp-method", "tools/call");
    const response = await geomacroMcpHandlers.POST({
      request: new Request(request.url, {
        method: "POST",
        headers: badHeaders,
        body: await request.text(),
      }),
    });
    expect(response.status).toBe(400);
    const body = await response.json() as any;
    expect(body.error.code).toBe(-32020);
  });

  it("supports standard MCP initialize, notifications/initialized, ping, and headerless tools/list", async () => {
    const initRes = await geomacroMcpHandlers.POST({
      request: new Request("https://geomacro.live/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          origin: "https://glama.ai",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "glama", version: "1.0" } },
        }),
      }),
    });
    expect(initRes.status).toBe(200);
    const initBody = await initRes.json() as any;
    expect(initBody.result.protocolVersion).toBe("2025-03-26");
    expect(initBody.result.serverInfo.name).toBe("geomacro");
    expect(initBody.result.instructions).toContain("paid_structured_answer");

    const notifRes = await geomacroMcpHandlers.POST({
      request: new Request("https://geomacro.live/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      }),
    });
    expect(notifRes.status).toBe(202);

    const listRes = await geomacroMcpHandlers.POST({
      request: new Request("https://geomacro.live/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      }),
    });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json() as any;
    expect(Array.isArray(listBody.result.tools)).toBe(true);
    expect(listBody.result.tools.length).toBe(15);

    const badOriginRes = await geomacroMcpHandlers.POST({
      request: new Request("https://geomacro.live/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "null" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "ping" }),
      }),
    });
    expect(badOriginRes.status).toBe(403);
  });
});

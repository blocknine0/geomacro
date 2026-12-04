import { describe, expect, it } from "vitest";
import { htmlToMarkdown, maybeServeAgentSkills, maybeServeAuthMd, wantsMarkdownResponse, withAgentLinkHeaders } from "./markdown-negotiation";

describe("markdown negotiation", () => {
  it("detects Accept: text/markdown on page routes and skips API/well-known", () => {
    expect(wantsMarkdownResponse(new Request("https://geomacro.live/", { headers: { accept: "text/markdown" } }))).toBe(true);
    expect(wantsMarkdownResponse(new Request("https://geomacro.live/risk-gate", { headers: { accept: "text/markdown, text/html;q=0.9" } }))).toBe(true);
    expect(wantsMarkdownResponse(new Request("https://geomacro.live/", { headers: { accept: "text/html" } }))).toBe(false);
    expect(wantsMarkdownResponse(new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate", { headers: { accept: "text/markdown" } }))).toBe(false);
    expect(wantsMarkdownResponse(new Request("https://geomacro.live/.well-known/x402", { headers: { accept: "text/markdown" } }))).toBe(false);
  });

  it("converts HTML to clean Markdown and strips scripts/styles", () => {
    const html = `<html><head><title>GeoMacro</title><style>.x{}</style></head><body><main><h1>Risk Gate</h1><p>Pay via <a href="/pricing">Pricing</a> &amp; Docs.</p><script>alert(1)</script></main></body></html>`;
    const md = htmlToMarkdown(html);
    expect(md).toContain("# GeoMacro");
    expect(md).toContain("# Risk Gate");
    expect(md).toContain("[Pricing](/pricing) & Docs.");
    expect(md).not.toContain("alert(1)");
    expect(md).not.toContain(".x{}");
  });

  it("adds RFC 8288 Link headers on page responses and skips API routes", () => {
    const pageRes = withAgentLinkHeaders(new Response("ok", { status: 200 }), new Request("https://geomacro.live/"));
    expect(pageRes.headers.get("link")).toContain('</openapi-x402.json>; rel="service-desc"');
    expect(pageRes.headers.get("link")).toContain('</auth.md>; rel="service-meta"');
    const apiRes = withAgentLinkHeaders(new Response("{}", { status: 402 }), new Request("https://geomacro.live/api/v1/payments/usdc-risk-gate"));
    expect(apiRes.headers.get("link")).toBeNull();
  });

  it("serves /auth.md with text/markdown", async () => {
    const res = maybeServeAuthMd(new Request("https://geomacro.live/auth.md"));
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await res?.text()).toContain("# auth.md");
  });

  it("serves /.well-known/agent-skills/index.json and SKILL.md with valid sha256 digest", async () => {
    const idxRes = await maybeServeAgentSkills(new Request("https://geomacro.live/.well-known/agent-skills/index.json"));
    expect(idxRes?.status).toBe(200);
    const json = await idxRes?.json() as { skills: Array<{ name: string; digest: string; url: string }> };
    expect(json.skills[0].name).toBe("geomacro-risk-gate");
    expect(json.skills[0].digest).toMatch(/^sha256:[0-9a-f]{64}$/u);
    const skillRes = await maybeServeAgentSkills(new Request("https://geomacro.live/.well-known/agent-skills/geomacro-risk-gate/SKILL.md"));
    expect(skillRes?.status).toBe(200);
  });
});

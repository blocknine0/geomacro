import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SiteShell } from "../components/site-shell";
import { CommercialHome } from "../components/home/commercial-home";
import { intelligenceCategorySearch } from "../lib/intelligence-desk-view";

const paths = ["/", "/intelligence", "/risk-indices", "/ask-geomacro", "/data-api", "/pricing", "/contact", "/institutional", "/research", "/docs", "/about", "/roadmap", "/ecosystem"];
async function page(path = "/") {
  const root = createRootRoute({ component: () => createElement(SiteShell, null, createElement(CommercialHome)) });
  const children = paths.map((path) => createRoute({ getParentRoute: () => root, path }));
  const router = createRouter({ routeTree: root.addChildren(children), history: createMemoryHistory({ initialEntries: [path] }), isServer: true });
  await router.load();
  return renderToStaticMarkup(createElement(RouterProvider, { router }));
}

describe("homepage reader and buyer journeys", () => {
  it("explains the product with safe live original-dated homepage news and reader/buyer links", async () => {
    const html = await page();
    expect((html.match(/<h1\b/g) ?? []).length).toBe(1);
    expect(html).toContain("Call one API or MCP endpoint before executing. Get a single Ed25519-signed advisory verdict");
    expect(html).not.toContain("Geomacro Finds");
    expect(html).not.toContain("What GeoMacro is finding now.");
    expect(html).not.toContain("No highlights to show right now.");
    for (const target of ["/intelligence", "/ask-geomacro", "/risk-gate", "/pre-action-guard", "/pricing", "/institutional"]) {
      expect(html).toContain(`href="${target}"`);
    }
    expect(html).toContain("1,800 to 9,000 credits that never expire. Pay with PayPal USD or USDC across Base, Polygon, Arc, X Layer, and BSC.");
    expect(html).not.toMatch(/API keys.*coming soon/iu);
    expect(html).not.toContain('href="/risk-indices"');
    expect(html).not.toMatch(/Generate structured JSON|Paste news text|Source license|payment-signature/);
  });

  it("keeps all primary destinations in the desktop navigation and marks the current page", async () => {
    const html = await page("/pricing");
    const nav = html.match(/<nav aria-label="Primary"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
    for (const target of ["/", "/intelligence", "/ask-geomacro", "/pricing"]) {
      expect(nav).toContain(`href="${target}"`);
    }
    const active = nav.match(/<a\b[^>]*href="\/pricing"[^>]*>/)?.[0] ?? "";
    expect(active).toContain('aria-current="page"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('href="/about#privacy"');
  });

  it("preserves valid category deep links and points every navigation path at a registered UI route", async () => {
    const html = await page();
    for (const target of ["/corridors", "/pre-action-guard", "/minerals/rare-earths"]) {
      expect(html).toContain(`href="${target}"`);
    }
    for (const category of ["geopolitics", "macro", "rare_earth"]) {
      expect(intelligenceCategorySearch({ category })).toEqual({ category });
    }
    const generated = readFileSync("src/routeTree.gen.ts", "utf8");
    for (const path of paths) expect(generated).toContain(`'${path}'`);
  });
});

import { describe, expect, it } from "vitest";
import { extractPageSignals, parseSitemap, runSeoAudit } from "../../scripts/marketing/run-seo-audit.mjs";

describe("Geomacro SEO audit foundation", () => {
  it("accepts only HTTPS URLs on the canonical origin from the sitemap", () => {
    const xml = "<urlset><url><loc>https://geomacro.live/</loc></url><url><loc>https://geomacro.live/pricing</loc></url></urlset>";
    expect(parseSitemap(xml, "https://geomacro.live")).toEqual([
      "https://geomacro.live/",
      "https://geomacro.live/pricing",
    ]);
    expect(() => parseSitemap("<urlset><url><loc>https://example.com/</loc></url></urlset>", "https://geomacro.live"))
      .toThrow("SEO_SITEMAP_CONTAINS_NON_CANONICAL_ORIGIN");
    expect(() => parseSitemap("<urlset><url><loc>https://geomacro.live/api/private</loc></url></urlset>", "https://geomacro.live"))
      .toThrow("SEO_SITEMAP_CONTAINS_DISALLOWED_PATH");
  });

  it("extracts page metadata, canonical, headings, image alt and JSON-LD without retaining HTML", () => {
    const html = `<html><head><title>Geomacro global risk intelligence platform</title>
      <meta name="description" content="A verified geopolitical and macroeconomic risk intelligence platform for teams and AI agents.">
      <link rel="canonical" href="https://geomacro.live/">
      <script type="application/ld+json">{"@type":"Organization"}</script></head>
      <body><h1>Global risk intelligence</h1><img src="/logo.png" alt="Geomacro logo"><img src="/decorative.svg" alt="">${" useful evidence".repeat(110)}</body></html>`;
    const result = extractPageSignals(html, "https://geomacro.live/");
    expect(result.checks.title_present).toBe(true);
    expect(result.checks.canonical_matches_url).toBe(true);
    expect(result.checks.exactly_one_h1).toBe(true);
    expect(result.checks.all_images_have_alt_attribute).toBe(true);
    expect(result.images_missing_alt).toBe(0);
    expect(result.images_empty_alt).toBe(1);
    expect(result.json_ld_types).toContain("Organization");
    expect(result.visible_text_word_count).toBeGreaterThan(100);
    expect(JSON.stringify(result)).not.toContain("<html>");
  });

  it("decodes HTML entities once and strips script/style blocks with spaced closing tags", () => {
    const html = `<html><head><title>Geomacro &amp;lt;entity&amp;gt; single pass</title></head>
      <body><script>SECRET_SCRIPT_TOKEN</script ><style>SECRET_STYLE_TOKEN</style >
      <h1>Global risk intelligence</h1>${" verified evidence".repeat(105)}</body></html>`;
    const result = extractPageSignals(html, "https://geomacro.live/");
    expect(result.title).toBe("Geomacro &lt;entity&gt; single pass");
    expect(result.visible_text_word_count).toBeGreaterThan(100);
    expect(JSON.stringify(result)).not.toContain("SECRET_SCRIPT_TOKEN");
    expect(JSON.stringify(result)).not.toContain("SECRET_STYLE_TOKEN");
  });

  it("fails closed on sitemap URLs outside the canonical origin", async () => {
    const config = {
      canonical_origin: "https://geomacro.live",
      sitemap_path: "/sitemap.xml",
      crawler: { user_agent: "test", max_urls: 10, concurrency: 2, timeout_ms: 1000, max_html_bytes: 10000 },
      guardrails: { mutate_website: false, publish_social: false, submit_directories: false, use_paid_tools: false, store_raw_html: false, allow_external_hosts: false },
    };
    const fetchImpl = async url => ({
      ok: true,
      status: 200,
      text: async () => "<urlset><url><loc>https://evil.example/</loc></url></urlset>",
    });
    await expect(runSeoAudit({ config, fetchImpl })).rejects.toThrow("SEO_SITEMAP_CONTAINS_NON_CANONICAL_ORIGIN");
  });
});

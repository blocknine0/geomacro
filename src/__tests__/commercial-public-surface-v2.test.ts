import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("commercial public surface v2", () => {
  it("uses separate Risk Indices as the current public product across buyer-facing pages", () => {
    const surfaces = [
      read("src/routes/index.tsx"),
      read("src/routes/about.tsx"),
      read("src/routes/ask-geomacro.tsx"),
      read("src/routes/research.tsx"),
      read("src/routes/docs.tsx"),
      read("src/routes/pricing.tsx"),
      read("src/routes/roadmap.tsx"),
      read("src/components/home/commercial-home.tsx"),
      read("src/components/ask/ask-workspace.tsx"),
      read("src/components/intelligence/event-detail-workspace.tsx"),
    ];

    for (const surface of surfaces) {
      expect(surface).not.toContain("View Global Risk Index");
      expect(surface).not.toContain("Open Global Risk Index");
      expect(surface).not.toContain("Open the Global Risk Index");
      expect(surface).not.toContain("Verified GRI snapshot unavailable");
      expect(surface).not.toContain("Verified snapshot unavailable");
    }

    expect(read("src/routes/about.tsx")).toContain("Geopolitics, Macro / FX and Critical Minerals");
    expect(read("src/routes/pricing.tsx")).toContain("Geopolitics, Macro / FX and Critical Minerals");
    expect(read("src/routes/research.tsx")).toContain("See how a risk reading is built.");
  });

  it("keeps GRI v1.2 as proof lineage rather than a second current headline product", () => {
    const about = read("src/routes/about.tsx");
    const research = read("src/routes/research.tsx");
    const docs = read("src/routes/docs.tsx");
    const llms = read("public/llms.txt");

    expect(about).not.toContain("GRI v1.2 - Live");
    expect(about).not.toContain("combined GRI");
    expect(research).toContain("Methodology, evidence rules and change attribution");
    expect(docs).toContain("The versioned GRI v1.2 parent methodology and proof reference remains available");
    expect(llms).toContain("Historical GRI proofs are internal audit references");
  });

  it("makes the homepage a commercial explanation surface rather than a data dashboard", () => {
    const home = read("src/components/home/commercial-home.tsx");
    const shell = read("src/components/site-shell.tsx");

    expect(home).toContain("Global risk intelligence · For people & AI agents");
    expect(home).toContain("Don't let one headline");
    expect(home).toContain("wreck your trade or payout.");
    expect(home).toContain("Follow the risks that affect your work.");
    expect(home).toContain("Follow the risks that affect your work.");
    expect(home).toContain("Your next step");
    expect(home).toContain("Critical Minerals");
    expect(home).toContain("The same intelligence. Structured for your workflow.");
    expect(home).not.toContain("AskGeomacroSection");
    expect(home).not.toContain("RiskIndicesSection");
    expect(home).not.toContain("eventCount");
    expect(home).not.toContain("114 sovereign countries");
    expect(shell).toContain('const PRODUCTION_EVIDENCE_ROUTES = new Set(["/risk-gate", "/research"]);');
  });

  it("exposes buyer-ready trust, privacy, product-use and security-contact boundaries", () => {
    const about = read("src/routes/about.tsx");
    const shell = read("src/components/site-shell.tsx");
    const securityPath = join(ROOT, "public/.well-known/security.txt");

    expect(about).toContain('id="privacy"');
    expect(about).toContain('id="product-use"');
    expect(about).toContain("No independent external security certification or production SLA is claimed unless actually completed or contracted.");
    expect(about).toContain("Risk Gate remains non-authorizing");
    expect(shell).toContain('{ to: "/about", label: "About & Trust", description: "Product boundaries, privacy and trust disclosures" }');
    expect(shell).toContain('<Link to="/about" className="hover:text-foreground">About & Trust</Link>');
    expect(existsSync(securityPath)).toBe(true);
    expect(read("public/.well-known/security.txt")).toContain("contact@geomacro.live");
  });

  it("keeps the Circle Alliance claim verifiable and explicitly non-endorsing on the ecosystem surface", () => {
    const ecosystem = read("src/routes/ecosystem.tsx");
    const home = read("src/components/home/commercial-home.tsx");

    expect(ecosystem).toContain("https://partners.circle.com/partner/geomacro");
    expect(ecosystem).toContain("Circle Alliance");
    expect(ecosystem).toContain("It does not mean Circle endorses Geomacro");
    expect(ecosystem).not.toContain("Official Circle Partner");
    expect(home).not.toContain("Official Circle Partner");
  });

  it("keeps runtime agent-commerce status truthful without promoting paid x402 as homepage content", () => {
    const status = read("src/components/agent-commerce-status.tsx");
    const home = read("src/components/home/commercial-home.tsx");
    const dataApi = read("src/routes/pricing.tsx");
    const accessNotice = read("src/components/api-keys-notice.tsx");

    expect(status).toContain('fetch("/api/health"');
    expect(status).toContain('environment === "production"');
    expect(status).toContain("production activation pending");
    expect(status.toLowerCase()).not.toContain("testnet");
    expect(dataApi).toContain("<ApiKeysNotice />");
    expect(dataApi).not.toContain("Try the request console");
    expect(dataApi).toContain("execution_authorized: false");
    expect(accessNotice).toContain("POST https://geomacro.live/api/v1/payments/usdc-risk-gate");
    expect(home).not.toContain("AgentCommerceStatus compact");
    expect(home).not.toContain("0.05 USDC");
    expect(home).not.toContain("Try the request console");
  });

  it("qualifies commercial conversations before sensitive pilot work", () => {
    const contact = read("src/routes/contact.tsx");

    expect(contact).toContain("Let’s talk about your workflow.");
    expect(contact).toContain("Tell us which product, geography and delivery format you need.");
    expect(contact).toContain("Include the page, time and issue you saw so we can investigate.");
    expect(contact).toContain("Do not send private keys, seed phrases or production secrets.");
    expect(contact).toContain("Sales, support and integration enquiries:");
  });

  it("documents fail-closed public Risk Indices without synthetic fallback or infinite loading", () => {
    const availability = read("src/content/docs/12-data-availability.md");
    const workspace = read("src/components/risk-indices/risk-indices-workspace.tsx");

    expect(availability).toContain("Historic scored index proofs");
    expect(availability).toContain("Missing or stale evidence is never presented as a current score.");
    expect(workspace).toContain("Refreshing GeoMacro-certified news readings");
    expect(workspace).toContain("GeoMacro-certified news indices temporarily unavailable");
    expect(workspace).toContain("No unrelated GRI or invented severity fallback is being displayed.");
  });

  it("keeps machine discovery aligned with the same three-domain commercial identity", () => {
    const agentContract = read("src/lib/geomacro-agent-contract.ts");
    const agentDiscovery = read("public/.well-known/geomacro-agent.json");
    const commerceDiscovery = read("public/.well-known/geomacro-commerce.json");

    expect(agentContract).toContain("critical-mineral risk intelligence");
    expect(agentDiscovery).toContain("critical-mineral risk intelligence");
    expect(agentDiscovery).toContain('"current_public_risk_indices": true');
    expect(commerceDiscovery).toContain("critical-mineral risk intelligence");
    expect(commerceDiscovery).toContain('"critical minerals risk"');
  });
});

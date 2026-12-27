import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const HOME = readFileSync("src/components/home/commercial-home.tsx", "utf8");
const RISK_GATE = readFileSync("src/routes/risk-gate.tsx", "utf8");
const INSTITUTIONAL = readFileSync("src/routes/institutional.tsx", "utf8");

describe("Risk Gate commercial control ordering", () => {
  it("keeps detailed Risk Gate mechanics off the buyer-first homepage", () => {
    expect(HOME).toContain("Exact API Response");
    expect(HOME).toContain("View Pricing &amp; API");
    expect(HOME).not.toContain("Risk Gate recommendation returned");
    expect(HOME).not.toContain("Customer policy decides what happens next");
    expect(HOME).not.toContain("CONTINUE / REDUCE_LIMIT / REQUIRE_APPROVAL / PAUSE");
    expect(HOME).toContain('"execution_authorized": false');
    expect(HOME).not.toContain('"execution_authorized": true');
  });

  it("keeps Risk Gate non-authorizing while institutional copy treats automation as controlled progression", () => {
    expect(INSTITUTIONAL).toContain("Signed Risk Objects and Risk Gate");
    expect(INSTITUTIONAL).toContain("Signed Risk Objects and Risk Gate direct x402 pay-per-call access are live on mainnet (Base, Polygon, Arc, and X Layer)");
    expect(INSTITUTIONAL).not.toContain("Risk Gate returns bounded decision context");
    expect(INSTITUTIONAL).not.toContain("CONTINUE");
    expect(RISK_GATE).toContain("execution_authorized = false");
    expect(RISK_GATE).toContain("Decision support only; execution_authorized: false.");
    expect(RISK_GATE).toContain("The customer keeps identity, permissions, policy enforcement and final execution.");
  });
});

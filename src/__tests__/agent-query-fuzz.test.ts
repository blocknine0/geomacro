import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { agentAdaptiveQueryBaseSchema } from "../lib/agent-query-plan";

describe("agentAdaptiveQueryBaseSchema fuzzing", () => {
  it("never throws on arbitrary fuzzed payloads", () => {
    fc.assert(
      fc.property(fc.anything(), (payload) => {
        const res = agentAdaptiveQueryBaseSchema.safeParse(payload);
        expect(typeof res.success).toBe("boolean");
      }),
      { numRuns: 200 }
    );
  });
});

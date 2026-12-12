import { createFileRoute } from "@tanstack/react-router";
import { handleUsdcPayPerCall } from "./api.v1.payments.usdc-risk-gate";

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

export const Route = createFileRoute("/api/v1/payments/crypto-macro-gate")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => handleUsdcPayPerCall(request),
      GET: async () => Response.json({
        ok: true,
        service: "GeoMacro Crypto-Macro & Algo Guardrail Gate",
        endpoint: "POST https://geomacro.live/api/v1/payments/crypto-macro-gate",
        x402_version: 2,
        pricing_usdc: { BASIC: "0.05", STANDARD: "0.15", COMPLEX: "0.25" },
        networks: ["base", "polygon", "arc", "xlayer"],
        execution_authorized: false,
      }, { status: 200, headers: HEADERS }),
      POST: async ({ request }) => {
        let parsed: Record<string, unknown> = {};
        try {
          const text = await request.text();
          if (text.trim()) parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return Response.json({ ok: false, error: "INVALID_JSON" }, { status: 400, headers: HEADERS });
        }
        const normalized = {
          ...parsed,
          country_iso3: typeof parsed.country_iso3 === "string" && parsed.country_iso3.trim() ? parsed.country_iso3 : "USA",
          category: "MACRO_FX",
          tier: typeof parsed.tier === "string" && parsed.tier.trim() ? parsed.tier : "STANDARD",
        };
        const headers = new Headers(request.headers);
        headers.set("content-type", "application/json");
        return handleUsdcPayPerCall(new Request(request.url, { method: "POST", headers, body: JSON.stringify(normalized) }));
      },
    },
  },
});

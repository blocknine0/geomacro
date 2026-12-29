import { createFileRoute } from "@tanstack/react-router";
import {
  handleUsdcPayPerCall,
  type RiskGateCategoryProfile,
} from "./api.v1.payments.usdc-risk-gate";

const CATEGORY_PROFILE: RiskGateCategoryProfile = {
  resourceUrl: "https://geomacro.live/api/v1/payments/risk-gate/geopolitics",
  description: "GeoMacro Ed25519-signed Geopolitics & Maritime Corridor Risk Gate: sanctions, conflict escalation, Red Sea, Hormuz, Suez, Malacca, and Taiwan Strait chokepoints, war-risk marine insurance, and exposure caps across 100+ countries. Pay-per-call USDC ($0.05/$0.15/$0.25), no account. Decision support only.",
  defaultCategory: "GEOPOLITICS",
};

export const Route = createFileRoute("/api/v1/payments/risk-gate/geopolitics")({
  server: {
    handlers: {
      GET: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      POST: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      OPTIONS: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
    },
  },
});

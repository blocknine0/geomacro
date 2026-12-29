import { createFileRoute } from "@tanstack/react-router";
import {
  handleUsdcPayPerCall,
  type RiskGateCategoryProfile,
} from "./api.v1.payments.usdc-risk-gate";

const CATEGORY_PROFILE: RiskGateCategoryProfile = {
  resourceUrl: "https://geomacro.live/api/v1/payments/risk-gate/critical-minerals",
  description: "GeoMacro Ed25519-signed Critical Minerals & Supply Corridor Risk Gate: lithium, cobalt, graphite, rare earths, export controls, mine-to-port disruptions, and supply-chain exposure caps across 100+ countries. Pay-per-call USDC ($0.05/$0.15/$0.25), no account. Decision support only.",
  defaultCategory: "CRITICAL_MINERALS",
};

export const Route = createFileRoute("/api/v1/payments/risk-gate/critical-minerals")({
  server: {
    handlers: {
      GET: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      POST: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      OPTIONS: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import {
  handleUsdcPayPerCall,
  type RiskGateCategoryProfile,
} from "./api.v1.payments.usdc-risk-gate";

const CATEGORY_PROFILE: RiskGateCategoryProfile = {
  resourceUrl: "https://geomacro.live/api/v1/payments/risk-gate/macro-fx",
  description: "GeoMacro Ed25519-signed Macro, FX & Payment Corridor Risk Gate: currency volatility, capital controls, inflation, central bank rate shocks, and cross-border settlement and treasury risk across 100+ countries. Pay-per-call USDC ($0.05/$0.15/$0.25), no account. Decision support only.",
  defaultCategory: "MACRO",
};

export const Route = createFileRoute("/api/v1/payments/risk-gate/macro-fx")({
  server: {
    handlers: {
      GET: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      POST: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
      OPTIONS: ({ request }) => handleUsdcPayPerCall(request, undefined, "base", CATEGORY_PROFILE),
    },
  },
});

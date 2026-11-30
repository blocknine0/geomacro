import { createFileRoute } from "@tanstack/react-router";
import { handleUsdcPayPerCall } from "./api.v1.payments.usdc-risk-gate";

export const Route = createFileRoute("/api/v1/payments/xlayer-risk-gate")({
  server: {
    handlers: {
      GET: ({ request }) => handleUsdcPayPerCall(request, undefined, "xlayer"),
      POST: ({ request }) => handleUsdcPayPerCall(request, undefined, "xlayer"),
      OPTIONS: ({ request }) => handleUsdcPayPerCall(request, undefined, "xlayer"),
    },
  },
});

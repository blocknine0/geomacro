import { createFileRoute } from "@tanstack/react-router";
import { dailyPulseResponse } from "../lib/daily-pulse.server";

/** Free, fail-closed daily GREEN/YELLOW/RED pulse for humans and AI agents. */
export const Route = createFileRoute("/api/v1/pulse")({
  server: {
    handlers: {
      GET: ({ request }: { request: Request }) => dailyPulseResponse(request),
    },
  },
});

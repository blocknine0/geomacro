import { createFileRoute } from "@tanstack/react-router";
import liveSignals from "../../data/public-mesh/live-signals.json";

/** Public corroborated Hot 100+ posture signals (zero raw feed URLs or copied headlines). */
export const Route = createFileRoute("/api/v1/mesh-signals")({
  server: {
    handlers: {
      GET: () =>
        new Response(JSON.stringify(liveSignals), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        }),
    },
  },
});

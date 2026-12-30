import { createFileRoute } from "@tanstack/react-router";
import scorecard from "../../data/public-mesh/scorecard.json";

/** Public aggregate Hot 100+ accuracy and latency scorecard (no private country list or raw URLs). */
export const Route = createFileRoute("/api/v1/mesh-scorecard")({
  server: {
    handlers: {
      GET: () =>
        new Response(JSON.stringify(scorecard), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        }),
    },
  },
});

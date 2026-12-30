import { createFileRoute } from "@tanstack/react-router";
import proofArchive from "../../data/public-mesh/proof-archive.json";

/** Public timestamped threshold delta proof archive (advisory only, zero raw source URLs). */
export const Route = createFileRoute("/api/v1/mesh-proof")({
  server: {
    handlers: {
      GET: () =>
        new Response(JSON.stringify(proofArchive), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        }),
    },
  },
});
